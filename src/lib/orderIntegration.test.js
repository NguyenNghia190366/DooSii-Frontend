import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptOrder, checkoutRequest, passCodCheckoutRequest, orderActions, remainingPaymentMs, serverDate } from './orderAdapter.js';
import { axiosClient, createApiClient, unwrap } from '../api/axiosClient.js';
import { orderApi } from '../api/orderApi.js';
import { tokenStorage } from '../api/tokenStorage.js';

test('checkout submits product identity/version and recipient, never client prices or seller IDs', () => {
  const body = checkoutRequest({ productId: 3, sellerId: 7, productVersion: 'version', productPrice: 100, shippingFee: 30, totalAmount: 133 }, { name: ' Người nhận ', phone: ' 0901234567 ', address: ' Địa chỉ ' }, 'request');
  assert.deepEqual(body, { productId: 3, productVersion: 'version', clientRequestId: 'request', receiverName: 'Người nhận', receiverPhone: '0901234567', shippingAddress: 'Địa chỉ', paymentMethod: 'PAYOS' });
});
test('PASS COD confirms destination and server quote total without authoritative client price or payment choice', () => {
  const quote = { passPostId: 8, productVersion: 'version', productPrice: 1, sellerId: 99, shippingReady: true, receiverProvinceCode: '79', receiverAddress: 'Address', shippingQuoteVersion: 'hash', totalAmount: 132500 };
  const receiver = { name: ' Buyer ', phone: ' 0900000000 ', address: ' Address ', provinceCode: '79' };
  const body = passCodCheckoutRequest(quote, receiver, 'request');
  assert.deepEqual(body, { passPostId: 8, productVersion: 'version', clientRequestId: 'request', receiverName: 'Buyer', receiverPhone: '0900000000', shippingAddress: 'Address', receiverProvinceCode: '79', shippingQuoteVersion: 'hash', expectedTotalAmount: 132500, paymentMethod: 'COD' });
  assert.equal(passCodCheckoutRequest(quote, receiver, 'request', 'PAYOS').paymentMethod, 'PAYOS');
  assert.throws(() => passCodCheckoutRequest(quote, { ...receiver, address: 'Changed' }, 'request'), /Nơi nhận/);
  assert.throws(() => passCodCheckoutRequest(quote, { ...receiver, provinceCode: '01' }, 'request'), /Nơi nhận/);
  assert.throws(() => passCodCheckoutRequest({ ...quote, shippingReady: false }, receiver, 'request'), /Nơi nhận/);
  assert.throws(() => passCodCheckoutRequest({ passPostId: 0 }, {}, 'request'), /Báo giá PASS/);
});
test('PASS COD quote and creation use their own API routes and session', async () => {
  const original = axiosClient.defaults.adapter, calls = [];
  axiosClient.defaults.adapter = async config => {
    calls.push({ url: config.url, method: config.method, body: config.data && JSON.parse(config.data), epoch: config.sessionEpoch });
    return { data: { success: true, data: { id: 9 } }, status: 200, config, headers: {} };
  };
  try {
    await orderApi.quotePassCod(8);
    await orderApi.createPassCod({ passPostId: 8, productVersion: 'v', clientRequestId: 'id', receiverName: 'Buyer', receiverPhone: '0900000000', shippingAddress: 'Address' }, { sessionEpoch: tokenStorage.epoch() });
    assert.deepEqual(calls.map(call => [call.method, call.url]), [['get', '/Orders/pass/8/quote'], ['post', '/Orders/pass/cod']]);
    assert.equal(calls[1].body.passPostId, 8); assert.equal(calls[1].epoch, tokenStorage.epoch());
    await orderApi.createPass({ passPostId: 8, paymentMethod: 'PAYOS', expectedTotalAmount: 132500 }, { sessionEpoch: tokenStorage.epoch() });
    assert.equal(calls[2].url, '/Orders/pass'); assert.equal(calls[2].body.paymentMethod, 'PAYOS'); assert.equal(calls[2].epoch, tokenStorage.epoch());
  } finally { axiosClient.defaults.adapter = original; }
});
test('order roles and statuses control payment, shipping and confirmation independently', () => {
  const order = { buyerId: 1, sellerId: 2, status: 'PENDING_PAYMENT' };
  assert.deepEqual(orderActions(order, 1), { canPay: true, canShip: false, canConfirm: false, canCancel: true, canCollectCod: false });
  assert.deepEqual(orderActions({ ...order, status: 'ESCROW_HOLDING' }, 2), { canPay: false, canShip: true, canConfirm: false, canCancel: false, canCollectCod: false });
  assert.equal(orderActions({ ...order, status: 'IN_TRANSIT' }, 1).canConfirm, true);
  for (const status of ['CANCELLED', 'COMPLETED_RELEASED', 'COD_COMPLETED', 'REFUNDED', 'DISPUTED']) assert.deepEqual(orderActions({ ...order, status }, 1), { canPay: false, canShip: false, canConfirm: false, canCancel: false, canCollectCod: false });
  assert.deepEqual(orderActions(order, 99), { canPay: false, canShip: false, canConfirm: false, canCancel: false, canCollectCod: false });
});
test('COD permits seller fulfilment without QR or escrow confirmation', () => {
  const order = { buyerId: 1, sellerId: 2, status: 'COD_PENDING', paymentMethod: 'COD' };
  assert.equal(orderActions(order, 1).canPay, false);
  assert.equal(orderActions(order, 1).canCancel, true);
  assert.equal(orderActions(order, 2).canShip, true);
  assert.equal(orderActions(order, 2).canCancel, true);
  assert.equal(orderActions({ ...order, status: 'COD_IN_TRANSIT' }, 1).canCancel, false);
  assert.equal(orderActions({ ...order, status: 'COD_IN_TRANSIT' }, 2).canCancel, false);
  assert.equal(orderActions({ ...order, status: 'COD_IN_TRANSIT' }, 1).canConfirm, false);
  assert.equal(orderActions({ ...order, status: 'COD_IN_TRANSIT' }, 2).canCollectCod, true);
  assert.equal(orderActions({ ...order, status: 'COD_IN_TRANSIT' }, 99).canCollectCod, false);
});

