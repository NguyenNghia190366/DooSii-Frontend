import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptCommunityPost, communityId, communityIdentity, communityPage, parseCommunityLocation, readCommunityQuery } from './communityAdapter.js';
import { communityApi } from '../api/communityApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';
const item = (type = 'OTHER') => ({ id: 8, type, title: 'Bài chia sẻ', postDescription: 'Hai dòng\nNội dung', visibilityStatus: 'ACTIVE', author: { id: 4, fullName: 'Ngọc' }, media: [
  { id: 2, mediaType: 'VIDEO', sourceUrl: '/clip.mp4', displayOrder: 1, caption: 'Video', store: { id: 9, name: 'Shop' } },
  { id: 3, mediaType: 'IMAGE', sourceUrl: '/front.jpg', displayOrder: 0 },
], summary: { reactionCount: 3, commentCount: 1, likedByMe: false }, passInfo: type === 'PASS' ? { productName: 'Áo', price: 120000.5, styleTagIds: ['basic'], size: 'M', conditionPercent: 90 } : null });
test('unified IDs have one canonical path, including legacy typed links', () => {
  for (const type of ['PASS', 'OTHER', 'spot', undefined]) assert.equal(communityIdentity(type, 8).path, '/community/posts/8');
  assert.equal(communityIdentity('SPOT', 8).postType, 'OTHER');
  assert.equal(communityIdentity('PASS', 8).key, communityIdentity('OTHER', 8).key);
  for (const bad of [0, -1, '1e2', '1.5', 2147483648, '../8', null, '']) assert.equal(communityId(bad), null);
  assert.equal(communityIdentity('product', 8), null);
});
test('adapter preserves independent post/product descriptions, video, links and status', () => {
  const dto = item('PASS'); dto.passInfo.productDescription = 'Mô tả áo'; dto.saleStatus = 'SOLD'; dto.version = 'version';
  const post = adaptCommunityPost(dto);
  assert.equal(post.content, dto.postDescription); assert.equal(post.passInfo.productDescription, 'Mô tả áo'); assert.equal(post.price, 120000.5);
  assert.equal(post.media[0].sourceUrl, '/front.jpg'); assert.equal(post.media[1].mediaType, 'VIDEO'); assert.equal(post.media[1].store.id, 9);
  assert.equal(post.saleStatus, 'SOLD'); assert.equal(post.status, 'ACTIVE'); assert.equal(post.version, 'version');
  assert.equal(adaptCommunityPost({ ...item(), media: [] }).media.length, 0);
  assert.throws(() => adaptCommunityPost({ id: 1, type: 'SPOT' }));
});
test('query and page normalization bounds pagination and does not invent coordinates', () => {
  assert.equal(readCommunityQuery(new URLSearchParams('page=1000001')).page, 1);
  assert.equal(readCommunityQuery(new URLSearchParams('radius=3')).radiusKm, 3);
  assert.deepEqual(parseCommunityLocation('0', '0'), { lat: 0, lng: 0 });
  for (const pair of [[null, null], ['', ''], ['91', '0'], ['0', 'Infinity']]) assert.equal(parseCommunityLocation(...pair), null);
  const page = communityPage({ items: [item()], totalItems: 13, page: 2, pageSize: 12 }, adaptCommunityPost);
  assert.equal(page.totalCount, 13); assert.equal(page.totalPages, 2);
  assert.throws(() => communityPage({ items: [], totalItems: -1, page: 1, pageSize: 12 }));
});
test('feed/detail/shop use unified API with inline summaries, explicit latitude and current viewer', async () => {
  const original = axiosClient.defaults.adapter, calls = [], signal = new AbortController().signal;
  axiosClient.defaults.adapter = async config => {
    calls.push(config); const data = config.url.endsWith('/8') ? item() : { items: [item()], totalItems: 1, page: 1, pageSize: 12 };
    return { status: 200, config, data: { success: true, data } };
  };
  try {
    const params = { tab: 'near-you', latitude: 10, longitude: 106, radiusKm: 3, page: 1, pageSize: 12 };
    await communityApi.feed(params, signal); await communityApi.detail(null, 8, signal); await communityApi.shopSpots(9, { page: 1, pageSize: 12 }, signal);
    assert.deepEqual(calls.map(c => c.url), ['/community/posts', '/community/posts/8', '/community/posts']);
    assert.deepEqual(calls[0].params, params); assert.equal(calls[2].params.storeId, 9); assert.ok(calls.every(c => c.publicRequest && c.signal === signal));
    tokenStorage.set({ token: 'viewer-fixture', refreshToken: 'refresh-fixture' }); await communityApi.detail(null, 8, signal);
    assert.equal(calls.at(-1).headers.Authorization, 'Bearer viewer-fixture'); assert.equal(calls.at(-1).publicRequest, false);
    assert.throws(() => communityApi.detail(null, '../8', signal));
  } finally { axiosClient.defaults.adapter = original; tokenStorage.clear(); }
});
