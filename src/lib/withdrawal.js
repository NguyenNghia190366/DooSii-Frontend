export const withdrawalStatuses = { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt trong hệ thống', REJECTED: 'Đã từ chối' };
export function withdrawalPayload(values, clientRequestId) {
  const bankName = (values.bankName || '').trim(), accountNumber = (values.accountNumber || '').trim(), accountHolder = (values.accountHolder || '').trim().toUpperCase();
  const amount = Number(values.amount);
  if (!bankName || bankName.length > 100 || !accountHolder || accountHolder.length > 100) throw new Error('Nhập ngân hàng và tên chủ tài khoản, tối đa 100 ký tự.');
  if (!/^\d{1,50}$/.test(accountNumber)) throw new Error('Số tài khoản cần từ 1 đến 50 chữ số.');
  if (!Number.isInteger(amount) || amount < 50000 || amount > 100000000) throw new Error('Số tiền phải là số nguyên từ 50.000 đến 100.000.000 VND.');
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(clientRequestId || '')) throw new Error('Mã yêu cầu không hợp lệ.');
  const bankBin = values.bankBin?.trim();
  if (bankBin !== undefined && !/^\d{6}$/.test(bankBin)) throw new Error('Mã BIN ngân hàng cần đúng 6 chữ số.');
  return { bankName, accountNumber, accountHolder, amount, clientRequestId, ...(bankBin === undefined ? {} : { bankBin }) };
}
export function processWithdrawalPayload(decision, note) {
  if (!['APPROVE', 'REJECT'].includes(decision)) throw new Error('Hãy chọn duyệt hoặc từ chối.');
  const adminNote = note.trim();
  if (!adminNote || adminNote.length > 500) throw new Error('Nhập giải trình từ 1 đến 500 ký tự.');
  return { isApproved: decision === 'APPROVE', adminNote };
}
