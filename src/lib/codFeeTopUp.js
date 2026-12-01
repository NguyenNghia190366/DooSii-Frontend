export function topUpRequest(amount, clientRequestId) {
  const text = String(amount).trim();
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text)) || Number(text) < 10000 || Number(text) > 5000000) throw new Error('Nhập số tiền nguyên từ 10.000đ đến 5.000.000đ.');
  if (!clientRequestId) throw new Error('Thiếu mã yêu cầu nạp.');
  return { amount: Number(text), clientRequestId };
}
export const topUpLabels = { CREATING: 'Đang chuẩn bị thanh toán', PENDING: 'Chờ PayOS xác nhận', CREDITED: 'Đã cộng vào ví phí', EXPIRED: 'Đã hết hạn thanh toán', REVIEW_REQUIRED: 'Cần đối soát giao dịch' };
export const payOsCheckoutUrl = value => /^https:\/\/pay\.payos\.vn\//.test(value || '') ? value : null;
