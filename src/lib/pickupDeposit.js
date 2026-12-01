import { destinationPayload } from './bankTransfer.js';
export const depositLabels = { NOT_STARTED: 'Chờ shop duyệt trước khi cọc', WAITING: 'Chưa xác nhận nhận cọc', HOLDING: 'Đã nhận cọc · đang giữ', DISPUTED: 'Đang khiếu nại · tạm giữ cọc', REFUND_DUE: 'Đủ điều kiện hoàn cọc · chưa chuyển tiền', REFUNDED: 'Cổng chi đã xác nhận hoàn cọc', RELEASED: 'Đã ghi nhận tiền shop được rút sau hoa hồng' };
export function pickupDisputePayload(values) {
  const reason = values.reason?.trim(), evidenceUrl = values.evidenceUrl?.trim();
  let url; try { url = new URL(evidenceUrl); } catch { /* handled below */ }
  if (!reason || reason.length > 1000 || !url || url.protocol !== 'https:' || url.username || url.password || evidenceUrl.length > 2000) throw new Error('Cần lý do và liên kết bằng chứng HTTPS hợp lệ.');
  return { reason, evidenceUrl: url.href };
}
export function pickupResolutionPayload(item, values) {
  if (!['REFUND', 'RELEASE'].includes(values.decision) || !values.note?.trim() || values.note.trim().length > 500 || (values.decision === 'REFUND' && !values.confirmed)) throw new Error('Chọn quyết định, nhập giải trình; nếu hoàn cọc cần xác nhận đã xử lý trả hàng và phần tiền tại quầy.');
  return { version: item.version, decision: values.decision, note: values.note.trim(), confirmedReturnAndCashHandled: values.confirmed === true };
}

export const depositEventLabels = {
  CREATED: 'Shop duyệt, chờ cọc', PAYMENT_APPLIED: 'Đã xác nhận cọc', PAYMENT_REVIEW_REQUIRED: 'Khoản chuyển cần đối soát',
  HANDOVER_COMPLETED: 'Đã giao nhận, bắt đầu hạn khiếu nại', REFUND_DUE: 'Đủ điều kiện hoàn cọc', DISPUTED: 'Đã đóng băng do khiếu nại',
  DISPUTE_RESOLVED: 'Admin giải quyết khiếu nại', REFUND_REQUESTED: 'Đã gửi tài khoản nhận hoàn', REFUND_APPROVED: 'Admin duyệt chi, chưa chuyển tiền',
  REFUND_CORRECTION_REQUESTED: 'Cần sửa tài khoản nhận hoàn', REFUND_DESTINATION_UPDATED: 'Đã sửa tài khoản, chờ duyệt lại',
  REFUND_PROCESSING: 'Ngân hàng đang xử lý', REFUND_REVIEW_REQUIRED: 'Lệnh hoàn cần đối soát', REFUND_FAILED: 'Cổng báo thất bại, tiền chưa được ghi nhận hoàn',
  REFUND_SUCCEEDED: 'Cổng chi xác nhận hoàn thành', RELEASED: 'Đã tất toán phần cọc cho shop',
};
export function pickupRefundUpdatePayload(values, version) {
  if (typeof version !== 'string' || !version) throw new Error('Thiếu phiên bản yêu cầu hoàn. Hãy tải lại.');
  return { ...destinationPayload(values), version };
}
export function depositNeedsPolling(data) {
  return !!data && (data.reviewRequired === true || ['HOLDING', 'DISPUTED', 'REFUND_DUE'].includes(data.status) ||
    data.status === 'WAITING' && data.reservationStatus === 'ACCEPTED' || data.receipts?.some(p => p.transfer && p.transfer.status !== 'SUCCEEDED'));
}