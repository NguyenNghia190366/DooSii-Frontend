export const pickupStatuses = { PENDING: 'Chờ shop duyệt', ACCEPTED: 'Shop đã nhận giữ', REJECTED: 'Shop từ chối', CANCELLED: 'Đã hủy', EXPIRED: 'Đã hết hạn', COMPLETED: 'Đã nhận tại shop' };
export const pickupReasons = { RESPONSE_TIMEOUT: 'Shop chưa phản hồi trong thời hạn.', PICKUP_TIMEOUT: 'Đã quá hạn đến nhận.', PRODUCT_RESERVED_ELSEWHERE: 'Shop đã nhận giữ món này cho khách khác.', ELIGIBILITY_LOST: 'Shop, sản phẩm hoặc tài khoản không còn đủ điều kiện.', PAYMENT_RECEIVED_AT_STORE: 'Shop đã giao hàng và xác nhận nhận đủ tiền tại quầy.' };
export function pickupId(value) { return /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) <= 2147483647 ? Number(value) : null; }
export const pickupCanUse = user => !!user && ['CasualUser', 'Shopper'].includes(user.role);
export const pickupPath = id => { if (!pickupId(id)) throw new Error('Lượt giữ không hợp lệ.'); return `/holds?reservationId=${Number(id)}`; };
export const pickupReturnPath = value => typeof value === 'string' && !/[\s\\#]/.test(value) && /^\/holds(?:\/new\/[1-9]\d*|\/[1-9]\d*)?(?:\?[^\s\\#]*)?$/.test(value) ? value : null;
export const monotonicNow = () => performance.now();
export function pickupClock(serverTime, receivedAt = monotonicNow()) {
  const ms = Date.parse(serverTime);
  if (!Number.isFinite(ms)) throw new Error('Không đọc được thời gian máy chủ. Hãy tải lại.');
  return { ms, receivedAt };
}
export const pickupNow = (clock, now = monotonicNow()) => clock.ms + Math.max(0, now - clock.receivedAt);
export function adaptPickup(item) {
  if (!pickupId(item?.id) || !pickupId(item.productId) || !pickupId(item.storeId) || !pickupId(item.buyerId) || !pickupId(item.sellerId) || typeof item.version !== 'string') throw new Error('Dữ liệu lượt giữ không hợp lệ.');
  // Select fields explicitly: private code material must not flow through an ordinary DTO.
  const { id, productId, storeId, buyerId, sellerId, status, version, productTitle, price, contactName, contactPhone, buyerNote,
    storeName, storeAddress, storeLatitude, storeLongitude, storeLocationChanged, scheduledAt, responseDeadline, expiresAt,
    createdAt, acceptedAt, closedAt, updatedAt, closeReason, serverTime } = item;
  return { id, productId, storeId, buyerId, sellerId, status, version, productTitle, price, contactName, contactPhone, buyerNote,
    locksOnRequest: item.locksOnRequest === true, commissionFee: item.commissionFee ?? null, feeStatus: item.feeStatus || 'LEGACY',
    pickupCodeVerifiedAt: item.pickupCodeVerifiedAt ?? null, pickupCodeVerifiedById: item.pickupCodeVerifiedById ?? null,
    depositStatus: item.depositStatus ?? null, depositPaymentDeadline: item.depositPaymentDeadline ?? null, depositPaidAt: item.depositPaidAt ?? null, depositReleaseAt: item.depositReleaseAt ?? null, depositReviewRequired: item.depositReviewRequired === true,
    depositRequired: item.depositRequired === true, depositRate: item.depositRate ?? 0, depositAmount: item.depositAmount ?? 0, amountAtStore: item.amountAtStore ?? price,
    refundPolicy: item.refundPolicy ?? null, quoteVersion: item.quoteVersion ?? null, depositCollectionAvailable: item.depositCollectionAvailable === true,
    storeName, storeAddress, storeLatitude, storeLongitude, storeLocationChanged: storeLocationChanged === true, scheduledAt,
    responseDeadline, expiresAt, createdAt, acceptedAt, closedAt, updatedAt, closeReason, clock: pickupClock(serverTime) };
}
export function pickupPage(page) {
  if (!Array.isArray(page?.items) || !Number.isInteger(page.totalItems) || page.totalItems < 0 || !Number.isInteger(page.pageSize) || page.pageSize < 1) throw new Error('Danh sách lượt giữ không hợp lệ.');
  return { ...page, items: page.items.map(adaptPickup), clock: pickupClock(page.serverTime), totalPages: Math.max(1, Math.ceil(page.totalItems / page.pageSize)) };
}
export function pickupActions(row, user, now = monotonicNow()) {
  const current = pickupNow(row.clock, now), deadline = Date.parse(row.status === 'PENDING' ? row.responseDeadline : row.expiresAt);
  const paymentLive = !row.depositRequired || row.depositStatus !== 'WAITING' || !row.depositPaymentDeadline || current < Date.parse(row.depositPaymentDeadline);
  const live = paymentLive && pickupCanUse(user) && ['PENDING', 'ACCEPTED'].includes(row.status) && Number.isFinite(deadline) && current < deadline;
  const buyer = Number(user?.id) === Number(row.buyerId), seller = user?.role === 'Shopper' && Number(user.id) === Number(row.sellerId);
  const verified = Number.isFinite(Date.parse(row.pickupCodeVerifiedAt)) && Number(row.pickupCodeVerifiedById) === Number(row.sellerId);
  const handover = live && row.status === 'ACCEPTED' && !row.storeLocationChanged && (!row.depositRequired || (row.depositStatus === 'HOLDING' && !row.depositReviewRequired));
  return { buyer, seller, expired: ['PENDING', 'ACCEPTED'].includes(row.status) && (!Number.isFinite(deadline) || current >= deadline),
    canAccept: live && seller && row.status === 'PENDING' && (!row.depositRequired || row.depositCollectionAvailable), canReject: live && seller && row.status === 'PENDING', canCancel: live && (buyer || seller),
    canCode: handover && buyer && !verified, canVerify: handover && seller && !verified,
    canComplete: handover && seller && verified };
}
export function vietnamInput(utc) { return new Date(Number(utc) + 7 * 3600000).toISOString().slice(0, 16); }
export function pickupScheduled(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value || '');
  if (!match) throw new Error('Chọn ngày và giờ đến shop theo giờ Việt Nam.');
  const [, y, m, d, h, minute] = match.map(Number), ms = Date.UTC(y, m - 1, d, h, minute) - 7 * 3600000;
  if (!Number.isFinite(ms) || vietnamInput(ms) !== value) throw new Error('Ngày hoặc giờ hẹn không hợp lệ.');
  return new Date(ms).toISOString();
}
export function pickupCreatePayload(product, values, clock, requestId, now = monotonicNow()) {
  const scheduledAt = pickupScheduled(values.scheduledAt), target = Date.parse(scheduledAt), current = pickupNow(clock, now);
  if (target < current + 30 * 60000 || target > current + 24 * 3600000) throw new Error('Giờ đến cần từ 30 phút đến 24 giờ tới.');
  const contactName = values.contactName?.trim(), contactPhone = values.contactPhone?.trim(), buyerNote = values.buyerNote?.trim() || null;
  if (!contactName || contactName.length > 256 || !contactPhone || contactPhone.length > 20 || !/^\+?[\d ()-]{6,20}$/.test(contactPhone) || (buyerNote?.length || 0) > 500) throw new Error('Nhập họ tên, số điện thoại hợp lệ và ghi chú tối đa 500 ký tự.');
  if (!pickupId(product.id) || product.source !== 'backend' || product.status !== 'AVAILABLE' || product.isPublished === false || !product.version) throw new Error('Sản phẩm không còn khả dụng. Hãy tải lại.');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId || '')) throw new Error('Thiếu mã gửi yêu cầu. Hãy tải lại trang.');
  return { productId: Number(product.id), productVersion: product.version, clientRequestId: requestId, scheduledAt, contactName, contactPhone, buyerNote };
}
export function pickupQuoteAgreement(quote, product) {
  if (!quote || quote.productId !== Number(product.id) || quote.productVersion !== product.version || !/^[a-f0-9]{64}$/.test(quote.quoteVersion || '') ||
    !Number.isFinite(quote.price) || quote.price <= 0 || typeof quote.depositRequired !== 'boolean' ||
    !Number.isInteger(quote.depositAmount) || quote.depositAmount < 0 || !Number.isFinite(quote.amountAtStore) || quote.amountAtStore < 0 ||
    Math.abs(quote.depositAmount + quote.amountAtStore - quote.price) > 0.001 || quote.refundPolicy !== 'REFUND_ALL_V1' ||
    (quote.depositRequired ? !Number.isInteger(quote.price) || quote.depositRate !== 0.2 || quote.depositAmount !== Math.ceil(quote.price / 5) : quote.depositAmount !== 0 || quote.depositRate !== 0))
    throw new Error('Báo giá giữ đồ không hợp lệ hoặc sản phẩm đã đổi. Hãy tải lại.');
  return quote;
}
export function pickupMutation(row, kind, values = {}) {
  const body = { version: row.version };
  if (['cancel', 'reject'].includes(kind)) {
    const reason = values.reason?.trim(); if (!reason || reason.length > 500) throw new Error('Nhập lý do từ 1 đến 500 ký tự.');
    return { ...body, reason };
  }
  if (kind === 'verify') {
    if (!/^\d{6}$/.test(values.code || '')) throw new Error('Nhập đủ 6 chữ số để kiểm tra quyền nhận lượt giữ.');
    return { ...body, pickupCode: values.code };
  }
  if (kind === 'complete') {
    if (!row.pickupCodeVerifiedAt || Number(row.pickupCodeVerifiedById) !== Number(row.sellerId) || values.confirmed !== true || !Number.isFinite(row.amountAtStore ?? row.price) || (row.amountAtStore ?? row.price) < 0) throw new Error('Cần kiểm tra mã trước, rồi xác nhận đã giao món và nhận đủ phần tiền tại quầy.');
    return { ...body, confirmedPaymentReceived: true, confirmedItemHandedOver: true, amountReceivedAtStore: row.amountAtStore ?? row.price };
  }
  if (kind !== 'accept') throw new Error('Thao tác không hợp lệ.');
  return body;
}
export const pickupDate = value => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : 'Chưa có thông tin';
export function pickupDirections(row) {
  const lat = row.storeLatitude, lng = row.storeLongitude;
  return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}` : null;
}
export const pickupErrorCode = error => error.response?.data?.errors?.[0];
export function pickupError(error) {
  const messages = { PICKUP_CODE_NOT_VERIFIED: 'Cần kiểm tra mã nhận trước khi xác nhận thu tiền và giao món.', PICKUP_CODE_ALREADY_VERIFIED: 'Shop đã kiểm tra mã nhận. Hãy tiếp tục kiểm tra món và thanh toán phần còn lại.', PICKUP_PAYMENT_AMOUNT_MISMATCH: 'Số tiền nhận tại quầy phải khớp phần còn lại đã chốt trong lượt giữ.', COD_FEE_INSUFFICIENT: 'Shop chưa đủ ví phí; lượt giữ chưa được tạo. Hãy liên hệ shop để nạp phí.', STALE_VERSION: 'Lượt giữ đã thay đổi. Hãy tải lại trước khi tiếp tục.', PICKUP_CONFLICT: 'Có thao tác đồng thời. Hãy tải lại trạng thái.', PRODUCT_CHANGED: 'Sản phẩm đã đổi. Hãy tải lại để xem giá và thông tin mới.', PRODUCT_UNAVAILABLE: 'Món đồ đang được giữ hoặc đã bán.', ACTIVE_RESERVATION_EXISTS: 'Bạn đã có yêu cầu cho món này. Hãy xem lượt giữ của mình.', RESERVATION_LIMIT_REACHED: 'Bạn đã có đủ 3 lượt giữ đang hiệu lực.', RESERVATION_EXPIRED: 'Lượt giữ đã hết hạn. Hãy tải lại trạng thái.', INVALID_PICKUP_CODE: 'Mã nhận chưa đúng. Hãy kiểm tra lại với khách.', PICKUP_CODE_LOCKED: 'Đã nhập sai nhiều lần. Vui lòng chờ trước khi thử lại.', PICKUP_CODE_UNAVAILABLE: 'Chưa thể đọc hoặc kiểm tra mã nhận. Hãy thử lại sau hoặc liên hệ shop.', STORE_LOCATION_CHANGED: 'Shop đã thay đổi địa điểm. Hãy hủy và tạo lượt giữ mới.', STORE_NOT_ELIGIBLE: 'Shop, sản phẩm hoặc tài khoản không còn đủ điều kiện.', ROLE_NOT_ALLOWED: 'Tài khoản không có quyền thực hiện thao tác này.' };
  return messages[pickupErrorCode(error)] || error.response?.data?.message || (error.response ? 'Không thực hiện được yêu cầu.' : 'Chưa kết nối được máy chủ. Hãy kiểm tra trạng thái trước khi gửi lại.');
}
