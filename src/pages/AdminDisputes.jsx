import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { disputeApi } from '../api/disputeApi.js';
import { orderApi } from '../api/orderApi.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { getApiError } from '../api/axiosClient.js';
import { arbitrationPayload, disputeStatuses } from '../lib/dispute.js';
import { dateLabel, money, adaptOrder } from '../lib/orderAdapter.js';
import { useApiResource } from '../lib/useApiResource.js';
import { AdminPageHeader, AdminToolbar, AdminPanel, AdminButton, AdminLink, AdminStatusBadge, AdminDataList, AdminNotice, AdminResourceState, AdminPagination } from '../components/admin/AdminUI';
import { DisputeEvidence } from '../components/OrderDispute';
import ProductMedia from '../components/ProductMedia';

function Gate({ children }) {
  const user = useStore(state => state.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  return <div key={`${user.id}:${tokenStorage.epoch()}`}>{children}</div>;
}
export default function AdminDisputes() { return <Gate><DisputeQueue /></Gate>; }
function DisputeQueue() {
  const [params, setParams] = useSearchParams();
  const status = Object.hasOwn(disputeStatuses, params.get('status')) ? params.get('status') : 'PENDING_REVIEW';
  const rawPage = Number(params.get('page') || 1), page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 1000000 ? rawPage : 1;
  const load = useCallback(signal => disputeApi.list({ status, page, pageSize: 10 }, signal), [status, page]);
  const resource = useApiResource(load);
  function change(values) { setParams({ status, page: 1, ...values }); }
  return <div className="admin-page"><AdminPageHeader title="Khiếu nại đơn hàng" eyebrow="Vận hành và cộng đồng" description="Đối chiếu hồ sơ và bằng chứng trước khi phân xử giữa người mua và người bán." />
    <AdminToolbar actions={<AdminButton onClick={resource.reload} disabled={resource.loading}>Tải lại danh sách</AdminButton>}><label>Trạng thái<select value={status} onChange={event => change({ status: event.target.value })}>{Object.entries(disputeStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></AdminToolbar>
    <AdminResourceState resource={resource} empty={resource.data?.items.length === 0} emptyTitle="Không có khiếu nại trên trang này." />
    {resource.data && <><p className="admin-muted">{resource.data.totalCount} khiếu nại theo bộ lọc</p>{resource.data.items.map(dispute => <DisputeQueueCard key={dispute.id} dispute={dispute} />)}<AdminPagination page={page} totalPages={Math.max(resource.data.totalPages, 1)} onPageChange={next => change({ page: next })} loading={resource.loading} /></>}
  </div>;
}
export function DisputeQueueCard({ dispute }) {
  return <AdminPanel as="article" className="space-y-5"><div className="admin-record-header"><div><h2>Khiếu nại #{dispute.id} · Đơn #{dispute.orderId}</h2><AdminStatusBadge tone={dispute.status === 'PENDING_REVIEW' ? 'warning' : 'info'}>{disputeStatuses[dispute.status] || dispute.status || 'Chưa có trạng thái'}</AdminStatusBadge></div><AdminLink to={`/admin/disputes/${dispute.orderId}`}>Xem bằng chứng và kết quả</AdminLink></div><AdminDataList items={[[ 'Người gửi', dispute.raisedByUserName ], ['Ngày gửi', dateLabel(dispute.createdAt)]]} /><p className="admin-reason-preview">{dispute.reason}</p></AdminPanel>;
}
export function AdminDisputeDetail() { const { orderId } = useParams(); return <Gate><Detail key={orderId} orderId={orderId} /></Gate>; }
function Detail({ orderId }) {
  const validId = /^\d+$/.test(orderId || '') && Number(orderId) > 0 && Number(orderId) <= 2147483647;
  const load = useCallback(async signal => { const [order, dispute] = await Promise.all([orderApi.detail(orderId, signal).then(adaptOrder), disputeApi.forOrder(orderId, signal)]); return { order, dispute }; }, [orderId]);
  const resource = useApiResource(load, validId);
  const [verdict, setVerdict] = useState(''), [note, setNote] = useState(''), [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function decide(event) {
    event.preventDefault(); if (lock.current) return; setError(''); let body;
    try { body = arbitrationPayload(verdict, note); } catch (caught) { setError(caught.message); return; }
    if (!confirming) { setConfirming(true); return; }
    const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true);
    try { await disputeApi.arbitrate(resource.data.dispute.id, body, { sessionEpoch: epoch }); if (active.current && epoch === tokenStorage.epoch()) { setConfirming(false); resource.reload(); } }
    catch (caught) { if (active.current && epoch === tokenStorage.epoch()) setError(caught.response?.data?.message || getApiError(caught)); }
    finally { lock.current = false; if (active.current) setBusy(false); }
  }
  return <div className="admin-page"><AdminPageHeader title={`Xử lý khiếu nại · Đơn #${orderId}`} eyebrow="Vận hành và cộng đồng" back={{ to: '/admin/disputes', label: 'Danh sách khiếu nại' }} actions={validId && <AdminButton disabled={resource.loading || busy} onClick={resource.reload}>Tải lại hồ sơ</AdminButton>} />{!validId ? <AdminNotice role="alert" tone="danger">Mã đơn không hợp lệ.</AdminNotice> : <AdminResourceState resource={resource} missing="Không tìm thấy đơn hoặc khiếu nại." />}
    {resource.data && <><AdminPanel title="Thông tin đơn hàng" className="space-y-5" actions={<AdminLink to={`/orders/${orderId}`}>Xem đầy đủ đơn hàng</AdminLink>}><p className="admin-amount">{money(resource.data.order.totalAmount)}</p><AdminDataList items={[[ 'Người mua', resource.data.order.buyerName ], ['Người bán', resource.data.order.sellerName], ['Trạng thái đơn', resource.data.order.statusLabel], ['Hãng vận chuyển', resource.data.order.shippingCarrier], ['Mã vận đơn', resource.data.order.trackingCode]]} /><div className="admin-order-items">{resource.data.order.items.map(item => <div key={item.id}><ProductMedia src={item.thumbnailSnapshot} alt={item.productNameSnapshot} /><div><p>{item.productNameSnapshot}</p><p className="admin-muted">{money(item.priceSnapshot)}</p></div></div>)}</div></AdminPanel>
    <AdminPanel title="Bằng chứng và trạng thái khiếu nại" className="space-y-5"><AdminStatusBadge tone={resource.data.dispute.status === 'PENDING_REVIEW' ? 'warning' : 'info'}>{disputeStatuses[resource.data.dispute.status] || resource.data.dispute.status}</AdminStatusBadge><AdminDataList items={[[ 'Người gửi', resource.data.dispute.raisedByUserName ], ['Ngày gửi', dateLabel(resource.data.dispute.createdAt)]]} /><div className="admin-dispute-evidence"><DisputeEvidence dispute={resource.data.dispute} /></div>{resource.data.dispute.adminVerdict && <AdminNotice><strong>Giải trình của admin</strong><p>{resource.data.dispute.adminVerdict}</p><p>{dateLabel(resource.data.dispute.resolvedAt)}</p></AdminNotice>}</AdminPanel>
    {resource.data.dispute.status === 'PENDING_REVIEW' && <AdminPanel title="Phán quyết"><form onSubmit={decide} className="admin-form"><fieldset disabled={busy}><label>Quyết định<select required value={verdict} onChange={event => { setVerdict(event.target.value); setConfirming(false); }}><option value="">Chọn quyết định</option><option value="REFUND_BUYER">Hoàn tiền cho người mua</option><option value="RELEASE_SELLER">Bác khiếu nại, giải ngân cho người bán</option></select></label><label>Giải trình bắt buộc<textarea required rows={4} maxLength={1000} value={note} onChange={event => { setNote(event.target.value); setConfirming(false); }} /></label></fieldset>{error && <AdminNotice role="alert" tone="danger">{error}</AdminNotice>}{confirming && <AdminNotice tone="warning">{verdict === 'REFUND_BUYER' ? 'Xác nhận ghi nhận hoàn tiền và mở khóa sản phẩm cho đơn này?' : 'Xác nhận bác khiếu nại, hoàn tất đơn và ghi nhận giải ngân cho người bán?'} Quyết định sẽ kết thúc khiếu nại.</AdminNotice>}<div className="admin-actions"><AdminButton type="submit" variant={confirming && verdict === 'REFUND_BUYER' ? 'danger' : 'primary'} disabled={busy} busy={busy}>{busy ? 'Đang xử lý…' : confirming ? 'Xác nhận phán quyết' : 'Xem lại quyết định'}</AdminButton>{confirming && <AdminButton disabled={busy} onClick={() => setConfirming(false)}>Quay lại</AdminButton>}</div></form></AdminPanel>}
    {resource.data.dispute.status !== 'PENDING_REVIEW' && <AdminNotice role="status" tone="success">Khiếu nại đã được xử lý.</AdminNotice>}</>}
  </div>;
}
