import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptPickup, pickupActions, pickupClock, pickupMutation } from './pickup.js';

const time = '2026-11-10T00:00:00Z';
const fixture = patch => ({ id: 1, productId: 2, storeId: 3, buyerId: 4, sellerId: 5, version: 'AAAAAAAAAAE=', status: 'ACCEPTED', price: 102500, amountAtStore: 82000, depositAmount: 20500, depositRequired: true, depositStatus: 'HOLDING', expiresAt: '2026-11-10T03:00:00Z', serverTime: time, ...patch });
const seller = { id: 5, role: 'Shopper' }, buyer = { id: 4, role: 'CasualUser' };

test('verification records travel in ordinary response while code material stays private', () => {
  const row = adaptPickup(fixture({ pickupCodeVerifiedAt: time, pickupCodeVerifiedById: 5, pickupCode: '012345', pickupCodeHash: 'private', protectedPickupCode: 'private' }));
  assert.equal(row.pickupCodeVerifiedAt, time); assert.equal(row.pickupCodeVerifiedById, 5);
  for (const key of ['pickupCode', 'pickupCodeHash', 'protectedPickupCode']) assert.equal(row[key], undefined);
});
test('handover requires a complete verification stamp from the seller and still respects deposit, expiry and cancellation', () => {
  const row = { ...adaptPickup(fixture({ pickupCodeVerifiedAt: time, pickupCodeVerifiedById: 5 })), clock: pickupClock(time, 0) };
  assert.equal(pickupActions(row, seller, 0).canComplete, true);
  assert.equal(pickupActions(row, seller, 0).canVerify, false);
  assert.equal(pickupActions(row, buyer, 0).canCode, false);
  assert.equal(pickupActions(row, buyer, 0).canCancel, true);
  for (const patch of [{ pickupCodeVerifiedAt: null }, { pickupCodeVerifiedAt: 'invalid' }, { pickupCodeVerifiedById: null }, { pickupCodeVerifiedById: 6 }, { depositStatus: 'WAITING' }, { depositReviewRequired: true }, { status: 'CANCELLED' }, { storeLocationChanged: true }]) assert.equal(pickupActions({ ...row, ...patch }, seller, 0).canComplete, false);
  assert.equal(pickupActions(row, seller, 3 * 3600000).canComplete, false);
});
test('verification payload cannot claim payment; final confirmation uses only remaining cash, not web total or raw code', () => {
  const row = adaptPickup(fixture({ pickupCodeVerifiedAt: time, pickupCodeVerifiedById: 5 }));
  assert.deepEqual(pickupMutation(row, 'verify', { code: '012345', confirmed: true, amount: 1 }), { version: row.version, pickupCode: '012345' });
  assert.deepEqual(pickupMutation(row, 'complete', { code: '012345', confirmed: true, amount: 102500 }), { version: row.version, amountReceivedAtStore: 82000, confirmedPaymentReceived: true, confirmedItemHandedOver: true });
  assert.throws(() => pickupMutation(row, 'complete', { confirmed: false }));
});
