import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptShop, adaptShopPage, hasShopLocation } from './shopAdapter.js';

test('shop detail and map responses share identity and coordinate types', () => {
  const detail = adaptShop({ id: 7, ownerId: 10, name: 'Shop', latitude: 10.8, longitude: 106.7, isActive: true, mediaUrls: ['https://example.com/shop.jpg'] });
  const map = adaptShopPage({ items: [{ storeId: 7, ownerId: 10, storeName: 'Shop', latitude: 10.8, longitude: 106.7 }], totalItems: 1, page: 1 });
  assert.equal(detail.id, map.items[0].id);
  assert.equal(detail.ownerId, map.items[0].ownerId);
  assert.equal(detail.coverImage, 'https://example.com/shop.jpg');
  assert.equal(map.totalItems, 1);
  assert.equal(hasShopLocation(detail), true);
});

test('missing or invalid shop coordinates never become a marker at zero', () => {
  for (const [latitude, longitude] of [[null, null], ['', ''], [91, 106], [10, -181], ['NaN', 106]]) {
    assert.equal(hasShopLocation(adaptShop({ id: 1, latitude, longitude })), false);
  }
  assert.equal(hasShopLocation(adaptShop({ id: 1, latitude: 0, longitude: 0 })), true);
  assert.equal(hasShopLocation(adaptShop({ id: 1, locations: [{ latitude: 10.8, longitude: 106.7 }] })), true);
});
