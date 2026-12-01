export const verificationLabels = { NOT_SUBMITTED: 'Chưa gửi hồ sơ', PENDING: 'Đang chờ duyệt', APPROVED: 'Đã xác minh, được đăng PASS', REJECTED: 'Hồ sơ bị từ chối' };
export const verificationSidebarLabels = { ...verificationLabels, LOADING: 'Đang kiểm tra…', ERROR: 'Chưa lấy được trạng thái' };
export function verificationProfile(data) {
  if (!data || !Object.hasOwn(verificationLabels, data.status)) throw new Error('Trạng thái xác thực trả về không hợp lệ. Vui lòng thử lại.');
  return data;
}
export function verificationState(resource) {
  if (resource.loading) return 'LOADING';
  if (resource.error || !resource.data || !Object.hasOwn(verificationLabels, resource.data.status)) return 'ERROR';
  return resource.data.status;
}
export function verificationImageError(file) {
  if (!file) return 'Cậu hãy chọn ảnh CCCD.';
  if (!['image/jpeg', 'image/png'].includes(file.type)) return 'Chỉ nhận ảnh JPG hoặc PNG.';
  if (file.size <= 0 || file.size > 5 * 1024 * 1024) return 'Ảnh phải có dữ liệu và không quá 5 MB.';
  return '';
}
export function verificationForm(values, front, back, requestId, version) {
  if (!values.fullName?.trim() || values.fullName.trim().length > 150 || !/^\d{12}$/.test(values.identityNumber || '')) throw new Error('Nhập họ tên và số CCCD 12 chữ số.');
  for (const file of [front, back]) if (verificationImageError(file)) throw new Error('Chọn đủ hai mặt CCCD JPG/PNG, mỗi ảnh tối đa 5 MB.');
  if (values.declaration !== true) throw new Error('Cậu cần cam đoan thông tin cung cấp là chính xác trước khi gửi.');
  const body = new FormData(); body.append('fullName', values.fullName.trim()); body.append('identityNumber', values.identityNumber); body.append('requestId', requestId);
  if (version) body.append('version', version);
  body.append('front', front); body.append('back', back); return body;
}
