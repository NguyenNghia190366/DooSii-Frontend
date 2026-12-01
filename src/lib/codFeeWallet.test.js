import test from 'node:test';
import assert from 'node:assert/strict';
import { axiosClient } from '../api/axiosClient.js';
import { codFeeWalletApi } from '../api/codFeeWalletApi.js';
test('COD fee wallet uses authenticated read-only endpoint and page cancellation', async () => {
  const original = axiosClient.defaults.adapter;
  const controller = new AbortController();
  try {
    axiosClient.defaults.adapter = async config => {
      assert.equal(config.method, 'get');
      assert.equal(config.url, '/seller/cod-fee-wallet');
      assert.deepEqual(config.params, { page: 2 });
      assert.equal(config.signal, controller.signal);
      return { status: 200, statusText: 'OK', config, headers: {}, data: { success: true, data: { availableBalance: 17500, heldBalance: 2500, items: [] } } };
    };
    assert.deepEqual(await codFeeWalletApi.get(2, controller.signal), { availableBalance: 17500, heldBalance: 2500, items: [] });
  } finally { axiosClient.defaults.adapter = original; }
});
