import test from 'node:test';
import assert from 'node:assert/strict';
import { pickupDisputePayload, pickupResolutionPayload } from './pickupDeposit.js';
import { adaptPickup, pickupActions, pickupClock } from './pickup.js';
import { pickupDepositApi } from '../api/pickupDepositApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';

test('pickup paid deposit gates private code and handover while acceptance opens payment', () => {
  const serverTime = '2026-11-10T00:00:00Z';
  const row = adaptPickup({ id: 1, buyerId: 2, sellerId: 3, productId: 4, storeId: 5, version: 'AAAAAAAAAAE=', serverTime, status: 'PENDING', price: 102500, depositRequired: true, depositCollectionAvailable: true, depositStatus: null, depositAmount: 20500, amountAtStore: 82000, responseDeadline: '2026-11-10T02:00:00Z', expiresAt: '2026-11-10T03:30:00Z' });
  row.clock = pickupClock(serverTime, 0);
  const buyer = { id: 2, role: 'CasualUser' }, seller = { id: 3, role: 'Shopper' };
  assert.equal(pickupActions(row, seller, 0).canAccept, true);
  const waiting = { ...row, status: 'ACCEPTED', depositStatus: 'WAITING', depositPaymentDeadline: '2026-11-10T00:15:00Z' };
  assert.equal(pickupActions(waiting, buyer, 0).canCode, false); assert.equal(pickupActions(waiting, seller, 0).canComplete, false);
  assert.equal(pickupActions(waiting, seller, 15 * 60000).canComplete, false);
  const paid = { ...waiting, depositStatus: 'HOLDING' };
  assert.equal(pickupActions(paid, buyer, 20 * 60000).canCode, true); assert.equal(pickupActions(paid, seller, 0).canVerify, true); assert.equal(pickupActions(paid, seller, 0).canComplete, false);
  assert.equal(pickupActions({ ...paid, pickupCodeVerifiedAt: serverTime, pickupCodeVerifiedById: 3 }, seller, 0).canComplete, true);
  assert.equal(pickupActions({ ...paid, depositReviewRequired: true }, seller, 0).canComplete, false);
  assert.equal(pickupActions({ ...paid, depositStatus: 'REFUND_DUE' }, buyer, 0).canCode, false);
});
test('pickup dispute needs HTTPS evidence and admin refund needs returned-item/cash confirmation', () => {
  assert.deepEqual(pickupDisputePayload({ reason: ' QA ', evidenceUrl: 'https://example.invalid/proof.mp4' }), { reason: 'QA', evidenceUrl: 'https://example.invalid/proof.mp4' });
  for (const evidenceUrl of ['javascript:alert(1)', 'http://example.invalid/proof', 'https://user:password@example.invalid/proof']) assert.throws(() => pickupDisputePayload({ reason: 'QA', evidenceUrl }));
  assert.throws(() => pickupResolutionPayload({ version: 'v' }, { decision: 'REFUND', note: 'QA', confirmed: false }));
  assert.deepEqual(pickupResolutionPayload({ version: 'v' }, { decision: 'REFUND', note: ' QA ', confirmed: true }), { version: 'v', decision: 'REFUND', note: 'QA', confirmedReturnAndCashHandled: true });
  assert.throws(() => pickupResolutionPayload({ version: 'v' }, { decision: 'OTHER', note: 'QA' }));
});
test('deposit endpoints preserve session epoch, private status and receipt-specific refund destination', async () => {
  const old = axiosClient.defaults.adapter, calls = [], signal = new AbortController().signal;
  tokenStorage.set({ token: 'deposit-fixture', refreshToken: 'fixture' }); const epoch = tokenStorage.epoch();
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, config, data: { success: true, data: {} } }; };
  try {
    await pickupDepositApi.get(1, signal); await pickupDepositApi.qr(1, { sessionEpoch: epoch });
    await pickupDepositApi.refund(7, { bankBin: '970422', accountNumber: '0000123', accountHolder: 'QA' }, { sessionEpoch: epoch });
    await pickupDepositApi.dispute(1, { reason: 'QA', evidenceUrl: 'https://example.invalid/proof' }, { sessionEpoch: epoch });
    await pickupDepositApi.reviews(2, signal); await pickupDepositApi.resolve(1, { version: 'v', decision: 'RELEASE', note: 'QA', confirmedReturnAndCashHandled: false }, { sessionEpoch: epoch });
    assert.deepEqual(calls.map(c => c.url), ['/pickup-deposits/1', '/pickup-deposits/1/qr', '/pickup-deposits/receipts/7/refund', '/pickup-deposits/1/dispute', '/pickup-deposits/reviews', '/pickup-deposits/1/resolve']);
    assert.ok(calls.every(c => c.headers.Authorization === 'Bearer deposit-fixture')); assert.equal(calls[0].signal, signal);
    assert.equal(JSON.parse(calls[2].data).accountNumber, '0000123');
    const count = calls.length; tokenStorage.clear(); await assert.rejects(() => pickupDepositApi.qr(1, { sessionEpoch: epoch })); assert.equal(calls.length, count);
    assert.throws(() => pickupDepositApi.get('1/../../2'));
  } finally { axiosClient.defaults.adapter = old; tokenStorage.clear(); }
});
