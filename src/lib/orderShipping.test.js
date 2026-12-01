import test from 'node:test';
import assert from 'node:assert/strict';
import { shippingRequest } from './orderShipping.js';
test('shipping retains checkout carrier and normalizes tracking, legacy shipments allow manual carrier', () => {
  assert.deepEqual(shippingRequest({ shippingOptionCode: 'GHN' }, { shippingCarrier: 'OTHER', trackingCode: ' 00123 ' }), { shippingCarrier: 'GHN', trackingCode: '00123' });
  assert.deepEqual(shippingRequest({}, { shippingCarrier: ' TEST ', trackingCode: ' ABC ' }), { shippingCarrier: 'TEST', trackingCode: 'ABC' });
  assert.throws(() => shippingRequest({}, { shippingCarrier: 'T', trackingCode: 'A\nB' }));
  assert.throws(() => shippingRequest({}, { shippingCarrier: '', trackingCode: '123' }));
});
