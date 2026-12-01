import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDispute, evidenceUrl, validateDispute, canDispute, arbitrationPayload } from './dispute.js';
import { disputeApi } from '../api/disputeApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';
const photo = name => new File(['image'], `${name}.png`, { type: 'image/png' });
test('dispute eligibility uses server flag and current buyer identity', () => {
  assert.equal(canDispute({ buyerId: 1, canOpenDispute: true }, 1), true);
  assert.equal(canDispute({ buyerId: 1, canOpenDispute: false }, 1), false);
  assert.equal(canDispute({ buyerId: 1, canOpenDispute: true }, 2), false);
  assert.equal(canDispute({ buyerId: 1, status: 'IN_TRANSIT' }, 1), false);
});
test('evidence rejects unsafe URL, insufficient photos and invalid files before upload', () => {
  for (const value of ['javascript:alert(1)', 'http://example.com/a', 'https://user:pass@example.com/a', 'broken', 'https://example.com/' + 'x'.repeat(500)]) assert.throws(() => evidenceUrl(value));
  assert.equal(evidenceUrl(' https://example.com/video '), 'https://example.com/video');
  assert.throws(() => validateDispute(' ', 'https://example.com/video', []));
  assert.throws(() => validateDispute('Lỗi', '', [photo('one')]));
  assert.throws(() => validateDispute('Lỗi', '', Array.from({ length: 6 }, (_, i) => photo(String(i)))));
  assert.throws(() => validateDispute('Lỗi', 'https://example.com/video', [new File(['x'], 'a.gif', { type: 'image/gif' })]));
});
test('partial evidence upload retry reuses successful files and only posts allowed fields', async () => {
  const files = [photo('one'), photo('two')], cache = new Map(); let calls = 0;
  const upload = async file => { calls++; if (calls === 2) throw new Error('temporary failure'); return { url: `https://example.com/${file.name}` }; };
  await assert.rejects(buildDispute(' Lỗi sản phẩm ', '', files, { cache, upload }), /temporary failure/);
  const body = await buildDispute(' Lỗi sản phẩm ', '', files, { cache, upload });
  assert.equal(calls, 3); assert.deepEqual(body, { reason: 'Lỗi sản phẩm', evidenceVideoUrl: null, evidenceImages: ['https://example.com/one.png', 'https://example.com/two.png'] });
});
test('session switch during upload prevents submission; duplicate image URLs cannot satisfy minimum evidence', async () => {
  let active = true;
  await assert.rejects(buildDispute('Lỗi', '', [photo('a'), photo('b')], { cache: new Map(), upload: async () => { active = false; return { url: 'https://example.com/a' }; }, checkSession: () => { if (!active) throw new Error('changed session'); } }), /changed session/);
  await assert.rejects(buildDispute('Lỗi', '', [photo('a'), photo('a')], { cache: new Map(), upload: async () => ({ url: 'https://example.com/same' }) }), /khác nhau/);
});
test('arbitration requires explicit decision and explanation', () => {
  assert.deepEqual(arbitrationPayload('REFUND_BUYER', ' Không đúng mô tả '), { verdict: 'REFUND_BUYER', adminVerdict: 'Không đúng mô tả' });
  assert.throws(() => arbitrationPayload('OTHER', 'reason')); assert.throws(() => arbitrationPayload('RELEASE_SELLER', ' '));
});
test('Axios dispute endpoints remain private, cancellable and guarded against a previous login session', async () => {
  const original = axiosClient.defaults.adapter, calls = [], signal = new AbortController().signal, epoch = tokenStorage.epoch();
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, statusText: 'OK', headers: {}, config, data: { success: true, data: {} } }; };
  try {
    await disputeApi.forOrder(7, signal); await disputeApi.list({ status: 'PENDING_REVIEW', page: 2 }, signal);
    await disputeApi.create(7, { reason: 'Lỗi', evidenceImages: ['https://example.com/a', 'https://example.com/b'] }, { sessionEpoch: epoch });
    await disputeApi.arbitrate(9, arbitrationPayload('RELEASE_SELLER', 'Đã kiểm tra'), { sessionEpoch: epoch });
    assert.deepEqual(calls.map(call => [call.method, call.url]), [['get', '/Orders/7/dispute'], ['get', '/Admin/disputes'], ['post', '/Orders/7/dispute'], ['post', '/Admin/disputes/9/arbitrate']]);
    assert.ok(calls.every(call => !call.publicRequest)); assert.equal(calls[0].signal, signal); assert.equal(calls[1].params.page, 2);
    tokenStorage.clear(); await assert.rejects(disputeApi.arbitrate(9, {}, { sessionEpoch: epoch }), /Phiên đăng nhập/); assert.equal(calls.length, 4);
  } finally { axiosClient.defaults.adapter = original; }
});
