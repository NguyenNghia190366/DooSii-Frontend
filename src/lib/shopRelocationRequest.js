export function relocationPayload(form, clientRequestId) {
  const proposedAddress = form.proposedAddress?.trim() || '';
  const reason = form.reason?.trim() || '';
  const latitude = form.proposedLatitude;
  const longitude = form.proposedLongitude;
  if (!proposedAddress || proposedAddress.length > 500) throw new Error('Nhập địa chỉ mới, tối đa 500 ký tự.');
  if (!reason || reason.length > 1000) throw new Error('Nhập lý do đổi vị trí, tối đa 1000 ký tự.');
  if (latitude == null || longitude == null || String(latitude).trim() === '' || String(longitude).trim() === '') throw new Error('Hãy chọn vị trí mới trên bản đồ hoặc nhập đủ tọa độ.');
  const proposedLatitude = Number(latitude), proposedLongitude = Number(longitude);
  if (!Number.isFinite(proposedLatitude) || proposedLatitude < -90 || proposedLatitude > 90 || !Number.isFinite(proposedLongitude) || proposedLongitude < -180 || proposedLongitude > 180) throw new Error('Tọa độ không hợp lệ.');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientRequestId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(clientRequestId)) throw new Error('Mã yêu cầu không hợp lệ.');
  return { proposedAddress, proposedLatitude, proposedLongitude, reason, clientRequestId };
}

export const relocationStatus = status => ({ PENDING: 'Đang chờ duyệt', CANCELLED: 'Đã hủy', APPROVED: 'Đã duyệt', REJECTED: 'Đã từ chối' })[status] || status;

export function relocationReviewPayload(decision, reason, clientRequestId) {
  reason = reason?.trim() || '';
  if (!['APPROVE', 'REJECT'].includes(decision)) throw new Error('Chọn duyệt hoặc từ chối yêu cầu.');
  if (!reason || reason.length > 1000) throw new Error('Nhập lý do xét duyệt, tối đa 1000 ký tự.');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientRequestId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(clientRequestId)) throw new Error('Mã quyết định không hợp lệ.');
  return { decision, reason, clientRequestId };
}

export function relocationPoint(latitude, longitude) {
  if (latitude == null || longitude == null || latitude === '' || longitude === '') return null;
  const lat = Number(latitude), lng = Number(longitude);
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180 ? [lat, lng] : null;
}
