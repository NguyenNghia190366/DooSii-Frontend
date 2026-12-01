import test from 'node:test';
import assert from 'node:assert/strict';
import { readCatalogQuery, updateCatalogParams, catalogParams, validateCatalogPrices } from './catalogQuery.js';
import { productApi } from '../api/productApi.js';
import { axiosClient } from '../api/axiosClient.js';

test('catalog URL preserves filters across reload and sends zero/fractional prices', () => {
  const query = readCatalogQuery(new URLSearchParams('q=%C3%81o&categoryId=9&minPrice=0&maxPrice=120000.50&sort=price-asc&page=2'));
  assert.deepEqual(query, { q: 'Áo', categoryId: 9, minPrice: '0', maxPrice: '120000.50', sort: 'price-asc', page: 2 });
  assert.deepEqual(catalogParams(query), { ...query, pageSize: 12 });
});

test('changing filters resets pagination, navigation preserves other filters and unrelated URL fields', () => {
  const previous = new URLSearchParams('q=shirt&categoryId=4&page=3&sort=price-desc&ref=home');
  const filtered = updateCatalogParams(previous, { categoryId: 8 });
  assert.equal(filtered.get('page'), null);
  assert.equal(filtered.get('q'), 'shirt');
  assert.equal(filtered.get('sort'), 'price-desc');
  assert.equal(filtered.get('ref'), 'home');
  const page = updateCatalogParams(filtered, { page: 2 });
  assert.equal(page.get('page'), '2');
  assert.equal(page.get('categoryId'), '8');
  assert.equal(previous.get('page'), '3');
});

test('malformed URLs normalize safely; invalid ranges cannot issue requests', () => {
  const query = readCatalogQuery(new URLSearchParams('page=2147483647&categoryId=-1&sort=random&minPrice=NaN&maxPrice=-8'));
  assert.equal(query.page, 1); assert.equal(query.categoryId, ''); assert.equal(query.sort, 'newest');
  assert.equal(query.minPrice, ''); assert.equal(query.maxPrice, '');
  assert.ok(validateCatalogPrices('9', '8'));
  assert.ok(validateCatalogPrices('-1', '')); assert.ok(validateCatalogPrices('1.123', ''));
  assert.ok(validateCatalogPrices('1000000000001', ''));
  assert.equal(validateCatalogPrices('0', '1.50'), '');
  assert.equal(validateCatalogPrices('', ''), '');
});

test('catalog Axios request is anonymous and carries cancellation signal and server filters', async () => {
  const original = axiosClient.defaults.adapter;
  const controller = new AbortController();
  let captured;
  axiosClient.defaults.adapter = async config => {
    captured = config;
    return { status: 200, statusText: 'OK', headers: {}, config, data: { success: true, data: { items: [], totalCount: 0 } } };
  };
  try {
    assert.deepEqual(await productApi.catalog({ q: 'Áo', page: 2, pageSize: 12 }, controller.signal), { items: [], totalCount: 0 });
    assert.equal(captured.url, '/products'); assert.equal(captured.publicRequest, true);
    assert.equal(captured.signal, controller.signal); assert.equal(captured.params.page, 2);
  } finally { axiosClient.defaults.adapter = original; }
});
