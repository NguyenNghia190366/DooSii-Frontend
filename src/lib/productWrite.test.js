import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProductRequest, validateApiImages } from './productWrite.js';
import { adaptApiProduct } from './productAdapter.js';
import { productEditorData } from './productEditor.js';

const old = { id: 'old', file: { url: 'https://example.com/old.jpg' } };
const fresh = { id: 'new', file: new File(['image'], 'new.png', { type: 'image/png' }) };
function details() {
  return { categoryId: '7', name: ' Áo ', description: ' Mô tả ', price: '100000', size: ' M ', conditionPercent: '83',
    tags: ['Y2K'], styleTagIds: ['y2k'], media: [old, fresh], coverMediaId: fresh.id, sizeGuide: old,
    brand: 'Brand', origin: 'VN', material: 'Cotton', garmentType: 'top', condition: 'good', colors: ['Đen'],
    measurements: [{ name: 'Dài áo', unit: 'cm', value: '65.5' }], hasDefects: true,
    defects: [{ type: 'Vết bẩn', location: 'Cổ áo', severity: 'Nhẹ', note: '', mediaIds: [old.id, fresh.id] }] };
}
test('API payload keeps existing URLs, promotes cover and preserves guide, defects and measurements', async () => {
  const body = await buildProductRequest(details(), [old, fresh], { cache: new Map(), upload: async () => ({ url: 'https://example.com/new.png' }) });
  assert.deepEqual(body.imageUrls, ['https://example.com/new.png', old.file.url]);
  assert.equal(body.details.sizeGuideUrl, old.file.url);
  assert.deepEqual(body.details.defects[0].imageUrls, [old.file.url, 'https://example.com/new.png']);
  assert.equal(body.details.measurements[0].value, 65.5);
  assert.equal(body.conditionPercent, 83);
  assert.equal(body.details.condition, 'good');
  assert.equal(body.categoryId, 7);
  assert.deepEqual(body.details.styleTagIds, ['y2k']);
});
test('retry after partial upload failure reuses successful uploads and accepts new files', async () => {
  const cache = new Map(); let calls = 0;
  const second = { id: 'second', file: new File(['x'], 'second.png', { type: 'image/png' }) };
  const upload = async () => { calls++; if (calls === 2) throw new Error('Outage'); return { url: 'https://example.com/' + calls + '.png' }; };
  await assert.rejects(buildProductRequest(details(), [fresh, second], { cache, upload }), /Outage/);
  const body = await buildProductRequest(details(), [old, fresh, second], { cache, upload });
  assert.equal(calls, 3);
  assert.equal(body.imageUrls[0], 'https://example.com/1.png');
  await buildProductRequest(details(), [old, fresh, second], { cache, upload });
  assert.equal(calls, 3);
});
test('changed login session stops upload completion from becoming a product request', async () => {
  let changed = false;
  await assert.rejects(buildProductRequest(details(), [fresh], { cache: new Map(),
    upload: async () => { changed = true; return { url: 'https://example.com/x.jpg' }; },
    checkSession: () => { if (changed) throw new Error('Session changed'); },
  }), /Session changed/);
});
test('product images reject video, GIF and files above the server limit', () => {
  for (const type of ['video/mp4', 'image/gif']) assert.ok(validateApiImages([{ file: new File(['x'], 'x', { type }) }]));
  assert.ok(validateApiImages([{ file: new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' }) }]));
  assert.equal(validateApiImages([fresh, old]), '');
});
test('rich detail reload can be edited without losing remote media or separate condition values', () => {
  const product = adaptApiProduct({ id: 3, storeId: 2, title: 'Áo', category: { id: 7 }, conditionPercent: 83,
    images: [{ id: 5, displayOrder: 0, imageUrl: 'https://example.com/old.jpg' }],
    details: { material: 'Cotton', colors: ['Đen'], condition: 'good', garmentType: 'top',
      sizeGuideUrl: 'https://example.com/size.jpg', hasDefects: true,
      defects: [{ type: 'Vết bẩn', location: 'Cổ áo', severity: 'Nhẹ', imageUrls: ['https://example.com/defect.jpg'] }], measurements: [] } });
  const editor = productEditorData(product);
  assert.equal(editor.media[0].file.url, 'https://example.com/old.jpg');
  assert.equal(editor.defects[0].uploadedMedia[0].file.url, 'https://example.com/defect.jpg');
  assert.equal(editor.sizeGuide.file.url, 'https://example.com/size.jpg');
  assert.equal(editor.form.condition, 'good');
  assert.equal(editor.conditionPercent, 83);
});
