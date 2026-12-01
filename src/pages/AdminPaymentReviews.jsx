import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { getApiError } from '../api/axiosClient';
import { paymentReviewApi } from '../api/paymentReviewApi';
import { tokenStorage } from '../api/tokenStorage';
import { useApiResource } from '../lib/useApiResource';
import { money, dateLabel } from '../lib/orderAdapter';
import { AdminPageHeader, AdminToolbar, AdminPanel, AdminButton, AdminStatusBadge, AdminDataList, AdminNotice, AdminResourceState, AdminPagination } from '../components/admin/AdminUI';
import AdminPickupDepositReviews from '../components/AdminPickupDepositReviews';

export default function AdminPaymentReviews() {
  const user = useStore(state => state.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  return <Queue key={`${user.id}:${tokenStorage.epoch()}`} />;
}
function Queue() {
  const [params, setParams] = useSearchParams();
  const value = Number(params.get('page') || 1);
  const page = Number.isInteger(value) && value > 0 && value <= 1000000 ? value : 1;
  const status = params.get('status') === 'resolved' ? 'resolved' : 'pending';
  const load = useCallback(signal => paymentReviewApi.list({ page, status }, signal), [page, status]);
  const resource = useApiResource(load);
  return <div className="admin-page">
    <AdminPageHeader title="Đối soát thanh toán online" eyebrow="Tài chính và đối soát" description="Đối chiếu giao dịch PayOS và các khoản hoàn đã được thực hiện." />
    <AdminNotice tone="warning">Các giao dịch đã nhận webhook hợp lệ nhưng chưa được áp dụng cho đơn: có thể do tiền về muộn, sai số tiền hoặc thanh toán thêm. Kiểm tra với PayOS/ngân hàng trước khi xử lý. Phần cọc nhận tại shop được xử lý riêng bên dưới; quyết định hoàn và kết quả chuyển tiền ngân hàng là hai bước riêng.</AdminNotice>
    <AdminToolbar actions={<AdminButton disabled={resource.loading} onClick={resource.reload}>Tải lại</AdminButton>}><label>Trạng thái<select value={status} onChange={event => setParams({ page: 1, status: event.target.value })}><option value="pending">Cần đối soát</option><option value="resolved">Đã ghi nhận hoàn tiền</option></select></label></AdminToolbar>
    <AdminResourceState resource={resource} empty={resource.data?.items.length === 0} emptyTitle="Chưa có giao dịch theo bộ lọc này." />
    {resource.data && <><p className="admin-muted">{resource.data.totalCount} giao dịch {status === 'pending' ? 'cần đối soát' : 'đã ghi nhận hoàn tiền'}</p>{resource.data.items.map(item => <PaymentReviewCard key={item.id} item={item} onChanged={resource.reload} />)}<AdminPagination page={page} totalPages={Math.max(1, Math.ceil(resource.data.totalCount / 20))} onPageChange={next => setParams({ page: next, status })} loading={resource.loading} /></>}
    <AdminPickupDepositReviews />
  </div>;
}
export function PaymentReviewCard({ item, onChanged }) {
  return <AdminPanel as="article" className="space-y-5"><div className="admin-record-header"><div><h2><Link to={`/orders/${item.orderId}`}>Đơn #{item.orderId}</Link></h2><AdminStatusBadge tone={item.resolution ? 'success' : 'warning'}>{item.resolution ? 'Đã ghi nhận hoàn tiền' : 'Cần đối soát'}</AdminStatusBadge></div><p className="admin-amount">{money(item.amount)}</p></div>
    <AdminDataList items={[[ 'Mã giao dịch', item.transactionCode ], ['Tiền nhận', money(item.amount)], ['Giá trị đơn', money(item.expectedAmount)], ['Trạng thái đơn', item.orderStatus], ['Ghi nhận', dateLabel(item.createdAt)]]} />
    {item.resolution ? <AdminNotice tone="success"><p>Admin #{item.resolution.actorId} ghi nhận lúc {dateLabel(item.resolution.createdAt)}</p><p>Mã hoàn tiền: {item.resolution.bankReference}</p><p>{item.resolution.note}</p></AdminNotice> : <ResolutionForm id={item.id} onChanged={onChanged} />}
  </AdminPanel>;
}
function ResolutionForm({ id, onChanged }) {
  const [reference, setReference] = useState(''), [note, setNote] = useState(''), [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function submit(event) {
    event.preventDefault(); if (lock.current) return;
    if (!reference.trim() || !note.trim()) { setError('Cần mã chuyển tiền và giải trình.'); return; }
    if (!confirming) { setConfirming(true); return; }
    const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true); setError('');
    try { await paymentReviewApi.resolve(id, { bankReference: reference.trim(), note: note.trim() }, { sessionEpoch: epoch }); if (active.current && epoch === tokenStorage.epoch()) onChanged(); }
    catch (failure) { if (active.current && epoch === tokenStorage.epoch()) setError(getApiError(failure)); }
    finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  return <form onSubmit={submit} className="admin-form admin-decision"><p className="admin-muted">Chỉ đóng hồ sơ sau khi đã kiểm tra tiền hoàn thực tế. Thao tác này lưu xác nhận của Admin và không chuyển tiền.</p><fieldset disabled={busy}><label>Mã giao dịch chuyển tiền hoàn<input required maxLength={100} value={reference} onChange={event => { setReference(event.target.value); setConfirming(false); }} /></label><label>Giải trình<textarea required rows={3} maxLength={1000} value={note} onChange={event => { setNote(event.target.value); setConfirming(false); }} /></label></fieldset>{error && <AdminNotice role="alert" tone="danger">{error}</AdminNotice>}{confirming && <AdminNotice tone="warning">Xác nhận đã kiểm tra khoản hoàn thực tế, đúng người nhận và đủ số tiền giao dịch? Hồ sơ sẽ được đóng, kết quả không sửa lại tại đây.</AdminNotice>}<div className="admin-actions"><AdminButton type="submit" variant="primary" disabled={busy} busy={busy}>{busy ? 'Đang lưu…' : confirming ? 'Xác nhận đã hoàn tiền' : 'Xem lại xác nhận hoàn tiền'}</AdminButton>{confirming && <AdminButton disabled={busy} onClick={() => setConfirming(false)}>Quay lại</AdminButton>}</div></form>;
}
