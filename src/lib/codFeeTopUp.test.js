import test from 'node:test';
import assert from 'node:assert/strict';
import { topUpRequest, payOsCheckoutUrl } from './codFeeTopUp.js';
import { codFeeWalletApi } from '../api/codFeeWalletApi.js';
import { axiosClient } from '../api/axiosClient.js';
test('top-up amount is whole VND within limits; request contains no owner or claimed payment status', () => {
  assert.deepEqual(topUpRequest('50000', 'request'), { amount: 50000, clientRequestId: 'request' });
  for (const value of ['', '1e5', '-1', '9999', '10000.5', '5000001', 'Infinity']) assert.throws(() => topUpRequest(value, 'request'));
  assert.throws(() => topUpRequest(50000, ''));
  assert.equal(topUpRequest('5000000', 'request').amount, 5000000);
});
test('payment link only opens PayOS HTTPS origin', () => {
  assert.equal(payOsCheckoutUrl('https://pay.payos.vn/web/abc'), 'https://pay.payos.vn/web/abc');
  for (const value of ['javascript:alert(1)', 'https://pay.payos.vn.evil.test/x', 'http://pay.payos.vn/web/abc', 'https://evil.test/']) assert.equal(payOsCheckoutUrl(value), null);
});
test('top-up APIs keep mutations and status separate; retain session and idempotency', async () => {
  const original = axiosClient.defaults.adapter, calls = [];
  try {
    axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, statusText: 'OK', config, headers: {}, data: { success: true, data: {} } }; };
    const request = topUpRequest(50000, 'retry-id');
    await codFeeWalletApi.createTopUp(request);
    await codFeeWalletApi.topUp(4);
    await codFeeWalletApi.topUps();
    assert.deepEqual(calls.map(c => [c.method, c.url]), [['post', '/seller/cod-fee-wallet/top-ups'], ['get', '/seller/cod-fee-wallet/top-ups/4'], ['get', '/seller/cod-fee-wallet/top-ups']]);
    assert.equal(JSON.parse(calls[0].data).clientRequestId, 'retry-id');
  } finally { axiosClient.defaults.adapter = original; }
});
