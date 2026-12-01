import test from 'node:test';
import assert from 'node:assert/strict';
import { withdrawalPayload, processWithdrawalPayload } from './withdrawal.js';
import { walletApi } from '../api/walletApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';
const key = '6e1142b8-f963-432a-801b-64ce7ae07b33';
const values = { bankName: ' Bank ', accountNumber: '001234', accountHolder: ' người thử ', amount: '50000' };
test('withdrawal validates money and bank fields without losing leading zeros', () => {
  assert.deepEqual(withdrawalPayload(values, key), { bankName: 'Bank', accountNumber: '001234', accountHolder: 'NGƯỜI THỬ', amount: 50000, clientRequestId: key });
  for (const amount of ['0', '-1', '49999', '50000.5', '100000001', 'abc', '']) assert.throws(() => withdrawalPayload({ ...values, amount }, key));
  for (const changed of [{ bankName: ' ' }, { accountNumber: '12-34' }, { accountHolder: ' ' }]) assert.throws(() => withdrawalPayload({ ...values, ...changed }, key));
  assert.throws(() => withdrawalPayload(values, 'broken'));
});
test('admin decision requires explicit choice and trimmed explanation', () => {
  assert.deepEqual(processWithdrawalPayload('REJECT', ' Lý do '), { isApproved: false, adminNote: 'Lý do' });
  assert.deepEqual(processWithdrawalPayload('APPROVE', ' Duyệt '), { isApproved: true, adminNote: 'Duyệt' });
  assert.throws(() => processWithdrawalPayload('', 'Duyệt')); assert.throws(() => processWithdrawalPayload('APPROVE', ' '));
  assert.throws(() => processWithdrawalPayload('REJECT', 'x'.repeat(501)));
});
test('withdrawal Axios mutations retain request ID, private session and admin paging', async () => {
  const original = axiosClient.defaults.adapter, calls = [], epoch = tokenStorage.epoch(), signal = new AbortController().signal;
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, headers: {}, config, data: { success: true, data: {} } }; };
  try {
    await walletApi.withdraw(withdrawalPayload(values, key), { sessionEpoch: epoch });
    await walletApi.adminList({ status: 'PENDING', page: 2, pageSize: 10 }, signal);
    await walletApi.process(123, processWithdrawalPayload('REJECT', 'Test'), { sessionEpoch: epoch });
    assert.deepEqual(calls.map(c => [c.method,c.url]), [['post','/seller/wallet/withdraw'],['get','/Admin/withdrawals'],['post','/Admin/withdrawals/123/process']]);
    assert.equal(JSON.parse(calls[0].data).clientRequestId, key); assert.equal(calls[1].params.page, 2); assert.equal(calls[1].signal, signal);
    assert.ok(calls.every(c => !c.publicRequest && c.sessionEpoch === epoch));
    await assert.rejects(walletApi.withdraw(withdrawalPayload(values,key), { sessionEpoch: epoch - 1 }), /Phiên đăng nhập/);
    assert.equal(calls.length, 3);
  } finally { axiosClient.defaults.adapter = original; }
});
