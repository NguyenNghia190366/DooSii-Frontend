import test from 'node:test';
import assert from 'node:assert/strict';
import { destinationPayload, transferLabel } from './bankTransfer.js';
import { withdrawalPayload } from './withdrawal.js';
import { bankTransferApi } from '../api/bankTransferApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';

test('refund destination preserves leading zeros and rejects malformed financial fields', () => {
  assert.deepEqual(destinationPayload({ bankBin: ' 970422 ', accountNumber: ' 000123 ', accountHolder: ' Nguyen Van A ' }), { bankBin: '970422', accountNumber: '000123', accountHolder: 'NGUYEN VAN A' });
  assert.throws(() => destinationPayload({ bankBin: 'bad', accountNumber: '1', accountHolder: 'A' }));
  assert.throws(() => destinationPayload({ bankBin: '970422', accountNumber: '1e6', accountHolder: 'A' }));
});
test('financial state labels distinguish provider acceptance and explicitly simulated success', () => {
  assert.match(transferLabel({ status: 'PROCESSING' }), /đang xử lý/);
  assert.doesNotMatch(transferLabel({ status: 'PROCESSING' }), /thành công/);
  assert.match(transferLabel({ status: 'SUCCEEDED', providerMode: 'TEST' }), /^\[MÔ PHỎNG\]/);
  assert.match(transferLabel({ status: 'REVIEW_REQUIRED' }), /chưa gửi lại/);
});
test('new withdrawal carries validated BIN without changing legacy request shape', () => {
  const values = { bankName: 'Test bank', accountNumber: '00001', accountHolder: 'TEST', amount: 50000 };
  const key = '00000000-0000-4000-8000-000000000001';
  assert.equal(withdrawalPayload({ ...values, bankBin: '970422' }, key).bankBin, '970422');
  assert.equal(Object.hasOwn(withdrawalPayload(values, key), 'bankBin'), false);
  assert.throws(() => withdrawalPayload({ ...values, bankBin: 'x' }, key));
});
test('refund and payout APIs retain private session and server-calculated amounts', async () => {
  const original = axiosClient.defaults.adapter, calls = [];
  axiosClient.defaults.adapter = async config => { calls.push(config); return { data: { success: true, data: {} }, config, status: 200, headers: {} }; };
  const signal = new AbortController().signal;
  try {
    await bankTransferApi.refund(1, signal);
    await bankTransferApi.requestRefund(1, destinationPayload({ bankBin: '970422', accountNumber: '0001', accountHolder: 'TEST' }), { sessionEpoch: tokenStorage.epoch() });
    await bankTransferApi.approve(2, { version: 'v', note: 'Checked' }, { sessionEpoch: tokenStorage.epoch() });
    await bankTransferApi.sync(2, { sessionEpoch: tokenStorage.epoch() });
    assert.deepEqual(calls.map(c => c.url), ['/Orders/1/refund-transfer', '/Orders/1/refund-transfer', '/admin/bank-transfers/2/approve', '/admin/bank-transfers/2/sync']);
    assert.equal(calls[0].signal, signal);
    assert.equal(Object.hasOwn(JSON.parse(calls[1].data), 'amount'), false);
    assert.ok(calls.every(c => !c.publicRequest && c.sessionEpoch === tokenStorage.epoch()));
  } finally { axiosClient.defaults.adapter = original; }
});
