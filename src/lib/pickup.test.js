import test from 'node:test';
import assert from 'node:assert/strict';
import { pickupApi } from '../api/pickupApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { adaptPickup, pickupActions, pickupClock, pickupCreatePayload, pickupDate, pickupDirections, pickupId, pickupMutation, pickupNow, pickupPage, pickupReturnPath, pickupScheduled, vietnamInput } from './pickup.js';
const serverTime = '2026-10-28T03:00:00Z';
const item = () => ({ id: 1, buyerId: 2, sellerId: 3, productId: 4, storeId: 5, version: 'AAAAAAAAAAE=', status: 'ACCEPTED', productTitle: 'Áo', price: 250000, serverTime, responseDeadline: '2026-10-28T04:00:00Z', scheduledAt: '2026-10-28T05:00:00Z', expiresAt: '2026-10-28T05:30:00Z' });
test('pickup IDs and login return paths reject forged IDs and external navigation', () => {
  assert.equal(pickupId('2147483647'), 2147483647);
  for (const value of ['0', '01', '../2', '1.2', '2147483648', Infinity]) assert.equal(pickupId(value), null);
  for (const path of ['/holds', '/holds/new/4', '/holds?reservationId=1', '/holds/1']) assert.equal(pickupReturnPath(path), path);
  for (const path of ['//evil.example/holds', '/holds\\evil', '/holds/new/0', '/holds/1\n', '/holds#code']) assert.equal(pickupReturnPath(path), null);
});
test('pickup ordinary adapter preserves snapshots and excludes code material', () => {
  const row = adaptPickup({ ...item(), pickupCode: '123456', pickupCodeHash: 'secret', protectedPickupCode: 'secret' });
  assert.equal(row.price, 250000); assert.equal(row.productTitle, 'Áo');
  for (const key of ['pickupCode', 'pickupCodeHash', 'protectedPickupCode']) assert.equal(row[key], undefined);
  assert.throws(() => adaptPickup({ ...item(), id: 0 }));
  assert.equal(pickupPage({ items: [item()], page: 1, pageSize: 12, totalItems: 13, serverTime }).totalPages, 2);
});

