import test from 'node:test';
import assert from 'node:assert/strict';
import { walletApi } from '../api/walletApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { walletAccessResponse, walletAccessState } from './walletAccess.js';

test('wallet access requires a fresh explicit permission and never trusts loading, errors or truthy strings', () => {
  assert.equal(walletAccessState({ data: walletAccessResponse({ canUseWallet: true }), loading: false }), 'ALLOWED');
  assert.equal(walletAccessState({ data: walletAccessResponse({ canUseWallet: false }), loading: false }), 'DENIED');
  assert.equal(walletAccessState({ data: { canUseWallet: true }, loading: true }), 'LOADING');
  assert.equal(walletAccessState({ data: { canUseWallet: true }, error: 'Network error' }), 'ERROR');
  for (const data of [null, {}, { canUseWallet: 'true' }, { canUseWallet: 1 }, { status: 'APPROVED' }]) {
    assert.throws(() => walletAccessResponse(data));
    assert.equal(walletAccessState({ data, loading: false }), 'ERROR');
  }
});

test('wallet reads private Axios endpoints without deriving balances or changing negative transactions', async () => {
  const adapter = axiosClient.defaults.adapter;
  const fixture = { availableBalance: 321, escrowHoldingBalance: 45, pendingWithdrawalAmount: 50, totalRevenue: 999, transactions: [{ id: 'WDR-1', type: 'WITHDRAWAL', status: 'REJECTED', amount: -50 }] };
  const signal = new AbortController().signal, calls = [];
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, headers: {}, config, data: { success: true, data: config.url.endsWith('/withdrawals') ? [] : fixture } }; };
  try {
    assert.deepEqual(await walletApi.summary(signal), fixture);
    assert.deepEqual(await walletApi.withdrawals(signal), []);
    assert.deepEqual(calls.map(c => [c.method, c.url]), [['get', '/seller/wallet'], ['get', '/seller/wallet/withdrawals']]);
    assert.ok(calls.every(c => c.signal === signal && !c.publicRequest && c.sessionEpoch === tokenStorage.epoch()));
    const controller = new AbortController(); controller.abort();
    await assert.rejects(walletApi.summary(controller.signal));
    assert.equal(calls.length, 2);
    axiosClient.defaults.adapter = async config => ({ status: 200, headers: {}, config, data: { success: false, message: 'Không tải được ví' } });
    await assert.rejects(walletApi.summary(signal), /Không tải được ví/);
  } finally { axiosClient.defaults.adapter = adapter; }
});

test('PASS wallet access uses private cancellable authority request', async () => {
  const adapter = axiosClient.defaults.adapter;
  const signal = new AbortController().signal;
  let call;
  axiosClient.defaults.adapter = async config => { call = config; return { status: 200, headers: {}, config, data: { success: true, data: { canUseWallet: true, isPersonalSeller: true } } }; };
  try {
    assert.deepEqual(await walletApi.access(signal), { canUseWallet: true, isPersonalSeller: true });
    assert.equal(call.url, '/seller/wallet/access');
    assert.equal(call.signal, signal);
    assert.equal(call.sessionEpoch, tokenStorage.epoch());
    assert.ok(!call.publicRequest);
  } finally { axiosClient.defaults.adapter = adapter; }
});
