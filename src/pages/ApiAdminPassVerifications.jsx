import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import useStore from '../store/useStore';
import { passVerificationApi } from '../api/passVerificationApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { useApiResource } from '../lib/useApiResource';
import { verificationLabels } from '../lib/passVerification';
import { AdminPageHeader, AdminPanel, AdminButton, AdminStatusBadge, AdminResourceState, AdminTable, AdminPagination, AdminDataList, AdminNotice } from '../components/admin/AdminUI';
import { dateLabel } from '../lib/orderAdapter';
import PrivateIdentityImage from '../components/PrivateIdentityImage';
export default function ApiAdminPassVerifications() {
  const user = useStore(s => s.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  return <Queue key={`${user.id}:${tokenStorage.epoch()}`} />;
}
function Queue() {
  const [page, setPage] = useState(1), [selected, setSelected] = useState(null);
  const load = useCallback(signal => passVerificationApi.list(page, signal), [page]);
  const resource = useApiResource(load);
  return <div className="admin-page"><AdminPageHeader title="Xác minh người PASS" eyebrow="Hồ sơ và xét duyệt" description="Đối chiếu họ tên, số CCCD và hai mặt ảnh trước khi duyệt. Hồ sơ dùng để xét quyền đăng PASS, không thay đổi role hoặc tự mở shop." actions={<AdminButton onClick={resource.reload} disabled={resource.loading}>Tải lại danh sách</AdminButton>} />
    <AdminResourceState resource={resource} empty={resource.data?.items.length === 0} emptyTitle="Chưa có hồ sơ." />
    {resource.data && <>{resource.data.items.length > 0 && <AdminTable caption="Hồ sơ xác thực người PASS">
      <thead><tr><th>Tài khoản</th><th>Trạng thái</th><th>Ngày gửi</th><th>Thao tác</th></tr></thead><tbody>{resource.data.items.map(item => <tr key={item.userId} className={selected === item.userId ? 'admin-review-selected' : ''}><td>#{item.userId}</td><td><AdminStatusBadge tone={{ PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger' }[item.status]}>{verificationLabels[item.status] || item.status}</AdminStatusBadge></td><td>{dateLabel(item.submittedAt)}</td><td><AdminButton onClick={() => setSelected(item.userId)} aria-expanded={selected === item.userId} aria-controls="pass-review-panel">Xem hồ sơ #{item.userId}</AdminButton></td></tr>)}</tbody>
    </AdminTable>}<AdminPagination page={page} totalPages={Math.max(1, Math.ceil(resource.data.totalCount / 20))} onPageChange={next => { setSelected(null); setPage(next); }} /></>}
    {selected && <Detail key={selected} id={selected} onChanged={resource.reload} />}
  </div>;
}
function Detail({ id, onChanged }) {
  const load = useCallback(signal => passVerificationApi.detail(id, signal), [id]);
  const resource = useApiResource(load);
  return <AdminPanel id="pass-review-panel" className="space-y-5" title={`Hồ sơ tài khoản #${id}`} actions={<AdminButton onClick={resource.reload} disabled={resource.loading}>Tải lại hồ sơ</AdminButton>}><AdminResourceState resource={resource} />{resource.data && <Review key={`${id}:${resource.data.version}`} item={resource.data} onSaved={() => { resource.reload(); onChanged(); }} />}</AdminPanel>;
}
export function Review({ item, onSaved }) {
  const [seen, setSeen] = useState({}), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const active = useRef(true), lock = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function decide(status) {
    if (lock.current) return;
    if (!note.trim()) { setError('Nhập giải trình xét duyệt.'); return; }
    if (status === 'APPROVED' && (!seen.front || !seen.back)) { setError('Mở đủ hai ảnh trước khi duyệt.'); return; }
    if (!window.confirm(status === 'APPROVED' ? 'Đã đối chiếu đúng người, số CCCD và hai mặt ảnh? Duyệt sẽ mở quyền đăng PASS.' : 'Từ chối hồ sơ và gửi lý do cho người dùng?')) return;
    const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true); setError('');
    try { await passVerificationApi.review(item.userId, { status, note: note.trim(), version: item.version }, { sessionEpoch: epoch }); if (active.current && epoch === tokenStorage.epoch()) onSaved(); }
    catch (failure) { if (active.current && epoch === tokenStorage.epoch()) setError(failure.response?.data?.message || getApiError(failure)); }
    finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  return <div className="space-y-5"><AdminStatusBadge tone={{ PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger' }[item.status]}>{verificationLabels[item.status] || item.status}</AdminStatusBadge><AdminDataList items={[[ 'Tài khoản', `#${item.userId}` ], ['Họ tên theo CCCD', item.fullName], ['Số CCCD', item.identityNumber], ['Ngày gửi', dateLabel(item.submittedAt)], ['Đã xét duyệt', dateLabel(item.reviewedAt)]]} />
    <div className="admin-media-grid">{['front','back'].map(side => <PrivateIdentityImage key={side} userId={item.userId} side={side} onLoaded={side => setSeen(v => ({ ...v, [side]: true }))} />)}</div>
    {item.reviewNote && <AdminNotice>Giải trình: {item.reviewNote}</AdminNotice>}
    {item.status === 'PENDING' && <div className="admin-form admin-decision"><p className="admin-muted">Mở đủ hai ảnh và nhập giải trình trước khi duyệt. Quyền ví được kiểm tra riêng.</p><label>Giải trình<textarea rows={3} maxLength={500} value={note} disabled={busy} onChange={e => setNote(e.target.value)} /></label><div className="admin-actions"><AdminButton variant="primary" disabled={busy || !seen.front || !seen.back} busy={busy} onClick={() => decide('APPROVED')}>Duyệt hồ sơ</AdminButton><AdminButton variant="danger" disabled={busy} onClick={() => decide('REJECTED')}>Từ chối hồ sơ</AdminButton></div></div>}{error && <AdminNotice tone="danger" role="alert">{error}</AdminNotice>}
  </div>;
}
