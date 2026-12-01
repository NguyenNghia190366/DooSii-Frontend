export const transferStatuses = { NEEDS_CORRECTION: 'Cần người mua sửa tài khoản · chưa gửi chi', PENDING_APPROVAL: 'Chờ duyệt tài khoản nhận', READY: 'Chờ cổng chi', SUBMITTING: 'Đang gửi lệnh chi', PROCESSING: 'Cổng đang xử lý', SUCCEEDED: 'Cổng xác nhận chuyển thành công', FAILED: 'Cổng báo thất bại · tiền vẫn được giữ để xử lý', REVIEW_REQUIRED: 'Cần đối soát · chưa gửi lại lệnh' };
export function destinationPayload(values) {
  const bankBin = (values.bankBin || '').trim(), accountNumber = (values.accountNumber || '').trim(), accountHolder = (values.accountHolder || '').trim().toUpperCase();
  if (!/^\d{6}$/.test(bankBin) || !/^\d{1,50}$/.test(accountNumber) || !accountHolder || accountHolder.length > 100) throw new Error('Nhập BIN ngân hàng 6 số, số tài khoản và tên chủ tài khoản hợp lệ.');
  return { bankBin, accountNumber, accountHolder };
}
export function transferLabel(item) { return `${item.providerMode === 'TEST' ? '[MÔ PHỎNG] ' : ''}${transferStatuses[item.status] || item.status}`; }
