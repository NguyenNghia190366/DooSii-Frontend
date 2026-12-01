import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptShopSpotPage, shopSpotReturnPath, spotPage, spotShopId } from './shopSpot.js';
import { communityApi } from '../api/communityApi.js';
import { axiosClient } from '../api/axiosClient.js';
test('shop community adapter accepts linked products and rejects unrelated/PASS posts', () => {
  const item = { id: 7, type: 'OTHER', media: [{ id: 1, mediaType: 'IMAGE', sourceUrl: '/image.jpg', store: { id: 4 }, product: { id: 2 } }] };
  const result = { items: [item], page: 2, pageSize: 12, totalItems: 13 };
  const page = adaptShopSpotPage(result, 4); assert.equal(page.totalPages, 2); assert.equal(page.items[0].path, '/community/posts/7');
  assert.throws(() => adaptShopSpotPage(result, 5)); assert.throws(() => adaptShopSpotPage({ ...result, items: [{ ...item, type: 'PASS' }] }, 4));
});
test('shop navigation bounds IDs/pages and unsafe return paths', () => {
  assert.equal(spotPage('2'), 2); assert.equal(spotPage('1000001'), 1);
  for (const bad of ['-1', '0', 'abc', '2147483648', '', null]) assert.equal(spotShopId(bad), null);
  assert.equal(shopSpotReturnPath('/shop/4?tab=spot&spotPage=2'), '/shop/4?tab=spot&spotPage=2');
  for (const bad of ['//evil.test', '/shop/4?tab=spot\n', '/shop/4?tab=spot&next=https://evil.test', '/shop/4?tab=spot&spotPage=1000001']) assert.equal(shopSpotReturnPath(bad), null);
});
test('shop community calls new feed filtered by store and respects pagination', async () => {
  const original = axiosClient.defaults.adapter; let call;
  axiosClient.defaults.adapter = async config => { call = config; return { status: 200, config, data: { success: true, data: { items: [], totalItems: 0, page: 2, pageSize: 12 } } }; };
  try { const signal = new AbortController().signal; await communityApi.shopSpots(4, { page: 2, pageSize: 12 }, signal);
    assert.equal(call.url, '/community/posts'); assert.equal(call.signal, signal); assert.deepEqual(call.params, { page: 2, pageSize: 12, storeId: 4 });
    await assert.rejects(communityApi.shopSpots('../4', {}, signal));
  } finally { axiosClient.defaults.adapter = original; }
});
