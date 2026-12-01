import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProductListing } from './productListing.js';
import { adaptApiProduct } from './productAdapter.js';
import { productEditorData } from './productEditor.js';

const image = (id = 'front') => ({ id, name: 'front.jpg', type: 'image/jpeg', size: 1000 });
const sample = () => ({
  name: 'Áo denim', price: '250000.50', garmentType: 'outerwear',
  description: 'Áo khoác vintage', material: 'Denim', colors: ['Xanh'], brand: '', origin: '',
  condition: 'good', hasDefects: true, styleTagIds: ['90s-vintage', 'denim-on-denim'],
  media: [image()], coverMediaId: 'front', sizeGuide: null,
  measurements: [{ name: 'Dài áo', unit: 'cm', value: '68.26' }],
  defects: [{ type: 'Phai màu', location: 'Cổ áo', severity: 'Nhẹ', note: 'Phai nhẹ', mediaIds: ['front'], uploadedMedia: [] }],
});

test('API single-item listing requires complete details without local inventory or legacy cover fallback', () => {
  assert.equal(validateProductListing(sample()), '');
  assert.equal(validateProductListing({ ...sample(), name: 'a'.repeat(300), hasDefects: false, defects: [], measurements: [] }), '');
  for (const override of [{ name: 'a'.repeat(301) }, { price: '' }, { price: 0 }, { price: Infinity }, { garmentType: 'other' }, { styleTagIds: [] }, { styleTagIds: ['unknown'] }, { hasDefects: null }, { defects: [] }, { coverMediaId: 'missing' }, { media: [], preserveLegacyImage: true }]) assert.ok(validateProductListing({ ...sample(), ...override }), JSON.stringify(override));
});

test('API form accepts only 1–5 supported images of at most 5 MB, including guide and defects', () => {
  for (const media of [Array.from({ length: 6 }, (_, i) => image(String(i))), [image(), image()], [{ ...image(), type: 'video/mp4' }], [{ ...image(), type: 'image/gif' }], [{ ...image(), size: 5 * 1024 * 1024 + 1 }]]) assert.ok(validateProductListing({ ...sample(), media }));
  assert.ok(validateProductListing({ ...sample(), sizeGuide: { ...image('guide'), type: 'video/mp4' } }));
  const flaw = { ...sample().defects[0], mediaIds: ['new'], uploadedMedia: [image('new')] };
  assert.equal(validateProductListing({ ...sample(), defects: [flaw] }), '');
  for (const override of [{ mediaIds: ['missing'] }, { mediaIds: ['front', 'front'] }, { mediaIds: ['front'], uploadedMedia: [image('front')] }, { uploadedMedia: [{ ...image('new'), type: 'video/webm' }] }]) assert.ok(validateProductListing({ ...sample(), defects: [{ ...flaw, ...override }] }));
});

test('measurement and defect references remain validated for single products and group drafts', () => {
  for (const value of ['', ' ', -1, 0, Infinity, 'abc']) assert.ok(validateProductListing({ ...sample(), measurements: [{ name: 'Dài áo', unit: 'cm', value }] }));
  assert.ok(validateProductListing({ ...sample(), hasDefects: false }));
  assert.ok(validateProductListing({ ...sample(), defects: [{ ...sample().defects[0], location: '' }] }));
});

test('reloaded API product can still be edited with existing remote gallery, guide and defect photos', () => {
  const product = adaptApiProduct({ id: 3, storeId: 2, title: 'Áo denim', description: 'Áo khoác vintage', price: 250000, category: { id: 7 }, conditionPercent: 83,
    images: [{ id: 5, displayOrder: 0, imageUrl: 'https://example.com/front.jpg' }],
    details: { ...sample(), sizeGuideUrl: 'https://example.com/guide.jpg', defects: [{ ...sample().defects[0], imageUrls: ['https://example.com/flaw.jpg'] }] } });
  const editor = productEditorData(product);
  const metadata = entry => ({ id: entry.id, ...entry.file });
  const details = { ...editor.form, colors: editor.form.colors.split(', '), media: editor.media.map(metadata), coverMediaId: editor.coverId,
    sizeGuide: metadata(editor.sizeGuide), styleTagIds: editor.selectedTags, measurements: editor.measurements,
    defects: editor.defects.map(row => ({ ...row, uploadedMedia: row.uploadedMedia.map(metadata) })) };
  assert.equal(validateProductListing(details), '');
});
