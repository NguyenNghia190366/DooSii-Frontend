import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { shopRelocationApi } from '../api/shopRelocationApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { relocationReviewPayload, relocationStatus } from '../lib/shopRelocationRequest';
import { useApiResource } from '../lib/useApiResource';
import { isPositiveIntId } from '../lib/safeUrl';
import { AdminPageHeader, AdminPanel, AdminButton, AdminDataList, AdminStatusBadge, AdminNotice, AdminResourceState } from '../components/admin/AdminUI';
import RelocationReviewMap from '../components/RelocationReviewMap';

const date = value => value ? new Date(value).toLocaleString('vi-VN') : '—';
export default function AdminShopRelocationDetail() {
  const user = useStore(state => state.currentUser);
  const { id } = useParams();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  if (!isPositiveIntId(id)) return <div className="admin-page"><AdminPageHeader title="Chi tiết yêu cầu đổi vị trí" eyebrow="Hồ sơ và xét duyệt" back={{ to: '/admin/shop-relocations', label: 'Danh sách yêu cầu đổi vị trí' }} /><AdminNotice role="alert" tone="danger">Mã yêu cầu không hợp lệ.</AdminNotice></div>;
  return <Detail key={`${user.id}:${tokenStorage.epoch()}:${id}`} id={id} />;
}
function Detail({ id }) {
  const [notice, setNotice] = useState('');
  const load = useCallback(signal => shopRelocationApi.adminDetail(id, signal), [id]);
  const resource = useApiResource(load);
  const item = resource.data, request = item?.request;
  return <div className="admin-page">
    <AdminPageHeader title={item ? `Đổi vị trí: ${item.storeName}` : 'Chi tiết yêu cầu đổi vị trí'} eyebrow="Hồ sơ và xét duyệt" back={{ to: '/admin/shop-relocations', label: 'Danh sách yêu cầu đổi vị trí' }} />
    {notice && <AdminNotice tone="success" role="status">{notice}</AdminNotice>}
    <AdminResourceState resource={resource} missing="Không tìm thấy yêu cầu đổi vị trí." />
    {item && <>
      <AdminPanel title={`Yêu cầu #${request.id}`} className="space-y-5" actions={<AdminStatusBadge tone={{ PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger' }[request.status]}>{relocationStatus(request.status)}</AdminStatusBadge>}>
        <AdminDataList items={[[ 'Chủ shop', item.ownerName || 'Chưa có tên' ], ['Shop', `#${request.storeId}`], ['Ngày gửi', date(request.createdAt)], ['Lý do chuyển vị trí', request.reason]]} />
        <div className="admin-location-comparison">
          <div className="space-y-2"><h2 className="font-bold">Vị trí lúc gửi yêu cầu</h2><p className="break-words">{request.currentAddress || 'Chưa có địa chỉ'}</p><p>{request.currentLatitude ?? '—'}, {request.currentLongitude ?? '—'}</p></div>
          <div className="space-y-2"><h2 className="font-bold">Vị trí đề xuất</h2><p className="break-words">{request.proposedAddress}</p><p>{request.proposedLatitude}, {request.proposedLongitude}</p></div>
        </div>
        <RelocationReviewMap request={request} />
      </AdminPanel>
      <AdminPanel title="Thông tin xét duyệt" className="space-y-5">
        {request.reviewedAt ? <>
          <p>Người duyệt: {request.reviewedByName || 'Admin'} (#{request.reviewedByUserId})</p><p>Thời điểm: {date(request.reviewedAt)}</p>
          <p className="whitespace-pre-wrap break-words">Lý do xét duyệt: {request.reviewReason}</p>
          {request.status === 'APPROVED' && <p className="text-green-800">Đã áp dụng vị trí mới và lưu thông báo cho chủ shop.</p>}
        </> : request.status === 'CANCELLED' ? <p>Chủ shop đã hủy yêu cầu lúc {date(request.cancelledAt)}.</p> : request.status !== 'PENDING' ? <p>Yêu cầu đã xử lý nhưng chưa có thông tin người duyệt trong dữ liệu cũ.</p> : <>
          {item.approvalBlockReason && <div className="space-y-2 rounded-xl bg-amber-50 p-4 text-amber-900"><p>{item.approvalBlockReason}</p><p>Vị trí hiện tại: {item.liveAddress || 'Chưa có địa chỉ'} · {item.liveLatitude ?? '—'}, {item.liveLongitude ?? '—'}</p></div>}
          <ReviewForm key={`${request.id}:${request.status}`} item={item} onReload={resource.reload} onDone={result => {
            setNotice(result.request.status === 'APPROVED' ? 'Đã duyệt và áp dụng vị trí mới. Thông báo đã lưu cho chủ shop.' : 'Đã từ chối và lưu lý do, thông báo cho chủ shop.'); resource.reload();
          }} />
        </>}
        <AdminButton onClick={resource.reload}>Tải lại kết quả</AdminButton>
      </AdminPanel>
    </>}
  </div>;
}
function ReviewForm({ item, onDone, onReload }) {
  const [decision, setDecision] = useState(''), [reason, setReason] = useState(''), [confirmation, setConfirmation] = useState(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [uncertain, setUncertain] = useState(false), [stale, setStale] = useState(false);
  const lock = useRef(false), mounted = useRef(true), attempt = useRef(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function submit(event) {
    event.preventDefault(); if (lock.current || stale) return; setError('');
    if (!confirmation) {
      try { setConfirmation(relocationReviewPayload(decision, reason, crypto.randomUUID())); } catch (failure) { setError(failure.message); }
      return;
    }
    if (!attempt.current) attempt.current = { body: confirmation, epoch: tokenStorage.epoch() };
    const epoch = attempt.current.epoch;
    if (useStore.getState().currentUser?.role !== 'Admin' || epoch !== tokenStorage.epoch()) { setError('Phiên đăng nhập đã thay đổi. Hãy tải lại.'); return; }
    lock.current = true; setBusy(true);
    try {
      const result = await shopRelocationApi.review(item.request.id, attempt.current.body, { sessionEpoch: epoch });
      if (mounted.current && epoch === tokenStorage.epoch()) onDone(result);
    } catch (failure) {
      if (!mounted.current || epoch !== tokenStorage.epoch()) return;
      setError(failure.response?.data?.message || getApiError(failure));
      const status = failure.response?.status;
      if (status === 409 || status === 404 || status === 403) setStale(true);
      else if (!status || status >= 500 || status === 408) setUncertain(true);
      else { setConfirmation(null); attempt.current = null; setUncertain(false); }
    } finally { lock.current = false; if (mounted.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  return <form onSubmit={submit} className="admin-form">
    <p className="text-slate-600">Duyệt sẽ áp dụng ngay đúng địa chỉ và tọa độ đề xuất. Nếu vị trí chưa phù hợp, hãy từ chối kèm lý do để shop gửi lại.</p>
    <fieldset disabled={busy || !!confirmation || stale} className="space-y-4">
      <label className="block font-semibold">Quyết định<select required value={decision} onChange={event => setDecision(event.target.value)} className="mt-1 w-full rounded-xl border p-3"><option value="">Chọn quyết định</option><option value="APPROVE" disabled={!item.canApprove}>Duyệt và áp dụng vị trí mới</option><option value="REJECT">Từ chối yêu cầu</option></select></label>
      <label className="block font-semibold">Lý do xét duyệt<textarea required rows={3} maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} className="mt-1 w-full rounded-xl border p-3" /></label>
    </fieldset>
    {confirmation && <AdminNotice tone="warning"><p className="font-bold">Xác nhận {confirmation.decision === 'APPROVE' ? 'duyệt' : 'từ chối'} yêu cầu #{item.request.id} của {item.storeName}?</p>
      <p>{confirmation.decision === 'APPROVE' ? `Vị trí mới: ${item.request.proposedAddress} (${item.request.proposedLatitude}, ${item.request.proposedLongitude}). Áp dụng ngay sau khi duyệt.` : 'Vị trí hiện tại được giữ nguyên.'}</p>
      <p className="whitespace-pre-wrap break-words">Lý do: {confirmation.reason}</p>
    </AdminNotice>}
    {error && <AdminNotice role="alert" tone="danger">{error}</AdminNotice>}
    {uncertain && <AdminNotice tone="warning" role="status">Chưa xác định được kết quả. Gửi lại cùng quyết định hoặc tải lại kết quả để kiểm tra.</AdminNotice>}
    {stale ? <AdminButton onClick={onReload}>Tải lại kết quả trước khi thao tác tiếp</AdminButton> : <div className="admin-actions">
      <AdminButton type="submit" variant={confirmation?.decision === 'REJECT' ? 'danger' : 'primary'} disabled={busy} busy={busy}>{busy ? 'Đang lưu...' : uncertain ? 'Gửi lại cùng quyết định' : confirmation ? 'Xác nhận quyết định' : 'Xem lại quyết định'}</AdminButton>
      {confirmation && !uncertain && <AdminButton disabled={busy} onClick={() => { setConfirmation(null); attempt.current = null; }}>Quay lại chỉnh sửa</AdminButton>}
    </div>}
  </form>;
}
