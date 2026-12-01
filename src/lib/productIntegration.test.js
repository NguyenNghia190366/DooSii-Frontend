import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptApiProduct, adaptApiProductPage, isApiProductId, parseStyleTags } from './productAdapter.js';

test('API detail and list share identity, preserve price/status/category, and sort remote images', () => {
  const common = { title: 'Áo', price: 129000.5, conditionPercent: 82, status: 'LOCKED', size: 'M', category: { id: 4, name: 'Áo', slug: 'ao' }, images: [
    { id: 12, displayOrder: 1, imageUrl: 'https://example.com/second.jpg' },
    { id: 11, displayOrder: 0, imageUrl: 'https://example.com/first.jpg' },
  ] };
  const list = adaptApiProduct({ ...common, id: 7, storeId: 2 });
  const detail = adaptApiProduct({ ...common, productId: 7, store: { storeId: 2, storeName: 'Shop', storePhone: '0901234567' } });
  assert.equal(list.id, detail.id);
  assert.equal(list.shopId, detail.shopId);
  assert.equal(detail.image, 'https://example.com/first.jpg');
  assert.equal(detail.media[1].url, 'https://example.com/second.jpg');
  assert.equal(detail.categoryId, 4);
  assert.equal(detail.price, 129000.5);
  assert.equal(detail.status, 'LOCKED');
  assert.equal(detail.shop.name, 'Shop');
  assert.equal(detail.quantity, undefined);
  assert.equal(detail.hasDefects, undefined);
  assert.equal(common.images[0].id, 12);
});

test('style tags accept JSON arrays or comma-separated strings without duplicates', () => {
  assert.deepEqual(parseStyleTags('["vintage", " basic ", "vintage"]'), ['vintage', 'basic']);
  assert.deepEqual(parseStyleTags('vintage, basic, , vintage'), ['vintage', 'basic']);
  assert.deepEqual(parseStyleTags(null), []);
  assert.deepEqual(parseStyleTags('[1, "basic"]'), ['basic']);
});

test('empty product pages preserve server pagination and no images stay empty', () => {
  assert.deepEqual(adaptApiProductPage({ items: [], totalCount: 0, totalPages: 0, page: 1, pageSize: 12 }), { items: [], totalCount: 0, totalPages: 0, page: 1, pageSize: 12 });
  const product = adaptApiProduct({ id: 3, storeId: 2, title: 'No image' });
  assert.deepEqual(product.media, []);
  assert.equal(product.image, '');
});

test('only server product IDs enter API detail; legacy IDs enter the retired notice', () => {
  for (const id of ['1', '407', 123]) assert.equal(isApiProductId(id), true);
  for (const id of ['PROD_01', 'SHOP_PRODUCT_abcd', 'PASS_abcd', undefined, 'abc', '']) assert.equal(isApiProductId(id), false);
});
