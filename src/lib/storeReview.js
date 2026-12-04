import { safeHttpsUrl } from './safeUrl.js';

export function validateStoreReview(draft) {
  if (!Number.isInteger(Number(draft.rating)) || Number(draft.rating) < 1 || Number(draft.rating) > 5) return 'Chọn điểm đánh giá từ 1 đến 5 sao.';
  if ((draft.comment || '').length > 2000) return 'Nhận xét tối đa 2000 ký tự.';
  return '';
}
export function storeReviewBody(draft, existing = null, orderId = null) {
  return { rating: Number(draft.rating), comment: draft.comment.trim(), images: existing?.images || [],
    ...(!existing && orderId ? { orderId } : {}) };
}
export const canReviewOrder = (order, userId) => ['COMPLETED_RELEASED', 'COD_COMPLETED'].includes(order.status) && String(order.buyerId) === String(userId) && (order.items || []).some(item => item.sourceType !== 'PASS_POST' && Number(item.productId) > 0);
export const safeReviewImage = url => safeHttpsUrl(url) || '';
