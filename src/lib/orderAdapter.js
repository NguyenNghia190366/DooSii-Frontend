export const orderStatusLabels = {
  COD_PENDING: 'COD · chờ gửi hàng', COD_IN_TRANSIT: 'COD · đang giao hàng', COD_COMPLETED: 'COD · người bán xác nhận hoàn tất', COD_RETURNED: 'COD · giao không thành công, hàng đã hoàn',
  PENDING_PAYMENT: 'Chờ thanh toán', ESCROW_HOLDING: 'Đã thanh toán · chờ gửi hàng', IN_TRANSIT: 'Đang giao hàng',
  COMPLETED_RELEASED: 'Hoàn tất', DISPUTED: 'Đang khiếu nại', REFUNDED: 'Đã duyệt hoàn tiền', CANCELLED: 'Đã hủy',
};
export const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 2 }).format(value);
export function serverDate(value) {
  if (!value) return null;
  const parsed = new Date(/[zZ]$|[+-]\d{2}:\d{2}$/.test(value) ? value : value + 'Z');
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
export const dateLabel = value => serverDate(value)?.toLocaleString('vi-VN') || 'Chưa có thông tin';
export function adaptOrder(item) {
  return { ...item, items: item.items || [], source: 'backend', statusLabel: orderStatusLabels[item.status] || item.status };
}
export function checkoutRequest(quote, receiver, requestId, paymentMethod = 'PAYOS') {
  return { productId: quote.productId, productVersion: quote.productVersion, clientRequestId: requestId,
      receiverName: receiver.name.trim(), receiverPhone: receiver.phone.trim(), shippingAddress: receiver.address.trim(), paymentMethod,
      ...(quote.shippingQuoteVersion ? { receiverProvinceCode: receiver.provinceCode, shippingQuoteVersion: quote.shippingQuoteVersion,
        ...(quote.shippingOptionCode ? { shippingOptionCode: quote.shippingOptionCode } : {}),
        expectedTotalAmount: quote.totalAmount - (paymentMethod === 'COD' && !quote.feeIncludedInPrice ? quote.escrowFee : 0) } : {}) };
}
export function passCodCheckoutRequest(quote, receiver, requestId, paymentMethod = 'COD') {
  if (!['COD', 'PAYOS'].includes(paymentMethod)) throw new Error('Phương thức thanh toán PASS không hợp lệ.');
  const passPostId = Number(quote?.passPostId);
  if (!Number.isInteger(passPostId) || passPostId < 1 || passPostId > 2147483647 || !quote?.productVersion) throw new Error('Báo giá PASS không hợp lệ. Hãy tải lại.');
  if (!quote.shippingReady || !quote.shippingQuoteVersion || quote.receiverProvinceCode !== receiver.provinceCode || quote.receiverAddress !== receiver.address.trim()) throw new Error('Nơi nhận đã thay đổi hoặc báo giá chưa đủ. Hãy tải lại báo giá PASS.');
  const body = checkoutRequest(quote, receiver, requestId, paymentMethod);
  return { passPostId, productVersion: body.productVersion, clientRequestId: body.clientRequestId,
    receiverName: body.receiverName, receiverPhone: body.receiverPhone, shippingAddress: body.shippingAddress,
    receiverProvinceCode: receiver.provinceCode, shippingQuoteVersion: quote.shippingQuoteVersion, expectedTotalAmount: quote.totalAmount, paymentMethod };
}
export function orderActions(order, userId) {
  return { canPay: String(order.buyerId) === String(userId) && order.status === 'PENDING_PAYMENT' && !order.paymentReviewRequired,
    canShip: String(order.sellerId) === String(userId) && ['ESCROW_HOLDING', 'COD_PENDING'].includes(order.status),
    canCancel: (String(order.buyerId) === String(userId) && ['PENDING_PAYMENT', 'COD_PENDING'].includes(order.status)) || (String(order.sellerId) === String(userId) && order.status === 'COD_PENDING' && order.paymentMethod === 'COD'),
    canCollectCod: String(order.sellerId) === String(userId) && order.status === 'COD_IN_TRANSIT',
    canConfirm: String(order.buyerId) === String(userId) && order.status === 'IN_TRANSIT' };
}
export function remainingPaymentMs(expiresAt, serverTime, receivedAt, now = performance.now()) {
  const expiry = serverDate(expiresAt)?.getTime();
  const serverNow = serverDate(serverTime)?.getTime();
  if (!expiry || !serverNow) return 0;
  return Math.max(0, expiry - (serverNow + Math.max(0, now - receivedAt)));
}
