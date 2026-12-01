import { useCallback, useEffect, useRef, useState } from 'react';
import { pickupDepositApi } from '../api/pickupDepositApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { useApiResource } from '../lib/useApiResource';
import { depositLabels, pickupResolutionPayload } from '../lib/pickupDeposit';
import { money } from '../lib/orderAdapter';
import { pickupDate } from '../lib/pickup';
import { DepositTimeline } from './PickupDepositPayment';
import { AdminToolbar, AdminPanel, AdminButton, AdminLink, AdminStatusBadge, AdminNotice, AdminResourceState, AdminPagination } from './admin/AdminUI';

export default function AdminPickupDepositReviews() {
  const [page, setPage] = useState(1), [status, setStatus] = useState('pending'), load = useCallback(signal => pickupDepositApi.reviews(page, signal, status), [page, status]), resource = useApiResource(load);
  return <div id="pickup-deposits" className="admin-subsection"><h2>Đối soát và khiếu nại cọc nhận tại shop</h2>
    <AdminNotice tone="warning">Không cộng thêm hoa hồng. Khoản cọc sai/tiền muộn được hoàn bằng lệnh chi riêng; không tự phục hồi món đã hết hạn. Chỉ xác nhận đã hoàn khi cổng chi trả kết quả thành công.</AdminNotice>
    <div className="admin-actions"><AdminLink to="/admin/bank-transfers">Duyệt và theo dõi lệnh hoàn cọc</AdminLink></div>
    <AdminToolbar actions={<AdminButton onClick={resource.reload} disabled={resource.loading}>Tải lại cọc cần xử lý</AdminButton>}><label>Hồ sơ cọc<select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="pending">Đang xử lý</option><option value="resolved">Khiếu nại đã xử lý / hoàn đã xác nhận</option></select></label></AdminToolbar>
    <AdminResourceState resource={resource} empty={resource.data?.items.length === 0} emptyTitle="Chưa có cọc cần xử lý." />
    {resource.data && <>{resource.data.items.map(item => <DepositReview key={`${item.reservationId}:${item.version}`} item={item} onChanged={resource.reload} />)}<AdminPagination page={page} totalPages={Math.max(1, Math.ceil(resource.data.totalCount / 20))} onPageChange={setPage} /></>}
  </div>;
}
function DepositReview({ item, onChanged }) {
  const [decision, setDecision] = useState(''), [note, setNote] = useState(''), [confirmed, setConfirmed] = useState(false), [review, setReview] = useState(null), [details, setDetails] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function act(event) {
    event.preventDefault(); if (lock.current) return; setError('');
    if (!review) { try { setReview(pickupResolutionPayload(item, { decision, note, confirmed })); } catch (failure) { setError(failure.message); } return; }
    const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true);
    try { await pickupDepositApi.resolve(item.reservationId, review, { sessionEpoch: epoch }); if (active.current && epoch === tokenStorage.epoch()) onChanged(); }
    catch (failure) { if (active.current && epoch === tokenStorage.epoch()) setError(getApiError(failure)); }
    finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  async function inspect() {
    if (lock.current) return; const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true); setError('');
    try { const data = await pickupDepositApi.get(item.reservationId); if (active.current && epoch === tokenStorage.epoch()) setDetails(data); }
    catch (failure) { if (active.current && epoch === tokenStorage.epoch()) setError(getApiError(failure)); }
    finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  return <AdminPanel as="article" className="space-y-5"><div className="admin-record-header"><div><h3 className="font-bold text-xl">Lượt giữ #{item.reservationId}</h3><AdminStatusBadge tone={item.status === 'DISPUTED' || item.reviewRequired ? 'warning' : 'neutral'}>{depositLabels[item.status] || item.status}</AdminStatusBadge></div><p className="admin-amount">{money(item.amount)}</p></div>
    {item.reviewRequired && <AdminNotice tone="warning">Có khoản thu cần đối soát</AdminNotice>}
    <div className="admin-actions"><AdminButton disabled={busy} onClick={inspect}>Xem các khoản thu và lệnh hoàn</AdminButton><AdminLink to={`/admin/bank-transfers?pickupReservationId=${item.reservationId}`}>Xem lệnh hoàn của lượt giữ này</AdminLink></div>
    {details?.receipts?.map(p => <AdminNotice key={p.id}>Khoản thu #{p.id} · {p.reference} · {money(p.amount)} · {p.processingStatus} · {p.transfer?.status || 'Chưa có lệnh hoàn'}</AdminNotice>)}
    {item.resolutionDecision && <AdminNotice>Quyết định: {item.resolutionDecision === 'REFUND' ? 'Hoàn cọc' : 'Tiếp tục chi trả shop'} · {pickupDate(item.resolvedAt)} · {item.resolutionNote}</AdminNotice>}{item.disputeReason && <AdminNotice tone="warning">Khiếu nại: {item.disputeReason}</AdminNotice>}{/^https:\/\//.test(item.disputeEvidence || '') && <a className="underline" href={item.disputeEvidence} target="_blank" rel="noopener noreferrer">Xem bằng chứng</a>}
    {item.status === 'DISPUTED' && <form onSubmit={act} className="admin-form admin-decision"><fieldset disabled={busy || !!review}><label>Quyết định<select required value={decision} onChange={e => setDecision(e.target.value)}><option value="">Chọn sau khi đối chiếu</option><option value="REFUND">Hoàn toàn bộ khoản cọc đã thu</option><option value="RELEASE">Tiếp tục chi trả shop sau hạn khiếu nại</option></select></label><label>Giải trình<textarea required rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>{decision === 'REFUND' && <label className="admin-checkbox"><input required type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />Đã đối chiếu trả hàng và việc shop xử lý phần tiền khách trả tại quầy; DooSii chỉ hoàn cọc online.</label>}</fieldset>{review && <AdminNotice tone="warning">Xác nhận quyết định {decision}: {note}. Quyết định hoàn chưa thực hiện chuyển tiền; người mua cần gửi tài khoản và Admin duyệt lệnh chi.</AdminNotice>}<div className="admin-actions"><AdminButton type="submit" variant="primary" disabled={busy} busy={busy}>{review ? 'Xác nhận quyết định' : 'Xem lại quyết định'}</AdminButton>{review && <AdminButton disabled={busy} onClick={() => setReview(null)}>Sửa</AdminButton>}</div></form>}
    <DepositTimeline events={details?.events} />
    {error && <AdminNotice role="alert" tone="danger">{error}</AdminNotice>}
  </AdminPanel>;
}
