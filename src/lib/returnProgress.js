export const returnEventLabels = { REQUESTED: 'Người mua gửi yêu cầu', approve: 'Người bán đồng ý', reject: 'Người bán từ chối', ship: 'Người mua gửi hàng trả', receive: 'Người bán nhận hàng trả', inspect: 'Người bán kiểm tra hàng trả', keep: 'Người bán chọn chưa mở bán lại', relist: 'Người bán mở bán lại', 'refund-proof': 'Người bán gửi bằng chứng hoàn tiền', 'confirm-refund': 'Người mua xác nhận đã nhận tiền', escalate: 'Chuyển Admin xem xét', 'admin-approve': 'Admin duyệt trả hàng', 'admin-reject': 'Admin từ chối', 'admin-resume': 'Admin cho tiếp tục xử lý', 'admin-confirm-refund': 'Admin xác nhận kết quả hoàn tiền' };
export function returnActions({ request: r, role, canCreate, orderStatus }) {
  if (r?.isOnline) return onlineReturnActions(r, role, orderStatus);
  const actions = [];
  if (!r && role === 'buyer' && canCreate) actions.push(['create', 'Yêu cầu trả hàng']);
  if (r && role === 'seller' && r.status === 'REQUESTED') actions.push(['approve', 'Đồng ý trả hàng'], ['reject', 'Từ chối']);
  if (r && role === 'buyer' && r.status === 'APPROVED') actions.push(['ship', 'Đã gửi hàng trả']);
  if (r && role === 'seller' && r.status === 'RETURN_SHIPPED') actions.push(['receive', 'Xác nhận đã nhận hàng trả']);
  if (r && role === 'seller' && r.returnedAt && !r.inspectionNote && ['RETURN_RECEIVED', 'REFUND_PENDING', 'REFUND_COMPLETED'].includes(r.status)) actions.push(['inspect', 'Ghi nhận tình trạng hàng']);
  if (r && role === 'seller' && r.status === 'RETURN_RECEIVED' && r.inspectionNote) actions.push(['refund-proof', 'Gửi bằng chứng hoàn tiền']);
  if (r && role === 'buyer' && r.status === 'REFUND_PENDING') actions.push(['confirm-refund', 'Xác nhận đã nhận tiền']);
  if (r && role === 'seller' && r.status === 'REFUND_COMPLETED' && r.inspectionNote && r.restockDecision !== 'RELISTED') {
    if (!r.restockDecision) actions.push(['keep', 'Chưa mở bán lại']);
    actions.push(['relist', 'Mở bán lại món hàng']);
  }
  if (r && ['buyer', 'seller'].includes(role) && !['ADMIN_REVIEW', 'REFUND_COMPLETED'].includes(r.status)) actions.push(['escalate', 'Nhờ Admin xử lý']);
  if (r && role === 'admin' && r.status === 'ADMIN_REVIEW') {
    if (!r.returnTrackingCode) actions.push(['admin-approve', 'Duyệt trả hàng'], ['admin-reject', 'Từ chối yêu cầu']);
    else actions.push(['admin-resume', 'Tiếp tục xử lý']);
    if (r.returnedAt && r.refundEvidenceUrl) actions.push(['admin-confirm-refund', 'Xác nhận đã kiểm tra hoàn tiền']);
  }
  return actions;
}
export function returnNextStep(status, role, online = false) {
  if (online && status === 'REFUND_PENDING') return 'Khách gửi tài khoản nhận hoàn tại mục hoàn tiền ngân hàng bên dưới. Admin duyệt lệnh chi; chỉ kết quả ngân hàng thành công mới hoàn tất. Bấm đối chiếu để cập nhật.';
  if (online && status === 'RETURN_RECEIVED') return 'Người bán ghi nhận kiểm tra hàng rồi đề nghị Admin duyệt hoàn. Tiền vẫn được đóng băng.';
  const messages = {
    REQUESTED: { buyer: 'Chờ người bán phản hồi yêu cầu của bạn.', seller: 'Hãy xem bằng chứng và quyết định đồng ý hoặc từ chối.' },
    APPROVED: { buyer: 'Kiểm tra số tiền và phí trả hàng. Nếu đồng ý, gửi hàng và nhập mã vận đơn; nếu bất đồng, nhờ Admin xử lý.', seller: 'Chờ người mua gửi hàng trả và cập nhật vận đơn.' },
    REJECTED: { buyer: 'Xem lý do từ chối; bạn có thể nhờ Admin xem xét nếu không đồng ý.', seller: 'Chờ người mua phản hồi nếu có bất đồng.' },
    RETURN_SHIPPED: { buyer: 'Chờ người bán nhận lại hàng và xác nhận.', seller: 'Theo dõi vận đơn và chỉ xác nhận khi đã nhận hàng trả.' },
    RETURN_RECEIVED: { buyer: 'Chờ người bán kiểm tra hàng, hoàn tiền và gửi bằng chứng.', seller: 'Kiểm tra và ghi nhận tình trạng hàng; sau đó hoàn tiền theo phương án đã duyệt.' },
    REFUND_PENDING: { buyer: 'Kiểm tra tiền thực nhận trước khi xác nhận; nếu bất đồng, hãy nhờ Admin xử lý.', seller: 'Chờ người mua kiểm tra và xác nhận đã nhận tiền.' },
    ADMIN_REVIEW: { buyer: 'Chờ Admin xem xét thông tin hai bên.', seller: 'Chờ Admin xem xét thông tin hai bên.', admin: 'Kiểm tra bằng chứng và lịch sử, sau đó chọn phương án xử lý phù hợp.' },
    REFUND_COMPLETED: { buyer: 'Yêu cầu hoàn tiền đã được xác nhận.', seller: 'Sau khi kiểm tra hàng, chọn mở bán lại hoặc tiếp tục giữ món chưa bán.' },
  };
  return messages[status]?.[role] || 'Theo dõi thông tin và lịch sử xử lý bên dưới.';
}

