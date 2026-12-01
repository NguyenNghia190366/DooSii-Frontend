import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptProductGroup, buildProductGroupRequest, clearAllGroupIntents, clearGroupIntent, groupEditorItems, isProductGroupId, newGroupItem, readGroupIntent, saveGroupIntent, validateProductGroupDraft } from './productGroup.js';
import { productGroupApi } from '../api/productGroupApi.js';
import { axiosClient } from '../api/axiosClient.js';

const remote = { id: 'remote', file: { url: 'https://example.com/a.jpg', type: 'image/jpeg' } };
const fresh = { id: 'fresh', file: new File(['image'], 'a.png', { type: 'image/png' }) };
const draft = file => ({ files: [file], details: { categoryId: 2, name: 'Áo', description: 'Cotton', price: '125000.5', size: 'M', conditionPercent: '90', tags: ['Basic'], brand: '', origin: '', material: 'Cotton', garmentType: 'top', condition: 'good', colors: ['Đen'], styleTagIds: ['basic'], hasDefects: false, measurements: [], defects: [], media: [file], coverMediaId: file.id, sizeGuide: null } });
const state = () => ({ title: ' Nhóm ', description: ' Mô tả ', sharedMedia: [remote], items: [0, 1].map(() => ({ ...newGroupItem(), draft: draft(remote) })) });
const options = (extra = {}) => ({ checkSession() {}, cache: new Map(), upload: async () => ({ url: 'https://example.com/upload.png' }), ...extra });
class MemoryStorage {
  entries = new Map();
  get length() { return this.entries.size; }
  key(i) { return [...this.entries.keys()][i]; }
  getItem(k) { return this.entries.get(k) ?? null; }
  setItem(k, v) { this.entries.set(k, v); }
  removeItem(k) { this.entries.delete(k); }
}
test('create builds strict independent products, stable item identities and no local commerce fields', async () => {
  const s = state(); const body = await buildProductGroupRequest(s, options());
  assert.equal(body.title, 'Nhóm'); assert.deepEqual(body.sharedImageUrls, [remote.file.url]);
  assert.equal(body.items[0].clientItemId, s.items[0].clientItemId);
  assert.equal(body.items[0].product.price, 125000.5);
  assert.deepEqual(Object.keys(body.items[0]).sort(), ['clientItemId', 'product']);
  for (const key of ['quantity', 'status', 'ownerId', 'storeId', 'productGroupId']) assert.equal(key in body.items[0].product, false);
  assert.equal('isPublished' in body, false);
});
test('update emits KEEP without product metadata, explicit removal, UPDATE child version and NEW GUID', async () => {
  const s = { ...state(), groupId: 4, version: 'group-version', isPublished: false, removedItems: [{ productId: 13, version: 'removed' }],
    items: [{ operation: 'KEEP', productId: 11, product: { status: 'SOLD' } }, { operation: 'UPDATE', productId: 12, version: 'child-version', draft: draft(remote) }, { ...newGroupItem(), draft: draft(remote) }] };
  const body = await buildProductGroupRequest(s, options());
  assert.deepEqual(body.items[0], { operation: 'KEEP', productId: 11 });
  assert.equal(body.items[1].version, 'child-version'); assert.equal(body.version, 'group-version');
  assert.equal(body.items[2].operation, 'NEW'); assert.equal(body.isPublished, false);
  assert.deepEqual(body.removedItems, [{ productId: 13, version: 'removed' }]);
});
test('group images and product photos share upload cache across partial failures and retries', async () => {
  const s = state(); s.sharedMedia = [fresh]; s.items[0].draft = draft(fresh);
  const second = { id: 'second', file: new File(['x'], 'b.png', { type: 'image/png' }) };
  s.items[1].draft = draft(second); let calls = 0;
  const opts = options({ upload: async () => { calls++; if (calls === 2) throw new Error('Outage'); return { url: `https://example.com/${calls}.png` }; } });
  await assert.rejects(buildProductGroupRequest(s, opts), /Outage/);
  const body = await buildProductGroupRequest(s, opts);
  assert.equal(calls, 3); assert.equal(body.sharedImageUrls[0], body.items[0].product.imageUrls[0]);
  assert.equal(s.items[0].clientItemId, body.items[0].clientItemId);
});
test('session change during upload prevents producing a group write', async () => {
  const s = state(); s.sharedMedia = [fresh]; let changed = false;
  await assert.rejects(buildProductGroupRequest(s, options({ checkSession: () => { if (changed) throw new Error('Session changed'); }, upload: async () => { changed = true; return { url: 'https://example.com/a.png' }; } })), /Session changed/);
});
test('group limits, duplicate shared URLs and server upload limits are enforced', async () => {
  const s = state(); s.items.pop(); assert.match(validateProductGroupDraft(s), /2 đến 30/);
  s.items = Array.from({ length: 31 }, () => ({ ...newGroupItem(), draft: draft(remote) })); assert.match(validateProductGroupDraft(s), /2 đến 30/);
  s.items = state().items; s.sharedMedia = [remote, remote]; await assert.rejects(buildProductGroupRequest(s, options()), /trùng/);
  s.sharedMedia = [{ file: new File(['x'], 'video.mp4', { type: 'video/mp4' }) }]; assert.match(validateProductGroupDraft(s), /5 MB/);
});
test('intent survives reload scoped to account/shop/group and cannot change with subsequent edits', async () => {
  const storage = new MemoryStorage(); const scope = { userId: 1, storeId: 2, groupId: null };
  const body = await buildProductGroupRequest(state(), options()); const intent = saveGroupIntent(scope, body, storage);
  body.title = 'Changed'; assert.equal(intent.body.title, 'Nhóm');
  assert.throws(() => { intent.body.title = 'Tampered'; }, TypeError);
  assert.deepEqual(readGroupIntent(scope, storage), intent);
  assert.equal(readGroupIntent({ ...scope, userId: 5 }, storage), null);
  assert.equal(readGroupIntent({ ...scope, groupId: 9 }, storage), null);
  storage.setItem('other-setting', 'keep'); clearAllGroupIntents(storage); assert.equal(storage.getItem('other-setting'), 'keep');
  assert.equal(readGroupIntent(scope, storage), null);
  saveGroupIntent(scope, body, storage); clearGroupIntent(scope, storage); assert.equal(readGroupIntent(scope, storage), null);
});
test('storage failure prevents freezing a request; corrupt or blocked storage never crashes reload', () => {
  const bad = { getItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); } };
  const scope = { userId: 1, storeId: 2 }; assert.equal(readGroupIntent(scope, bad), null);
  assert.throws(() => saveGroupIntent(scope, { items: [] }, bad), /quota/);
  const corrupt = new MemoryStorage();
  saveGroupIntent(scope, { clientRequestId: crypto.randomUUID(), title: { broken: true }, items: [] }, corrupt);
  assert.equal(readGroupIntent(scope, corrupt), null);
});
test('adapters preserve group relations, sold/hidden flags and remote photos without local lookup', () => {
  const group = adaptProductGroup({ id: 5, sharedImageUrls: ['https://example.com/shared.jpg'], products: [{ productId: 2, version: 'child', canEdit: false, canDetach: false, product: { id: 2, storeId: 7, title: 'Sold', status: 'SOLD', productGroupId: 5, isPublished: false, images: [] } }] }, true);
  const items = groupEditorItems(group); assert.equal(items[0].product.productGroupId, 5); assert.equal(items[0].product.isPublished, false);
  assert.equal(items[0].operation, 'KEEP'); assert.equal(items[0].canDetach, false); assert.equal(group.media[0].url, 'https://example.com/shared.jpg');
  for (const id of ['SHOP_BATCH_1', '0', '-1', 'abc', '9007199254740992']) assert.equal(isProductGroupId(id), false);
  assert.equal(isProductGroupId('12'), true);
});
test('six Axios routes use server pagination, public requests omit auth, and retry sends identical body', async () => {
  const previous = axiosClient.defaults.adapter; const calls = [];
  axiosClient.defaults.adapter = async config => { calls.push(config); return { config, status: 200, headers: {}, data: { success: true, data: { items: [], totalCount: 0 } } }; };
  try {
    const body = await buildProductGroupRequest(state(), options());
    await productGroupApi.create(2, body); await productGroupApi.create(2, body); await productGroupApi.update(4, body);
    await productGroupApi.managed(4); await productGroupApi.mine({ page: 2, pageSize: 6 }); await productGroupApi.listForShop(2, { page: 3, pageSize: 6 }); await productGroupApi.detail(4);
    assert.equal(calls[0].url, '/stores/2/product-groups'); assert.equal(calls[0].data, calls[1].data);
    assert.equal(calls[2].method, 'put'); assert.equal(calls[3].url, '/product-groups/4/manage');
    assert.equal(calls[4].params.page, 2); assert.equal(calls[5].params.page, 3);
    assert.equal(calls[5].publicRequest, true); assert.equal(calls[6].publicRequest, true);
    assert.equal(calls[3].publicRequest, undefined);
  } finally { axiosClient.defaults.adapter = previous; }
});
