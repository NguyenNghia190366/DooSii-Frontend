import test from 'node:test';
import assert from 'node:assert/strict';
import { relocationPayload, relocationStatus, relocationReviewPayload, relocationPoint } from './shopRelocationRequest.js';
import { notificationTarget } from './notificationAdapter.js';
import { shopRelocationApi } from '../api/shopRelocationApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';

const key = 'd5260c49-558c-4a61-9991-b7d94ab283c7';
const form = { proposedAddress: ' Địa chỉ mới ', proposedLatitude: '0', proposedLongitude: '106.75', reason: ' Chuyển mặt bằng ', currentAddress: 'Fake', status: 'APPROVED', ownerId: 99 };

test('admin review requires explicit decision and reason; comparison map never invents missing coordinates', () => {
  assert.deepEqual(relocationReviewPayload('APPROVE', ' Đã kiểm tra ', key), { decision: 'APPROVE', reason: 'Đã kiểm tra', clientRequestId: key });
  assert.throws(() => relocationReviewPayload('', 'OK', key));
  assert.throws(() => relocationReviewPayload('REJECT', ' ', key));
  assert.throws(() => relocationReviewPayload('APPROVE', 'a'.repeat(1001), key));
  assert.throws(() => relocationReviewPayload('APPROVE', 'OK', 'bad'));
  assert.equal(relocationPoint(null, null), null); assert.equal(relocationPoint('', 0), null);
  assert.equal(relocationPoint(91, 0), null); assert.equal(relocationPoint(0, Infinity), null);
  assert.deepEqual(relocationPoint(0, 0), [0, 0]);
  assert.equal(notificationTarget('/shop-management/address-change'), '/shop-management/address-change');
  assert.equal(notificationTarget('/shop-management/address-change/unknown'), null);
});

test('admin relocation endpoints carry private session, paging and frozen review request identity', async () => {
  const original = axiosClient.defaults.adapter, calls = [], epoch = tokenStorage.epoch(), signal = new AbortController().signal;
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, headers: {}, config, data: { success: true, data: {} } }; };
  try {
    await shopRelocationApi.adminList({ status: 'PENDING', page: 2, pageSize: 10 }, signal);
    await shopRelocationApi.adminDetail(9, signal);
    await shopRelocationApi.review(9, relocationReviewPayload('REJECT', 'Sai địa chỉ', key), { sessionEpoch: epoch });
    assert.deepEqual(calls.map(c => [c.method, c.url]), [['get', '/admin/shop-relocations'], ['get', '/admin/shop-relocations/9'], ['post', '/admin/shop-relocations/9/review']]);
    assert.ok(calls.every(c => !c.publicRequest && c.sessionEpoch === epoch));
    assert.equal(calls[0].params.status, 'PENDING'); assert.equal(calls[0].signal, signal);
    assert.equal(JSON.parse(calls[2].data).clientRequestId, key);
    await assert.rejects(shopRelocationApi.review(9, {}, { sessionEpoch: epoch - 1 }), /Phiên đăng nhập/);
    assert.equal(calls.length, 3);
  } finally { axiosClient.defaults.adapter = original; }
});

test('relocation payload requires explicit finite coordinates and excludes status, owner, current snapshot and legacy schedule', () => {
  assert.deepEqual(relocationPayload(form, key), { proposedAddress: 'Địa chỉ mới', proposedLatitude: 0, proposedLongitude: 106.75, reason: 'Chuyển mặt bằng', clientRequestId: key });
  for (const patch of [{ proposedAddress: ' ' }, { proposedAddress: 'a'.repeat(501) }, { reason: ' ' }, { reason: 'a'.repeat(1001) }, { proposedLatitude: '' }, { proposedLatitude: null }, { proposedLatitude: 'NaN' }, { proposedLatitude: 91 }, { proposedLongitude: Infinity }, { proposedLongitude: -181 }]) assert.throws(() => relocationPayload({ ...form, ...patch }, key));
  assert.throws(() => relocationPayload(form, '00000000-0000-0000-0000-000000000000'));
  assert.equal(relocationStatus('PENDING'), 'Đang chờ duyệt'); assert.equal(relocationStatus('CANCELLED'), 'Đã hủy');
});

test('relocation Axios history is private/cancellable and writes preserve retry ID and session epoch', async () => {
  const original = axiosClient.defaults.adapter, calls = [], epoch = tokenStorage.epoch(), signal = new AbortController().signal;
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, headers: {}, config, data: { success: true, data: { id: 9 } } }; };
  try {
    await shopRelocationApi.list(7, { page: 2, pageSize: 10 }, signal);
    await shopRelocationApi.create(7, relocationPayload(form, key), { sessionEpoch: epoch });
    await shopRelocationApi.cancel(7, 9, { sessionEpoch: epoch });
    assert.deepEqual(calls.map(c => [c.method, c.url]), [['get', '/stores/7/relocation-requests'], ['post', '/stores/7/relocation-requests'], ['post', '/stores/7/relocation-requests/9/cancel']]);
    assert.equal(calls[0].signal, signal); assert.equal(calls[0].params.page, 2);
    assert.ok(calls.every(c => !c.publicRequest && c.sessionEpoch === epoch));
    assert.equal(JSON.parse(calls[1].data).clientRequestId, key);
    await assert.rejects(shopRelocationApi.create(7, relocationPayload(form, key), { sessionEpoch: epoch - 1 }), /Phiên đăng nhập/);
    assert.equal(calls.length, 3);
  } finally { axiosClient.defaults.adapter = original; }
});
