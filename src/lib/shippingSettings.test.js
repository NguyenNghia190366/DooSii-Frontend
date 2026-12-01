import test from 'node:test';
import assert from 'node:assert/strict';
import { shippingSettingsPayload } from './shippingSettings.js';
import { checkoutRequest } from './orderAdapter.js';
import { shippingSettingsApi } from '../api/shippingSettingsApi.js';
import { orderApi } from '../api/orderApi.js';
import { axiosClient } from '../api/axiosClient.js';
test('multiple carriers retain separate fees and prevent duplicates or no enabled option', () => {
  const values = { enabled: true, provinceCode: '79', senderAddress: 'TEST', carriers: [{ code: 'GHN', enabled: true, sameProvinceFee: '20000', otherProvinceFee: '35000' }, { code: 'GHTK', enabled: true, sameProvinceFee: '15000', otherProvinceFee: '30000' }] };
  const payload = shippingSettingsPayload(values, 'version');
  assert.equal(payload.carriers[0].sameProvinceFee, 20000); assert.equal(payload.carriers[1].sameProvinceFee, 15000);
  assert.throws(() => shippingSettingsPayload({ ...values, carriers: [values.carriers[0], values.carriers[0]] }));
  assert.throws(() => shippingSettingsPayload({ ...values, carriers: [] }));
  const body = checkoutRequest({ productId: 1, shippingQuoteVersion: 'q', shippingOptionCode: 'GHN', totalAmount: 10, escrowFee: 0 }, { name: 'T', phone: '0', address: 'T', provinceCode: '79' }, 'retry');
  assert.equal(body.shippingOptionCode, 'GHN');
});
test('shipping settings allow zero and reject invalid money', () => {
  const values = { enabled: true, provinceCode: '01', senderAddress: ' TEST ', sameProvinceFee: '0', otherProvinceFee: '35000' };
  assert.deepEqual(shippingSettingsPayload(values, 'v1'), { ...values, senderAddress: 'TEST', sameProvinceFee: 0, otherProvinceFee: 35000, version: 'v1' });
  for (const fee of ['', '-1', '1.5', '1000001', 'NaN']) assert.throws(() => shippingSettingsPayload({ ...values, sameProvinceFee: fee }));
});
test('checkout sends reviewed total and shipping version for online and COD', () => {
  const quote = { productId: 1, productVersion: 'v', shippingQuoteVersion: 's', totalAmount: 122500, escrowFee: 2500 };
  const receiver = { name: ' TEST ', phone: '0900000000', address: ' ADDRESS ', provinceCode: '01' };
  const online = checkoutRequest(quote, receiver, 'retry');
  assert.equal(online.expectedTotalAmount, 122500); assert.equal(online.receiverProvinceCode, '01'); assert.equal(online.shippingQuoteVersion, 's');
  assert.equal(checkoutRequest(quote, receiver, 'retry', 'COD').expectedTotalAmount, 120000);
  assert.equal('shippingFee' in online, false);
});
test('shipping catalog is public, config writes private and quote includes destination', async () => {
  const original = axiosClient.defaults.adapter, calls = [];
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, headers: {}, config, data: { success: true, data: {} } }; };
  try {
    await shippingSettingsApi.provinces(); await shippingSettingsApi.save(2, { version: 'v' }); await orderApi.quote(3, undefined, '01');
    assert.equal(calls[0].publicRequest, true); assert.ok(!calls[1].publicRequest); assert.equal(calls[1].method, 'put');
    assert.equal(calls[2].params.receiverProvinceCode, '01');
  } finally { axiosClient.defaults.adapter = original; }
});
