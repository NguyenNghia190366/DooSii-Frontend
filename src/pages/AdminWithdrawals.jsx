import WithdrawalPayoutStatus from '../components/WithdrawalPayoutStatus';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { tokenStorage } from '../api/tokenStorage.js';
import { walletApi } from '../api/walletApi.js';
import { getApiError } from '../api/axiosClient.js';
import { useApiResource } from '../lib/useApiResource.js';
import { withdrawalStatuses, processWithdrawalPayload } from '../lib/withdrawal.js';
import { money, dateLabel } from '../lib/orderAdapter.js';
import { AdminPageHeader, AdminToolbar, AdminPanel, AdminButton, AdminStatusBadge, AdminNotice, AdminDataList, AdminResourceState, AdminPagination } from '../components/admin/AdminUI';
export default function AdminWithdrawals() {
  const user = useStore(state => state.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  return <Queue key={`${user.id}:${tokenStorage.epoch()}`} />;
}
function Queue() {
  const [params, setParams] = useSearchParams();
  const status = Object.hasOwn(withdrawalStatuses, params.get('status')) ? params.get('status') : 'PENDING';
  const n = Number(params.get('page') || 1), page = Number.isInteger(n) && n > 0 && n <= 1000000 ? n : 1;
  const load = useCallback(signal => walletApi.adminList({ status, page, pageSize: 10 }, signal), [status, page]);
  const resource = useApiResource(load);
  const change = values => setParams({ status, page: 1, ...values });
  return <div className="admin-page"><AdminPageHeader title="Yêu cầu rút tiền" eyebrow="Tài chính và đối soát" description="Đối chiếu số tiền, ngân hàng nhận và quyết định xử lý của người bán." />
    <AdminNotice tone="warning">Duyệt giữ khoản tiền khỏi số dư ví và xếp hàng chi nếu có BIN ngân hàng. Theo dõi kết quả tại Hoàn tiền / chi trả; duyệt chưa đồng nghĩa chuyển tiền thành công. Kênh chi mặc định tắt.</AdminNotice>
    <AdminToolbar actions={<AdminButton disabled={resource.loading} onClick={resource.reload}>Tải lại</AdminButton>}><label>Trạng thái<select value={status} onChange={event => change({ status: event.target.value })}>{Object.entries(withdrawalStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></AdminToolbar>
    <AdminResourceState resource={resource} empty={resource.data?.items.length === 0} emptyTitle="Không có yêu cầu trên trang này." />
    {resource.data && <><p className="admin-muted">{resource.data.totalCount} yêu cầu theo bộ lọc</p>{resource.data.items.map(item => <WithdrawalCard key={`${item.id}:${item.status}`} item={item} onChanged={resource.reload} />)}<AdminPagination page={page} totalPages={Math.max(1, resource.data.totalPages)} onPageChange={next => change({ page: next })} loading={resource.loading} /></>}
  </div>;
}
export function WithdrawalCard({ item, onChanged }) {
  const [bankConfirmed, setBankConfirmed] = useState(false);
  const [decision, setDecision] = useState(''), [note, setNote] = useState(''), [review, setReview] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const active = useRef(true), lock = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function submit(event) {
    event.preventDefault(); if (lock.current) return; setError(''); let body;
    try { body = processWithdrawalPayload(decision, note); if (item.requiresBankReview && decision === 'APPROVE') { if (!bankConfirmed) throw new Error('Cần xác nhận đã kiểm tra riêng thông tin ngân hàng.'); body.bankDetailsConfirmed = true; } } catch (caught) { setError(caught.message); return; }
    if (!review) { setReview(true); return; }
    const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true);
    try { await walletApi.process(item.id, body, { sessionEpoch: epoch }); if (active.current && epoch === tokenStorage.epoch()) onChanged(); }
    catch (caught) { if (active.current && epoch === tokenStorage.epoch()) { setError(getApiError(caught) + ' Tải lại danh sách để kiểm tra trạng thái trước khi thao tác tiếp.'); setReview(false); } }
    finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  return <AdminPanel as="article" className="space-y-5"><div className="admin-record-header"><div><h2>Yêu cầu #{item.id} · Người bán #{item.userId}</h2><AdminStatusBadge tone={{ PENDING: 'warning', APPROVED: 'info', REJECTED: 'danger' }[item.status]}>{withdrawalStatuses[item.status] || item.status}</AdminStatusBadge></div><p className="admin-amount">{money(item.amount)}</p></div>
    <AdminDataList items={[[ 'Ngân hàng', item.bankName ], ['Số tài khoản', item.accountNumber], ['Chủ tài khoản', item.accountHolder], ['Ngày yêu cầu', dateLabel(item.createdAt)], ['Đã xử lý', dateLabel(item.processedAt)]]} />
    <WithdrawalPayoutStatus item={item} />{item.adminNote && <AdminNotice>Giải trình: {item.adminNote}</AdminNotice>}
    {item.requiresBankReview && <AdminNotice>Người PASS · {item.bankDetailsReviewed ? 'Đã kiểm tra ngân hàng riêng' : 'Cần kiểm tra ngân hàng riêng với CCCD'} · BIN: {item.bankBin}</AdminNotice>}{item.status === 'PENDING' && <form onSubmit={submit} className="admin-form admin-decision"><fieldset disabled={busy}>{item.requiresBankReview && <label className="admin-checkbox"><input type="checkbox" checked={bankConfirmed} onChange={e => { setBankConfirmed(e.target.checked); setReview(false); }} />Đã kiểm tra riêng BIN, số tài khoản và tên chủ tài khoản nhận tiền qua nguồn ngân hàng / bằng chứng phù hợp. CCCD không thay thế kiểm tra ngân hàng.</label>}<label>Quyết định<select required value={decision} onChange={event => { setDecision(event.target.value); setReview(false); }}><option value="">Chọn quyết định</option><option value="APPROVE">Duyệt trong hệ thống</option><option value="REJECT">Từ chối yêu cầu</option></select></label><label>Giải trình<textarea required maxLength={500} rows={3} value={note} onChange={event => { setNote(event.target.value); setReview(false); }} /></label></fieldset>
      {review && <AdminNotice tone="warning">Xác nhận {decision === 'APPROVE' ? 'duyệt' : 'từ chối'} yêu cầu #{item.id}, số tiền {money(item.amount)}? {decision === 'APPROVE' ? 'Chưa chuyển tiền qua ngân hàng.' : 'Khoản giữ cho yêu cầu này sẽ được bỏ.'}</AdminNotice>}{error && <AdminNotice role="alert" tone="danger">{error}</AdminNotice>}<div className="admin-actions"><AdminButton type="submit" variant={decision === 'REJECT' && review ? 'danger' : 'primary'} disabled={busy} busy={busy}>{busy ? 'Đang xử lý…' : review ? 'Xác nhận quyết định' : 'Xem lại quyết định'}</AdminButton>{review && <AdminButton disabled={busy} onClick={() => setReview(false)}>Quay lại</AdminButton>}</div>
    </form>}
  </AdminPanel>;
}