test('pickup B1 keeps fee policy and exclusive request metadata without exposing the code', () => {
  const row = adaptPickup({ ...item(), status: 'PENDING', locksOnRequest: true, commissionFee: 2500, feeStatus: 'HELD', storeAddress: 'Snapshot address', pickupCode: 'secret' });
  assert.equal(row.locksOnRequest, true); assert.equal(row.commissionFee, 2500); assert.equal(row.feeStatus, 'HELD');
  assert.equal(row.storeAddress, 'Snapshot address'); assert.equal(row.pickupCode, undefined);
  assert.equal(adaptPickup(item()).feeStatus, 'LEGACY');
});
test('server clock counts elapsed time without trusting device date', () => {
  const clock = pickupClock(serverTime, 1000);
  assert.equal(pickupNow(clock, 61000), Date.parse(serverTime) + 60000); assert.equal(pickupNow(clock, 0), Date.parse(serverTime));
});
test('pickup roles, ownership, exact expiry and changed location gate actions', () => {
  const row = { ...adaptPickup(item()), clock: pickupClock(serverTime, 0) };
  const buyer = { id: 2, role: 'CasualUser' }, seller = { id: 3, role: 'Shopper' };
  assert.equal(pickupActions(row, buyer, 0).canCode, true); assert.equal(pickupActions(row, buyer, 0).canComplete, false);
  assert.equal(pickupActions(row, seller, 0).canVerify, true); assert.equal(pickupActions(row, seller, 0).canComplete, false);
  assert.equal(pickupActions({ ...row, pickupCodeVerifiedAt: serverTime, pickupCodeVerifiedById: 3 }, seller, 0).canComplete, true); assert.equal(pickupActions(row, seller, 0).canCode, false);
  assert.equal(pickupActions({ ...row, status: 'PENDING' }, seller, 0).canAccept, true);
  assert.equal(pickupActions(row, { id: 3, role: 'Admin' }, 0).canComplete, false);
  assert.equal(pickupActions(row, { id: 9, role: 'Shopper' }, 0).canCancel, false);
  assert.equal(pickupActions({ ...row, storeLocationChanged: true }, seller, 0).canComplete, false);
  assert.equal(pickupActions(row, seller, 2.5 * 3600000).canComplete, false);
  assert.equal(pickupActions({ ...row, status: 'COMPLETED' }, seller, 0).canComplete, false);
});
test('Vietnam appointment conversion is explicit and rejects calendar rollover', () => {
  assert.equal(pickupScheduled('2026-10-28T12:00'), '2026-10-28T05:00:00.000Z');
  assert.equal(vietnamInput(Date.parse(serverTime)), '2026-10-28T10:00');
  assert.throws(() => pickupScheduled('2026-02-30T12:00')); assert.ok(pickupDate('2026-10-28T05:00:00Z').includes('12:00'));
});
test('pickup create sends no authority fields and bounds the appointment', () => {
  const product = { id: 4, source: 'backend', version: 'AAAAAAAAAAE=', status: 'AVAILABLE', isPublished: true };
  const values = { scheduledAt: '2026-10-28T12:00', contactName: ' QA ', contactPhone: '0900000000', buyerNote: 'Hi', buyerId: 99, price: 1, status: 'COMPLETED' };
  const clock = pickupClock(serverTime, 0), key = '929c810e-e82d-4aad-8557-638b6a3c98fd';
  const request = pickupCreatePayload(product, values, clock, key, 0);
  assert.equal(request.contactName, 'QA'); assert.equal(request.scheduledAt, '2026-10-28T05:00:00.000Z'); assert.equal(request.clientRequestId, key);
  for (const field of ['buyerId', 'sellerId', 'price', 'status', 'storeId']) assert.equal(request[field], undefined);
  assert.throws(() => pickupCreatePayload(product, { ...values, scheduledAt: '2026-10-28T10:29' }, clock, key, 0));
  assert.throws(() => pickupCreatePayload({ ...product, status: 'LOCKED' }, values, clock, key, 0));
});
test('pickup verifies code first, then confirms exact cash and handover without resending code', () => {
  assert.deepEqual(pickupMutation(item(), 'verify', { code: '012345' }), { version: 'AAAAAAAAAAE=', pickupCode: '012345' });
  assert.throws(() => pickupMutation(item(), 'verify', { code: '12345' }));
  assert.throws(() => pickupMutation(item(), 'complete', { code: '012345', confirmed: true }));
  const verified = { ...item(), pickupCodeVerifiedAt: serverTime, pickupCodeVerifiedById: 3, amountAtStore: 82000 };
  assert.deepEqual(pickupMutation(verified, 'complete', { confirmed: true }), { version: 'AAAAAAAAAAE=', confirmedPaymentReceived: true, confirmedItemHandedOver: true, amountReceivedAtStore: 82000 });
  assert.throws(() => pickupMutation(verified, 'complete', { confirmed: false }));
  assert.throws(() => pickupMutation(item(), 'cancel', { reason: ' ' }));
  assert.deepEqual(pickupMutation(item(), 'cancel', { reason: ' Hủy ' }), { version: 'AAAAAAAAAAE=', reason: 'Hủy' });
});
test('pickup directions use numeric coordinates without inventing a location', () => {
  assert.ok(pickupDirections({ storeLatitude: 0, storeLongitude: 0 }).includes('0%2C0'));
  for (const row of [{}, { storeLatitude: '', storeLongitude: 0 }, { storeLatitude: 91, storeLongitude: 0 }]) assert.equal(pickupDirections(row), null);
});
test('pickup Axios uses private routes/epoch and cancellable no-store code requests', async () => {
  const old = axiosClient.defaults.adapter, calls = [], signal = new AbortController().signal;
  tokenStorage.set({ token: 'pickup-fixture', refreshToken: 'fixture' }); const epoch = tokenStorage.epoch();
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, config, data: { success: true, data: config.url.endsWith('/pickup-code') ? { reservationId: 1, pickupCode: '012345' } : item() } }; };
  try {
    await pickupApi.accept(1, { version: 'v' }, { sessionEpoch: epoch });
    await pickupApi.verify(1, { version: 'v', pickupCode: '012345' }, { sessionEpoch: epoch });
    await pickupApi.complete(1, { version: 'v', amountReceivedAtStore: 82000, confirmedPaymentReceived: true, confirmedItemHandedOver: true }, { sessionEpoch: epoch });
    await pickupApi.code(1, { signal, sessionEpoch: epoch });
    assert.deepEqual(calls.map(c => c.url), ['/pickup-reservations/1/accept', '/pickup-reservations/1/verify-code', '/pickup-reservations/1/complete', '/pickup-reservations/1/pickup-code']);
    assert.ok(calls.every(c => c.headers.Authorization === 'Bearer pickup-fixture' && c.sessionEpoch === epoch));
    assert.equal(calls[3].signal, signal); assert.equal(calls[3].headers['Cache-Control'], 'no-store');
    const before = calls.length; tokenStorage.clear(); await assert.rejects(() => pickupApi.cancel(1, { version: 'v', reason: 'QA' }, { sessionEpoch: epoch })); assert.equal(calls.length, before);
  } finally { axiosClient.defaults.adapter = old; tokenStorage.clear(); }
});