function onlineReturnActions(r, role, orderStatus) {
  const a = [], participant = ['buyer', 'seller', 'admin'].includes(role);
  if (!participant) return a;
  if (role === 'seller' && r.status === 'REQUESTED') a.push(['approve','Đồng ý trả hàng'],['reject','Đề nghị từ chối · chuyển Admin']);
  if (role === 'buyer' && r.status === 'APPROVED') a.push(['ship','Đã gửi hàng trả']);
  if (role === 'seller' && r.status === 'RETURN_SHIPPED') a.push(['receive','Xác nhận đã nhận hàng trả']);
  if (role === 'seller' && r.status === 'RETURN_RECEIVED') a.push(r.inspectionNote ? ['request-refund','Đề nghị Admin duyệt hoàn'] : ['inspect','Ghi nhận tình trạng hàng']);
  if (['buyer','seller'].includes(role) && ['REQUESTED','APPROVED','RETURN_SHIPPED','RETURN_RECEIVED'].includes(r.status)) a.push(['escalate','Nhờ Admin xử lý']);
  if (role === 'admin' && r.status === 'ADMIN_REVIEW') {
    if (!r.returnTrackingCode) a.push(['admin-approve','Duyệt trả hàng'],['admin-reject','Từ chối trả · giải ngân người bán']);
    else { a.push(['admin-resume','Tiếp tục xử lý trả hàng']); if (r.returnedAt && r.inspectionNote) a.push(['admin-refund','Duyệt hoàn qua ngân hàng']); }
  }
  if (r.returnedAt && r.inspectionNote && r.status !== 'REFUND_COMPLETED' && (r.status === 'REFUND_PENDING' || orderStatus === 'REFUNDED')) a.push(['sync-refund','Đối chiếu kết quả hoàn ngân hàng']);
  if (role === 'seller' && r.status === 'REFUND_COMPLETED' && r.inspectionNote && r.restockDecision !== 'RELISTED') {
    if (!r.restockDecision) a.push(['keep','Chưa mở bán lại']); a.push(['relist','Mở lại trạng thái bán · vẫn ẩn']);
  }
  return a;
}
Object.assign(returnEventLabels, { 'request-refund': 'Người bán đề nghị Admin duyệt hoàn', 'admin-refund': 'Admin duyệt hoàn qua ngân hàng', 'sync-refund': 'Đối chiếu lệnh chi ngân hàng' });
