import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { tokenStorage } from '../api/tokenStorage';
import { bankTransferApi } from '../api/bankTransferApi';
import { getApiError } from '../api/axiosClient';
import { useApiResource } from '../lib/useApiResource';
import { transferLabel } from '../lib/bankTransfer';
import { money, dateLabel } from '../lib/orderAdapter';
import { AdminPageHeader, AdminPanel, AdminButton, AdminNotice, AdminStatusBadge, AdminDataList, AdminResourceState, AdminPagination } from '../components/admin/AdminUI';
import { pickupId } from '../lib/pickup';
export default function AdminBankTransfers() {
  const user = useStore(s => s.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  return <Queue key={`${user.id}:${tokenStorage.epoch()}`} />;
}
function Queue() {
  const [params, setParams] = useSearchParams(); const n = Number(params.get('page') || 1); const page = Number.isInteger(n) && n > 0 && n <= 1000000 ? n : 1;
  const filter = params.get('pickupReservationId');
  const change = value => setParams({ page: String(value), ...(filter ? { pickupReservationId: filter } : {}) });
  const load = useCallback(signal => { if (filter && !pickupId(filter)) throw new Error('Mã lượt giữ không hợp lệ.'); return bankTransferApi.list(page, signal, filter ? Number(filter) : undefined); }, [page, filter]); const resource = useApiResource(load);
  return <div className="admin-page"><AdminPageHeader title="Hoàn tiền và chi trả shop" eyebrow="Tài chính và đối soát" description="Theo dõi tài khoản nhận, lệnh chi và kết quả từ cổng thanh toán." actions={<AdminButton onClick={resource.reload} disabled={resource.loading}>Tải lại</AdminButton>} />
    <AdminNotice tone="warning">Lệnh chi và số dư nội bộ là hai trạng thái riêng. Chỉ coi đã chuyển tiền khi cổng chi xác nhận thành công. Lỗi mạng không được tạo lệnh mới hoặc gửi lại bằng mã khác.</AdminNotice>
    {filter && <div className="admin-toolbar"><p>Đang lọc lệnh hoàn của lượt giữ #{filter}.</p><AdminButton onClick={() => setParams({ page: '1' })}>Xem tất cả lệnh chi</AdminButton></div>}
    <AdminResourceState resource={resource} empty={resource.data?.items.length === 0} emptyTitle="Chưa có lệnh chi trên trang này." />
    {resource.data && <><AdminNotice tone="warning">Chế độ cổng: <strong>{resource.data.mode}</strong>. {!resource.data.enabled ? 'Kênh chi đang tắt; không có chuyển tiền ngân hàng.' : resource.data.mode === 'TEST' ? 'Dữ liệu mô phỏng, không chuyển tiền.' : 'Kênh chi thật đang bật; chỉ duyệt khi đã đối chiếu tài khoản nhận.'}</AdminNotice><p className="admin-muted">{resource.data.totalCount} lệnh chi trong danh sách</p>{resource.data.items.map(item => <BankTransferCard key={`${item.id}:${item.version}`} item={item} enabled={resource.data.enabled} onChanged={resource.reload} />)}<AdminPagination page={page} totalPages={Math.max(1, Math.ceil(resource.data.totalCount / 20))} onPageChange={change} /></>}
  </div>;
}
export function BankTransferCard({ item, enabled, onChanged }) {
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''); const active = useRef(true), lock = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function act(kind) {
    if (lock.current) return; setError('');
    if (['approve', 'correction'].includes(kind) && !note.trim()) { setError('Nhập giải trình và xác nhận đã đối chiếu tài khoản.'); return; }
    if (!window.confirm(kind === 'correction' ? 'Trả yêu cầu về cho khách sửa tài khoản? Lệnh chưa gửi chi và sẽ cần duyệt lại.' : kind === 'approve' ? 'Đã đối chiếu tài khoản nhận đúng người mua và đúng số tiền? Khi kênh chi thật bật, lệnh được duyệt có thể tự động chuyển tiền.' : 'Gửi/đối soát bằng mã lệnh hiện tại? Không tạo mã chuyển khoản mới.')) return;
    const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true);
    try { if (kind === 'correction') await bankTransferApi.requestCorrection(item.id, { version: item.version, note: note.trim() }, { sessionEpoch: epoch }); else if (kind === 'approve') await bankTransferApi.approve(item.id, { version: item.version, note: note.trim() }, { sessionEpoch: epoch }); else await bankTransferApi.sync(item.id, { sessionEpoch: epoch }); if (active.current && epoch === tokenStorage.epoch()) onChanged(); }
    catch (failure) { if (active.current && epoch === tokenStorage.epoch()) setError(getApiError(failure)); }
    finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  return <AdminPanel as="article" className="space-y-5"><div className="admin-record-header"><div><h2>Lệnh #{item.id} · {item.sourceType === 'PICKUP_REFUND' ? `Hoàn cọc · khoản thu #${item.pickupDepositPaymentId}` : item.sourceType === 'REFUND' ? `Hoàn đơn #${item.orderId}` : `Rút tiền #${item.withdrawalId}`}</h2><AdminStatusBadge tone={{ SUCCEEDED: 'success', FAILED: 'danger', REVIEW_REQUIRED: 'warning', PENDING_APPROVAL: 'warning', PROCESSING: 'info' }[item.status]}>{transferLabel(item)}</AdminStatusBadge></div><p className="admin-amount">{money(item.amount)}</p></div>
    <AdminDataList items={[[ 'BIN ngân hàng', item.bankBin ], ['Số tài khoản', item.accountNumber], ['Chủ tài khoản', item.accountHolder], ['Mã tham chiếu chi', item.payoutReference], ['Mã lệnh tại cổng', item.providerId], ['Mã giao dịch ngân hàng', item.bankReference]]} />
    {item.providerMode === 'TEST' && <AdminNotice tone="warning">MÔ PHỎNG — không có giao dịch ngân hàng thật.</AdminNotice>}
    {(item.status === 'PENDING_APPROVAL' || item.canRequestCorrection) && <div className="admin-form admin-decision"><label>Giải trình sau khi đối chiếu tài khoản<textarea disabled={busy} maxLength={500} rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="Giải trình sau khi đối chiếu tài khoản người mua" /></label><div className="admin-actions">{item.status === 'PENDING_APPROVAL' && <AdminButton variant="primary" disabled={busy} onClick={() => act('approve')}>Duyệt lệnh hoàn tiền</AdminButton>}{item.canRequestCorrection && <AdminButton disabled={busy} onClick={() => act('correction')}>Yêu cầu khách sửa tài khoản</AdminButton>}</div></div>}
    {enabled && (['READY','SUBMITTING','PROCESSING','REVIEW_REQUIRED'].includes(item.status) || item.canReconcileFailed) && <div className="admin-actions"><AdminButton disabled={busy} onClick={() => act('sync')}>{item.status === 'FAILED' ? 'Tra cứu lại cùng mã lệnh, không gửi chi mới' : 'Gửi / đối soát với cổng'}</AdminButton></div>}
    {item.nextSyncAt && item.status !== 'SUCCEEDED' && <p className="admin-muted">Nếu lệnh đang có lượt xử lý, đối soát tiếp sau {dateLabel(item.nextSyncAt)}.</p>}
    {error && <AdminNotice role="alert" tone="danger">{error}</AdminNotice>}
    {!!item.events?.length && <details className="admin-history"><summary>Lịch sử xử lý · {item.events.length} sự kiện</summary><ol>{item.events.map((event, i) => <li key={i}><time>{dateLabel(event.createdAt)}</time><strong>{event.action}</strong><p>{event.note}</p></li>)}</ol></details>}
  </AdminPanel>;
}