test('payment requiring reconciliation never offers another checkout', () => {
  const order = { buyerId: 1, sellerId: 2, status: 'PENDING_PAYMENT', paymentReviewRequired: true };
  assert.equal(orderActions(order, 1).canPay, false);
  assert.equal(orderActions(order, 2).canShip, false);
});

test('recording receipt uses a separate versioned endpoint from accepting goods', async () => {
  const original = axiosClient.defaults.adapter, calls = [];
  axiosClient.defaults.adapter = async config => {
    calls.push([config.url, JSON.parse(config.data)]);
    return { data: { success: true, data: {} }, status: 200, config, headers: {} };
  };
  try {
    await orderApi.delivered(7, { version: 'receipt-version' });
    await orderApi.confirmReceived(7, { version: 'accept-version' });
    assert.deepEqual(calls, [['/Orders/7/delivered', { version: 'receipt-version' }], ['/Orders/7/confirm-received', { version: 'accept-version' }]]);
  } finally { axiosClient.defaults.adapter = original; }
});
test('API order retains snapshots and amount; missing timezone is interpreted as server UTC', () => {
  const item = { id: 1, productNameSnapshot: 'Tên lúc đặt', priceSnapshot: 123000 };
  const order = adaptOrder({ id: 7, status: 'PENDING_PAYMENT', totalAmount: 156075, items: [item] });
  assert.equal(order.totalAmount, 156075);
  assert.equal(order.items[0].productNameSnapshot, 'Tên lúc đặt');
  assert.equal(serverDate('2026-10-14T10:00:00').toISOString(), '2026-10-14T10:00:00.000Z');
  assert.equal(serverDate('invalid'), null);
});
test('payment timer uses server time and elapsed duration, not the device wall clock', () => {
  assert.equal(remainingPaymentMs('2026-10-14T10:15:00Z', '2026-10-14T10:00:00Z', 100000, 160000), 840000);
  assert.equal(remainingPaymentMs('2026-10-14T10:15:00Z', '2026-10-14T10:00:00Z', 100000, 1000000), 0);
});
test('login epoch change before a queued order POST prevents sending to a different account', async () => {
  let epoch = 1; let sent = 0;
  const storage = { epoch: () => epoch, get: () => ({ token: 'token' }) };
  const api = createApiClient(storage, { adapter: async config => { sent++; return { data: { success: true, data: { id: 1 } }, status: 200, config, headers: {} }; } });
  const pending = api.post('/Orders/create-escrow', {}, { sessionEpoch: 1 }).then(unwrap);
  epoch = 2;
  await assert.rejects(pending, /Phiên đăng nhập/);
  assert.equal(sent, 0);
});
