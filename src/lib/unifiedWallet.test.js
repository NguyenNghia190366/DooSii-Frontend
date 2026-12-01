import test from 'node:test';
import assert from 'node:assert/strict';
import { canRequestWithdrawal, walletActivityLink, walletSourceParts } from './unifiedWallet.js';
import { walletApi } from '../api/walletApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';

test('withdrawal follows server authority and never spends fee-only or held funds', () => {
  const wallet = { availableBalance: 50000, feeSpendableBalance: 900000, canWithdraw: true, requiresReconciliation: false };
  assert.equal(canRequestWithdrawal(wallet, []), true);
  for (const change of [{ availableBalance: 49999 }, { availableBalance: NaN }, { availableBalance: '50000' }, { canWithdraw: false }, { canWithdraw: undefined }, { requiresReconciliation: true }]) assert.equal(canRequestWithdrawal({ ...wallet, ...change }, []), false);
  assert.equal(canRequestWithdrawal(wallet, null), false);
  assert.equal(canRequestWithdrawal(wallet, [{ status: 'PENDING' }]), false);
  assert.equal(canRequestWithdrawal(wallet, [{ status: 'REJECTED' }]), true);
});
test('activity displays backend source split without inventing unknown or legacy money', () => {
  assert.deepEqual(walletSourceParts({ source: 'MIXED', topUpAmount: 1000, earningsAmount: 1500 }).parts, [{ label: 'Tiền nạp', amount: 1000 }, { label: 'Tiền bán hàng', amount: 1500 }]);
  assert.equal(walletSourceParts({ source: 'UNKNOWN', amount: 2500 }).parts.length, 0);
  assert.equal(walletSourceParts({ source: 'MIXED', topUpAmount: 1000 }).parts.length, 0);
  assert.match(walletSourceParts({ source: 'LEGACY_TOP_UP', topUpAmount: 2500, earningsAmount: 0 }).label, /lịch sử/);
  assert.equal(walletSourceParts({ source: 'CUSTOMER_REFUND' }).parts.length, 0);
});
test('activity links reject forged IDs and point to correct order, pickup or topup', () => {
  assert.equal(walletActivityLink({ pickupReservationId: 2 }).to, '/holds/2');
  assert.equal(walletActivityLink({ orderId: 3 }).to, '/orders/3');
  assert.equal(walletActivityLink({ topUpId: 4 }).to, '#cod-fee-top-up');
  for (const orderId of ['https://evil.invalid', -1, 0, 2.5]) assert.equal(walletActivityLink({ orderId }), null);
});
test('unified history API preserves server pagination, private session and cancellation', async () => {
  const original = axiosClient.defaults.adapter, calls = [], signal = new AbortController().signal;
  const data = { page: 2, pageSize: 20, totalCount: 23, filter: 'FEES', items: [{ id: 'FEE-9', source: 'MIXED', amount: 2500, topUpAmount: 1000, earningsAmount: 1500 }] };
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, config, headers: {}, data: { success: true, data } }; };
  try {
    assert.deepEqual(await walletApi.transactions(2, 'FEES', signal), data);
    assert.equal(calls[0].url, '/seller/wallet/transactions'); assert.deepEqual(calls[0].params, { page: 2, filter: 'FEES' });
    assert.equal(calls[0].signal, signal); assert.equal(calls[0].sessionEpoch, tokenStorage.epoch()); assert.ok(!calls[0].publicRequest);
    const aborted = new AbortController(); aborted.abort(); await assert.rejects(walletApi.transactions(1, 'ALL', aborted.signal)); assert.equal(calls.length, 1);
  } finally { axiosClient.defaults.adapter = original; }
});
