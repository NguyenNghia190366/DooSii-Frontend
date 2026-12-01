import { serverDate } from './orderAdapter.js';
export function bannerUrl(value) {
  if (!value?.trim()) return null;
  const text = value.trim(); let uri;
  try { uri = new URL(text); } catch { throw new Error('Banner cần là đường dẫn HTTPS hợp lệ.'); }
  if (text.length > 500 || uri.protocol !== 'https:' || uri.username || uri.password) throw new Error('Banner cần là đường dẫn HTTPS hợp lệ, tối đa 500 ký tự.');
  return text;
}
export function eventPayload(values, storeId, fee, clientRequestId, now = Date.now()) {
  const title = (values.title || '').trim(), description = (values.description || '').trim();
  if (!title || title.length > 200 || description.length > 1000) throw new Error('Nhập tiêu đề tối đa 200 ký tự, mô tả tối đa 1.000 ký tự.');
  const time = new Date(values.eventTime);
  if (!Number.isFinite(time.getTime()) || time.getTime() <= now) throw new Error('Chọn ngày giờ diễn ra trong tương lai.');
  if (!Number.isInteger(Number(storeId)) || Number(storeId) <= 0 || !Number.isFinite(fee) || fee <= 0) throw new Error('Tải lại shop và phí trước khi đăng.');
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(clientRequestId || '')) throw new Error('Mã yêu cầu không hợp lệ.');
  return { storeId: Number(storeId), title, description: description || null, bannerUrl: bannerUrl(values.bannerUrl), eventTime: time.toISOString(), paymentMethod: 'WALLET', expectedFee: fee, clientRequestId };
}
export function eventStatus(item, now = Date.now()) {
  if (item.status === 'CANCELLED') return 'Đã hủy';
  if (item.status !== 'PAID_ACTIVE') return item.status === 'PENDING_PAYMENT' ? 'Chờ thanh toán' : item.status;
  return (serverDate(item.eventTime)?.getTime() || 0) <= now ? 'Đã đến giờ diễn ra' : 'Sắp diễn ra';
}
