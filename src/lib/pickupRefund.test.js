import test from 'node:test';
import assert from 'node:assert/strict';
import { depositNeedsPolling, pickupRefundUpdatePayload, depositEventLabels } from './pickupDeposit.js';
import { transferLabel } from './bankTransfer.js';
import { pickupDepositApi } from '../api/pickupDepositApi.js';
import { bankTransferApi } from '../api/bankTransferApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';

test('refund correction carries version and bank destination without changing amount or owner', () => {
  assert.deepEqual(pickupRefundUpdatePayload({ bankBin: '970422', accountNumber: '00001234', accountHolder: ' qa ', amount: 1, buyerId: 9 }, 'AAAAAAAAAAE='), { bankBin: '970422', accountNumber: '00001234', accountHolder: 'QA', version: 'AAAAAAAAAAE=' });
  assert.throws(() => pickupRefundUpdatePayload({ bankBin: '970422', accountNumber: '00001234', accountHolder: 'QA' }, ''));
  assert.throws(() => pickupRefundUpdatePayload({ bankBin: '970422', accountNumber: '****1234', accountHolder: 'QA' }, 'v'));
});
test('refund and dispute states keep polling until actual settlement, including bank errors and requested correction', () => {
  for (const status of ['HOLDING', 'DISPUTED', 'REFUND_DUE']) assert.equal(depositNeedsPolling({ status }), true);
  for (const status of ['PENDING_APPROVAL', 'NEEDS_CORRECTION', 'READY', 'SUBMITTING', 'PROCESSING', 'REVIEW_REQUIRED', 'FAILED']) assert.equal(depositNeedsPolling({ status: 'WAITING', reservationStatus: 'CANCELLED', receipts: [{ transfer: { status } }] }), true);
  assert.equal(depositNeedsPolling({ status: 'REFUNDED', receipts: [{ transfer: { status: 'SUCCEEDED' } }] }), false);
  assert.equal(depositNeedsPolling({ status: 'WAITING', reservationStatus: 'EXPIRED', receipts: [] }), false);
  assert.equal(depositNeedsPolling({ status: 'RELEASED', reviewRequired: true }), true);
});
test('approval and correction labels distinguish waiting from bank-confirmed refund and preserve simulation label', () => {
  assert.match(depositEventLabels.REFUND_APPROVED, /chưa chuyển tiền/);
  assert.match(transferLabel({ status: 'NEEDS_CORRECTION' }), /chưa gửi chi/);
  assert.match(transferLabel({ status: 'FAILED' }), /tiền vẫn được giữ/);
  assert.match(transferLabel({ status: 'SUCCEEDED', providerMode: 'TEST' }), /MÔ PHỎNG/);
});
test('refund correction/review APIs retain private session, CAS, linked queue and resolved filter', async () => {
  const old = axiosClient.defaults.adapter, calls = [], signal = new AbortController().signal;
  tokenStorage.set({ token: 'b5-fixture', refreshToken: 'fixture' }); const epoch = tokenStorage.epoch();
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, config, data: { success: true, data: {} } }; };
  try {
    const body = pickupRefundUpdatePayload({ bankBin: '970422', accountNumber: '00001234', accountHolder: 'QA' }, 'AAAAAAAAAAE=');
    await pickupDepositApi.updateRefund(7, body, { sessionEpoch: epoch });
    await bankTransferApi.requestCorrection(8, { version: 'v', note: 'Check destination' }, { sessionEpoch: epoch });
    await bankTransferApi.list(1, signal, 9); await pickupDepositApi.reviews(2, signal, 'resolved');
    assert.deepEqual(calls.map(c => c.url), ['/pickup-deposits/receipts/7/refund-destination', '/admin/bank-transfers/8/request-correction', '/admin/bank-transfers', '/pickup-deposits/reviews']);
    assert.equal(calls[0].method, 'put'); assert.deepEqual(JSON.parse(calls[0].data), body);
    assert.deepEqual(calls[2].params, { page: 1, pickupReservationId: 9 }); assert.equal(calls[3].params.status, 'resolved');
    assert.ok(calls.every(c => c.headers.Authorization === 'Bearer b5-fixture')); assert.equal(calls[2].signal, signal);
    const count = calls.length; tokenStorage.clear(); await assert.rejects(() => pickupDepositApi.updateRefund(7, body, { sessionEpoch: epoch })); assert.equal(calls.length, count);
  } finally { axiosClient.defaults.adapter = old; tokenStorage.clear(); }
});
