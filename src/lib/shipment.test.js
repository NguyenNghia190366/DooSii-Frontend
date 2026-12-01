import test from 'node:test';
import assert from 'node:assert/strict';
import { shipmentLabel } from './shipment.js';
test('shipment labels distinguish carrier delivery, failure and simulation', () => {
  assert.equal(shipmentLabel('DELIVERED', 'LIVE'), 'Hãng xác nhận đã giao');
  assert.match(shipmentLabel('DELIVERED', 'TEST'), /MÔ PHỎNG/);
  assert.equal(shipmentLabel('RETURNING'), 'Đang hoàn về');
  assert.equal(shipmentLabel('unexpected'), 'Chưa xác định trạng thái');
});
