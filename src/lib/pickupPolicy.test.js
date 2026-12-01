import test from 'node:test';
import assert from 'node:assert/strict';
import { pickupQuoteAgreement, adaptPickup, pickupActions, pickupClock } from './pickup.js';
import { pickupApi } from '../api/pickupApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';

const product = { id: 4, version: 'AAAAAAAAAAE=' };
const quote = { productId: 4, productVersion: product.version, quoteVersion: 'a'.repeat(64), price: 102500, depositRequired: true, depositRate: 0.2, depositAmount: 20500, amountAtStore: 82000, refundPolicy: 'REFUND_ALL_V1' };
test('pickup quote accepts server agreement and checks complete amounts, policy and product version', () => {
  assert.equal(pickupQuoteAgreement(quote, product), quote);
  assert.equal(pickupQuoteAgreement({ ...quote, depositRequired: false, depositRate: 0, depositAmount: 0, amountAtStore: 102500 }, product).depositAmount, 0);
  for (const patch of [{ productId: 5 }, { productVersion: 'changed' }, { quoteVersion: '' }, { price: NaN }, { depositAmount: 1 }, { amountAtStore: 102500 }, { refundPolicy: null }, { depositRate: 0.1 }]) assert.throws(() => pickupQuoteAgreement({ ...quote, ...patch }, product));
  assert.equal(pickupQuoteAgreement({ ...quote, price: 10252, depositAmount: 2051, amountAtStore: 8201 }, product).depositAmount, 2051);
});
test('unpaid deposit snapshot disables acceptance, secret code and completion while allowing cancellation/rejection', () => {
  const time = '2026-11-10T00:00:00Z';
  const row = adaptPickup({ id: 1, buyerId: 2, sellerId: 3, productId: 4, storeId: 5, version: product.version, status: 'PENDING', price: 102500, serverTime: time, responseDeadline: '2026-11-10T02:00:00Z', ...quote });
  row.clock = pickupClock(time, 0);
  assert.equal(row.depositAmount, 20500); assert.equal(row.amountAtStore, 82000);
  assert.equal(pickupActions(row, { id: 3, role: 'Shopper' }, 0).canAccept, false);
  assert.equal(pickupActions(row, { id: 3, role: 'Shopper' }, 0).canReject, true);
  assert.equal(pickupActions(row, { id: 2, role: 'CasualUser' }, 0).canCancel, true);
  const accepted = { ...row, status: 'ACCEPTED', expiresAt: '2026-11-10T04:00:00Z' };
  assert.equal(pickupActions(accepted, { id: 3, role: 'Shopper' }, 0).canComplete, false);
  assert.equal(pickupActions(accepted, { id: 2, role: 'CasualUser' }, 0).canCode, false);
});
test('pickup policy and quote API retain private session, cancellation and settings version', async () => {
  const old = axiosClient.defaults.adapter, calls = [], signal = new AbortController().signal;
  tokenStorage.set({ token: 'policy-fixture', refreshToken: 'fixture' }); const epoch = tokenStorage.epoch();
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, config, data: { success: true, data: quote } }; };
  try {
    await pickupApi.settings(signal); await pickupApi.quote(4, signal);
    await pickupApi.saveSettings({ depositEnabled: true, version: product.version }, { sessionEpoch: epoch });
    assert.deepEqual(calls.map(c => c.url), ['/pickup-reservations/settings/me', '/pickup-reservations/quote/4', '/pickup-reservations/settings/me']);
    assert.ok(calls.every(c => c.headers.Authorization === 'Bearer policy-fixture'));
    assert.equal(calls[0].signal, signal); assert.equal(calls[1].signal, signal);
    assert.deepEqual(JSON.parse(calls[2].data), { depositEnabled: true, version: product.version });
    const count = calls.length; tokenStorage.clear(); await assert.rejects(() => pickupApi.saveSettings({ depositEnabled: false, version: '' }, { sessionEpoch: epoch })); assert.equal(calls.length, count);
  } finally { axiosClient.defaults.adapter = old; tokenStorage.clear(); }
});
