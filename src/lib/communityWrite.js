import { communityId } from './communityAdapter.js';
import { styleTags } from '../data/productOptions.js';

export const communityReasons = [['SCAM', 'Lừa đảo'], ['COUNTERFEIT', 'Hàng giả'], ['OFFENSIVE', 'Nội dung xúc phạm'], ['PROHIBITED_CONTENT', 'Nội dung bị cấm'], ['OTHER', 'Lý do khác']];
export const communityImageAccept = 'image/jpeg,image/png,image/webp,video/mp4';
export function validateCommunityImages(items) {
  if (!Array.isArray(items) || items.length > 10) return 'Tối đa 10 ảnh/video trong một bài.';
  let videos = 0, bytes = 0;
  for (const item of items) {
    if (item.id && !item.file) { if (item.mediaType === 'VIDEO') videos++; continue; }
    const file = item.file || item;
    const video = file.type === 'video/mp4' && /\.mp4$/i.test(file.name);
    if (!video && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !/\.(jpe?g|png|webp)$/i.test(file.name))) return 'Chỉ nhận ảnh JPG/PNG/WebP hoặc video MP4.';
    if (file.size <= 0 || file.size > (video ? 50 : 5) * 1024 * 1024) return video ? 'Mỗi video tối đa 50 MB.' : 'Mỗi ảnh phải lớn hơn 0 và không quá 5 MB.';
    if (video) videos++;
    bytes += file.size;
  }
  if (videos > 2) return 'Tối đa 2 video trong một bài.';
  return bytes > 140 * 1024 * 1024 ? 'Tổng tệp không được quá 140 MB.' : '';
}
const required = (value, max, message) => { const s = String(value ?? '').trim(); if (!s || s.length > max) throw new Error(message); return s; };
export function communityPostForm(type, values, media, options = {}) {
  if (!['PASS', 'OTHER'].includes(type)) throw new Error('Loại bài không hợp lệ.');
  if (type === 'PASS' && options.role && options.role !== 'CasualUser') throw new Error('Chỉ CasualUser được đăng PASS.');
  const invalid = validateCommunityImages(media); if (invalid) throw new Error(invalid);
  const payload = {
    type, title: required(values.title, 150, 'Tiêu đề cần từ 1 đến 150 ký tự.'),
    postDescription: required(values.postDescription, 5000, 'Nội dung bài cần từ 1 đến 5000 ký tự.'),
    passInfo: null,
    media: media.map((item, index) => {
      const storeId = item.store?.id ?? null, productId = item.product?.id ?? null;
      if (type === 'PASS' && (storeId || productId)) throw new Error('Bài PASS không được gắn shop hoặc sản phẩm.');
      if (options.role === 'Shopper' && storeId && !options.ownedStoreIds?.includes(Number(storeId))) throw new Error('Shopper chỉ được gắn shop và sản phẩm của mình.');
      if (item.attachmentUnavailable && !item.store && !item.product && !item.clearAttachment) throw new Error('Liên kết đã ngừng công khai. Hãy bỏ liên kết hoặc chọn lại shop/sản phẩm.');
      if ((item.caption || '').length > 1000) throw new Error('Chú thích tối đa 1000 ký tự.');
      return { ...(item.id ? { id: item.id } : { uploadKey: item.key }), mediaType: item.mediaType, caption: item.caption?.trim() || null,
        displayOrder: index, storeId: type === 'PASS' ? null : storeId, productId: type === 'PASS' ? null : productId };
    }),
  };
  if (options.version) payload.version = options.version;
  else {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(options.requestId || '')) throw new Error('Thiếu mã gửi bài. Hãy tải lại trang.');
    payload.clientRequestId = options.requestId;
  }
  if (type === 'PASS') {
    if (!media.some(m => m.mediaType === 'IMAGE')) throw new Error('Bài PASS cần ít nhất một ảnh sản phẩm.');
    const price = Number(values.price), condition = Number(values.conditionPercent);
    if (!/^\d+(?:\.\d{1,2})?$/.test(String(values.price)) || !Number.isFinite(price) || price <= 0 || price > Number.MAX_SAFE_INTEGER / 100) throw new Error('Giá phải lớn hơn 0, trong giới hạn cho phép và tối đa 2 số lẻ.');
    if (String(values.conditionPercent).trim() === '' || !Number.isInteger(condition) || condition < 0 || condition > 100) throw new Error('Độ mới phải là số nguyên từ 0 đến 100.');
    if (!Array.isArray(values.tags) || !values.tags.length || values.tags.length > 50 || values.tags.some(id => !styleTags.some(tag => tag.id === id)) || new Set(values.tags).size !== values.tags.length) throw new Error('Chọn ít nhất một phong cách hợp lệ, không trùng.');
    if (!['none', 'has'].includes(values.defectsMode)) throw new Error('Xác nhận sản phẩm có khuyết điểm hay không.');
    const measurements = (values.measurements || []).map(row => ({ name: required(row.name, 80, 'Số đo cần tên, tối đa 80 ký tự.'), unit: required(row.unit, 20, 'Số đo cần đơn vị, tối đa 20 ký tự.'), value: Number(row.value) }));
    if (measurements.length > 30 || measurements.some(m => !Number.isFinite(m.value) || m.value <= 0 || m.value > 1000000)) throw new Error('Tối đa 30 số đo, mỗi giá trị lớn hơn 0 và không vượt 1.000.000.');
    if ((values.productDescription || '').trim().length > 2000) throw new Error('Mô tả sản phẩm tối đa 2000 ký tự.');
    const shipping = [values.senderProvinceCode, values.senderAddress, values.sameProvinceFee, values.otherProvinceFee];
    if (shipping.some(v => v != null && String(v).trim() !== '')) {
      if (!/^\d{2}$/.test(values.senderProvinceCode || '') || !values.senderAddress?.trim() || values.senderAddress.trim().length > 500 ||
          [values.sameProvinceFee, values.otherProvinceFee].some(v => !/^\d+$/.test(String(v)) || !Number.isSafeInteger(Number(v)) || Number(v) > 100000000)) throw new Error('Cần nơi gửi và hai mức phí ship nguyên VND hợp lệ.');
    }
    payload.passInfo = {
      senderProvinceCode: values.senderProvinceCode || null, senderAddress: values.senderAddress?.trim() || null,
      sameProvinceFee: values.sameProvinceFee === '' || values.sameProvinceFee == null ? null : Number(values.sameProvinceFee),
      otherProvinceFee: values.otherProvinceFee === '' || values.otherProvinceFee == null ? null : Number(values.otherProvinceFee),
      productName: required(values.productName, 300, 'Tên sản phẩm cần từ 1 đến 300 ký tự.'), productDescription: values.productDescription?.trim() || null,
      price, size: required(values.size, 50, 'Nhập size, tối đa 50 ký tự.'), conditionPercent: condition,
      defects: values.defectsMode === 'none' ? 'Không có' : required(values.defects, 2000, 'Mô tả khuyết điểm cần từ 1 đến 2000 ký tự.'),
      styleTagIds: values.tags, measurements: measurements.length ? measurements : null,
    };
  }
  const form = new FormData(); form.append('payload', JSON.stringify(payload));
  media.filter(m => !m.id).forEach(m => form.append(m.key, m.file));
  return form;
}
export function communityDraftSignature(type, values, media) {
  return JSON.stringify({ type, values, media: media.map(m => ({ key: m.key, id: m.id, mediaType: m.mediaType, caption: m.caption, store: m.store?.id, product: m.product?.id, clearAttachment: m.clearAttachment })) });
}
export function communityCommentPayload(content, parentId, requestId) {
  if (!content.trim() || content.trim().length > 1000) throw new Error('Bình luận cần từ 1 đến 1000 ký tự.');
  return { content: content.trim(), parentCommentId: parentId || null, clientRequestId: requestId };
}
export const communityError = error => error.response?.data?.message || error.message || 'Không xử lý được yêu cầu.';
export function communityReturnPath(value) {
  if (typeof value !== 'string' || /[\s\\]/.test(value)) return null;
  return /^\/(?:community(?:\/new|\/posts\/(?:[1-9]\d*|(?:pass|other|spot)\/[1-9]\d*)(?:\/edit)?)?|admin\/community-reports)(?:\?[^\s\\#]*)?(?:#comments)?$/.test(value) ? value : null;
}
export function communityDraft(post) {
  const p = post?.passInfo;
  return {
    senderProvinceCode: p?.senderProvinceCode || '', senderAddress: p?.senderAddress || '',
    sameProvinceFee: p?.sameProvinceFee ?? '', otherProvinceFee: p?.otherProvinceFee ?? '',
    title: post?.title || '', postDescription: post?.content || '', productName: p?.productName || '', productDescription: p?.productDescription || '',
    price: p ? String(post.sellerPrice ?? p.price) : '', size: p?.size || '', conditionPercent: p?.conditionPercent ?? 100, tags: p?.styleTagIds || [],
    defectsMode: p ? p.defects === 'Không có' ? 'none' : 'has' : '', defects: p?.defects || '', measurements: p?.measurements || [],
  };
}
export function communityMediaType(file) { return file.type === 'video/mp4' ? 'VIDEO' : 'IMAGE'; }
export function communityCanPost(user) { return !user || ['CasualUser', 'Shopper'].includes(user.role); }
export function communityAttachmentId(value) { return communityId(value); }
