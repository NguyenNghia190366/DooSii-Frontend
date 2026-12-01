import { validateUploadImage } from '../api/uploadApi.js';
export const disputeStatuses = { PENDING_REVIEW: 'Chờ phân xử', REFUNDED_BUYER: 'Đã phân xử: hoàn tiền cho người mua', RELEASED_SELLER: 'Đã phân xử: giải ngân cho người bán' };
export function evidenceUrl(value) {
  if (!value?.trim()) return null;
  const text = value.trim(); let url;
  try { url = new URL(text); } catch { throw new Error('Đường dẫn bằng chứng không hợp lệ.'); }
  if (url.protocol !== 'https:' || url.username || url.password || text.length > 500) throw new Error('Bằng chứng phải dùng đường dẫn HTTPS, tối đa 500 ký tự.');
  return text;
}
export function canDispute(order, userId) { return String(order.buyerId) === String(userId) && order.canOpenDispute === true; }
export function validateDispute(reason, video, files) {
  if (!reason.trim() || reason.trim().length > 1000) throw new Error('Nhập lý do từ 1 đến 1000 ký tự.');
  const url = evidenceUrl(video);
  if (files.length > 5) throw new Error('Chọn tối đa 5 ảnh bằng chứng.');
  for (const file of files) validateUploadImage(file);
  if (!url && files.length < 2) throw new Error('Cần đường dẫn video mở hàng hoặc ít nhất 2 ảnh bằng chứng khác nhau.');
  return url;
}
export async function buildDispute(reason, video, files, { upload, cache, checkSession = () => {} }) {
  const url = validateDispute(reason, video, files), images = [];
  for (const file of files) {
    checkSession(); let saved = cache.get(file);
    if (!saved) { saved = await upload(file); cache.set(file, saved); }
    checkSession(); images.push(evidenceUrl(saved.url));
  }
  if (!url && new Set(images).size < 2) throw new Error('Cần ít nhất 2 ảnh bằng chứng khác nhau.');
  return { reason: reason.trim(), evidenceVideoUrl: url, evidenceImages: [...new Set(images)] };
}
export function arbitrationPayload(verdict, note) {
  if (!['REFUND_BUYER', 'RELEASE_SELLER'].includes(verdict) || !note.trim() || note.trim().length > 1000) throw new Error('Chọn quyết định và nhập giải trình từ 1 đến 1000 ký tự.');
  return { verdict, adminVerdict: note.trim() };
}
