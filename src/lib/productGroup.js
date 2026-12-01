import { adaptApiProduct } from './productAdapter.js';
import { buildProductRequest, validateApiImages } from './productWrite.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { uploadPendingImages } from './imageBatchUpload.js';

export const isProductGroupId = id => /^[1-9]\d*$/.test(String(id || '')) && Number.isSafeInteger(Number(id));
export const groupPath = id => `/shop-batches/${id}`;
export const manageGroupPath = id => `/shop-batches/${id}/edit`;
export const money = value => Number(value).toLocaleString('vi-VN') + ' ₫';

export function adaptProductGroup(dto, managed = false) {
  return { ...dto, source: 'backend',
    media: (dto.sharedImages || dto.sharedImageUrls?.map((imageUrl, displayOrder) => ({ id: displayOrder, displayOrder, imageUrl })) || [])
      .slice().sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id)
      .map(i => ({ id: `group-image-${i.id}`, url: i.imageUrl, type: 'image/jpeg', size: 1, name: `Ảnh chung ${i.displayOrder + 1}` })),
    products: (dto.products || []).map(item => managed
      ? { ...item, product: adaptApiProduct(item.product) } : adaptApiProduct(item)),
  };
}
export function groupEditorItems(group) {
  return group.products.map(item => ({ key: `product-${item.productId}`, productId: item.productId,
    version: item.version, clientItemId: item.clientItemId, canEdit: item.canEdit, canDetach: item.canDetach,
    product: item.product, operation: 'KEEP', draft: null }));
}
export function newGroupItem() {
  return { key: crypto.randomUUID(), clientItemId: crypto.randomUUID(), operation: 'NEW', draft: null, canEdit: true, canDetach: true };
}
export function validateProductGroupDraft({ title, description, sharedMedia, items }) {
  if (!title.trim() || title.trim().length > 120) return 'Tiêu đề chung cần từ 1 đến 120 ký tự.';
  if (!description.trim() || description.trim().length > 2000) return 'Mô tả chung cần từ 1 đến 2.000 ký tự.';
  if (sharedMedia.length < 1 || sharedMedia.length > 30) return 'Chọn từ 1 đến 30 ảnh chung.';
  const error = validateApiImages(sharedMedia);
  if (error) return error;
  if (items.length < 2 || items.length > 30) return 'Mỗi bài cần từ 2 đến 30 món.';
  if (items.some(i => i.operation !== 'KEEP' && !i.draft)) return 'Lưu thông tin đầy đủ cho từng món trước khi đăng bài.';
  return '';
}
export async function buildProductGroupRequest(state, options) {
  const error = validateProductGroupDraft(state);
  if (error) throw new Error(error);
  const { checkSession, cache, upload, uploadMany, onProgress = () => {} } = options;
  if (uploadMany) {
    const files = [...state.sharedMedia, ...state.items.filter(item => item.operation !== 'KEEP').flatMap(item => item.draft.files)].map(item => item.file);
    await uploadPendingImages(files, { cache, uploadMany, checkSession, onProgress: (done, total) => onProgress(`Đang chuẩn bị ảnh ${done}/${total}…`) });
  }
  const sharedImageUrls = [];
  for (const item of state.sharedMedia) {
    checkSession();
    const saved = cache.get(item.file);
    let url = item.file.url || (typeof saved === 'string' ? saved : saved?.url);
    if (!url) { url = (await upload(item.file)).url; checkSession(); cache.set(item.file, url); }
    if (!/^https?:\/\//i.test(url || '')) throw new Error('Ảnh chung chưa có URL hợp lệ.');
    sharedImageUrls.push(url.trim());
  }
  if (new Set(sharedImageUrls).size !== sharedImageUrls.length) throw new Error('Ảnh chung không được trùng nhau.');
  const items = [];
  for (const [index, item] of state.items.entries()) {
    checkSession(); onProgress(`Đang chuẩn bị món ${index + 1}/${state.items.length}…`);
    if (item.operation === 'KEEP') { items.push({ operation: 'KEEP', productId: item.productId }); continue; }
    const product = await buildProductRequest(item.draft.details, item.draft.files, { upload, uploadMany, cache, checkSession });
    items.push(state.groupId
      ? item.productId ? { operation: 'UPDATE', productId: item.productId, version: item.version, product }
        : { operation: 'NEW', clientItemId: item.clientItemId, product }
      : { clientItemId: item.clientItemId, product });
  }
  checkSession();
  return { clientRequestId: crypto.randomUUID(), title: state.title.trim(), description: state.description.trim(), sharedImageUrls, items,
    ...(state.groupId ? { version: state.version, isPublished: state.isPublished,
      removedItems: state.removedItems.map(i => ({ productId: i.productId, version: i.version })) } : {}) };
}

const prefix = 'doosii-product-group-intent:';
function intentStorage() { try { return globalThis.sessionStorage; } catch { return null; } }
const scopeKey = scope => `${prefix}${scope.userId}:${scope.storeId}:${scope.groupId || 'new'}`;
const deepFreeze = object => { Object.values(object).forEach(value => { if (value && typeof value === 'object') deepFreeze(value); }); return Object.freeze(object); };
export function saveGroupIntent(scope, body, storage = intentStorage()) {
  const intent = deepFreeze(JSON.parse(JSON.stringify({ ...scope, body })));
  if (!storage) throw new Error('Cần cho phép lưu phiên trên trình duyệt để gửi bài an toàn.');
  storage.setItem(scopeKey(scope), JSON.stringify(intent));
  return intent;
}
export function readGroupIntent(scope, storage = intentStorage()) {
  try {
    const intent = JSON.parse(storage?.getItem(scopeKey(scope)) || 'null');
    if (!intent) return null;
    const body = intent.body;
    if (String(intent.userId) !== String(scope.userId) || String(intent.storeId) !== String(scope.storeId) || String(intent.groupId || '') !== String(scope.groupId || '') ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body?.clientRequestId || '') ||
      typeof body.title !== 'string' || typeof body.description !== 'string' || !Array.isArray(body.items) || body.items.length < 2 || body.items.length > 30 ||
      !Array.isArray(body.sharedImageUrls) || !body.sharedImageUrls.length || body.sharedImageUrls.some(u => typeof u !== 'string' || !/^https?:\/\//i.test(u)) ||
      (scope.groupId && (typeof body.version !== 'string' || typeof body.isPublished !== 'boolean' || !Array.isArray(body.removedItems)))) throw new Error('Invalid intent');
    return deepFreeze(intent);
  } catch { try { storage?.removeItem(scopeKey(scope)); } catch { /* Blocked storage must not crash the editor. */ } return null; }
}
export function clearGroupIntent(scope, storage = intentStorage()) { storage?.removeItem(scopeKey(scope)); }
export function clearAllGroupIntents(storage = intentStorage()) {
  if (!storage) return;
  for (let i = storage.length - 1; i >= 0; i--) { const key = storage.key(i); if (key?.startsWith(prefix)) storage.removeItem(key); }
}
tokenStorage.subscribe(() => { try { clearAllGroupIntents(); } catch { /* Session guard still blocks sending. */ } });
