import test from 'node:test';
import assert from 'node:assert/strict';
import { uploadImages } from '../api/uploadApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { uploadPendingImages } from './imageBatchUpload.js';
import { buildProductRequest } from './productWrite.js';
import { buildProductGroupRequest } from './productGroup.js';

const photo = index => new File(['image'], `${index}.png`, { type: 'image/png' });
const result = file => ({ url: `https://example.com/${file.name}`, publicId: `products/${file.name}` });

test('batch Axios sends ordered multipart files, folder and cancellation; prefers HTTPS and keeps publicId', async () => {
  const original = axiosClient.defaults.adapter;
  const files = [photo(1), photo(2)];
  const signal = new AbortController().signal;
  try {
    axiosClient.defaults.adapter = async config => {
      assert.equal(config.url, '/uploads/images');
      assert.equal(config.params.folder, 'stores');
      assert.equal(config.signal, signal);
      assert.deepEqual(config.data.getAll('files').map(file => file.name), ['1.png', '2.png']);
      assert.equal(config.data.get('file'), null);
      return { status: 201, config, data: { success: true, data: files.map(file => ({ ...result(file), secureUrl: `https://secure.example.com/${file.name}` })) } };
    };
    const saved = await uploadImages(files, 'stores', { signal });
    assert.deepEqual(saved.map(item => item.publicId), files.map(file => result(file).publicId));
    assert.equal(saved[0].url, 'https://secure.example.com/1.png');
    axiosClient.defaults.adapter = async config => ({ status: 201, config, data: { success: true, data: [result(files[0])] } });
    await assert.rejects(uploadImages(files, 'stores'), /không đầy đủ/);
  } finally { axiosClient.defaults.adapter = original; }
});

test('invalid count, format and size stop before any batch HTTP request', async () => {
  const original = axiosClient.defaults.adapter; let calls = 0;
  try {
    axiosClient.defaults.adapter = async () => { calls++; throw new Error('Unexpected HTTP'); };
    for (const files of [[], Array.from({ length: 6 }, (_, i) => photo(i)), [new File(['x'], 'a.gif', { type: 'image/gif' })], [new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })]]) {
      await assert.rejects(uploadImages(files, 'products'));
    }
    assert.equal(calls, 0);
  } finally { axiosClient.defaults.adapter = original; }
});

test('8 shop photos split 5+3; retry only sends failed batch and preserves output order and metadata', async () => {
  const files = Array.from({ length: 8 }, (_, i) => photo(i));
  const cache = new WeakMap(), batches = []; let fail = true;
  const uploadMany = async batch => { batches.push(batch); if (batches.length === 2 && fail) throw new Error('Outage'); return batch.map(result); };
  await assert.rejects(uploadPendingImages(files, { cache, uploadMany }), /Outage/);
  assert.equal(cache.has(files[4]), true); assert.equal(cache.has(files[5]), false);
  fail = false;
  const saved = await uploadPendingImages(files, { cache, uploadMany });
  assert.deepEqual(batches.map(batch => batch.length), [5, 3, 3]);
  assert.deepEqual(saved, files.map(result));
  await uploadPendingImages(files, { cache, uploadMany });
  assert.equal(batches.length, 3);
});

test('shared files upload once, existing URLs stay intact, and validation covers later batches before upload starts', async () => {
  const file = photo(1), existing = { url: 'https://example.com/old.jpg' }; let calls = 0;
  const options = { cache: new Map(), uploadMany: async batch => { calls++; assert.equal(batch.length, 1); return batch.map(result); } };
  const saved = await uploadPendingImages([existing, file, file], options);
  assert.deepEqual(saved, [existing, result(file), result(file)]); assert.equal(calls, 1);
  await assert.rejects(uploadPendingImages([...Array.from({ length: 5 }, (_, i) => photo(i)), new File(['x'], 'a.gif', { type: 'image/gif' })], options));
  assert.equal(calls, 1);
});

test('session changes and malformed batch responses never populate the cache or start later batches', async () => {
  const files = Array.from({ length: 6 }, (_, i) => photo(i)); const cache = new Map(); let changed = false, calls = 0;
  await assert.rejects(uploadPendingImages(files, { cache, checkSession: () => { if (changed) throw new Error('Session changed'); }, uploadMany: async batch => { calls++; changed = true; return batch.map(result); } }), /Session changed/);
  assert.equal(calls, 1); assert.equal(cache.size, 0);
  await assert.rejects(uploadPendingImages(files, { cache, uploadMany: async () => [] }), /không đầy đủ/);
  assert.equal(cache.size, 0);
});

function draft(files) {
  const media = files.map((file, index) => ({ id: `image-${index}`, file }));
  return { files: media, details: { categoryId: 1, name: 'Áo', description: 'Áo đẹp', price: 10000, conditionPercent: 90,
    media, coverMediaId: media[1]?.id || media[0].id, tags: [], brand: '', origin: '', material: '', measurements: [],
    sizeGuide: media[0], defects: [{ type: 'Vết bẩn', location: 'Cổ', severity: 'Nhẹ', note: '', mediaIds: [media[0].id] }] } };
}
test('product batch preserves cover, guide and defect references and reuses uploads after save retry', async () => {
  const item = draft([photo(1), photo(2)]); let calls = 0;
  const options = { cache: new Map(), uploadMany: async batch => { calls++; return batch.map(result); } };
  const body = await buildProductRequest(item.details, item.files, options);
  assert.deepEqual(body.imageUrls, [result(item.files[1].file).url, result(item.files[0].file).url]);
  assert.equal(body.details.sizeGuideUrl, body.imageUrls[1]);
  assert.deepEqual(body.details.defects[0].imageUrls, [body.imageUrls[1]]);
  await buildProductRequest(item.details, item.files, options); assert.equal(calls, 1);
});

test('product group combines shared and child photos into batches while reusing common files', async () => {
  const files = Array.from({ length: 7 }, (_, i) => photo(i)); const batches = [];
  const state = { title: 'Bài gộp', description: 'Mô tả', sharedMedia: [{ id: 'shared', file: files[0] }],
    items: [{ operation: 'NEW', clientItemId: 'a', draft: draft(files.slice(0, 4)) }, { operation: 'NEW', clientItemId: 'b', draft: draft(files.slice(4)) }] };
  const body = await buildProductGroupRequest(state, { cache: new Map(), checkSession() {}, uploadMany: async batch => { batches.push(batch); return batch.map(result); } });
  assert.deepEqual(batches.map(batch => batch.length), [5, 2]);
  assert.equal(body.sharedImageUrls[0], body.items[0].product.imageUrls[1]);
  assert.equal(body.items.length, 2);
});
