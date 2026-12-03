import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { communityApi } from '../api/communityApi.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { communityError, communityReasons } from '../lib/communityWrite.js';
import { communityIdentity } from '../lib/communityAdapter.js';
import { useApiResource } from '../lib/useApiResource.js';
import { dateLabel } from '../lib/orderAdapter.js';
import { safeHttpsUrl } from '../lib/safeUrl.js';
import { AdminPageHeader, AdminToolbar, AdminPanel, AdminButton, AdminLink, AdminStatusBadge, AdminDataList, AdminNotice, AdminResourceState, AdminPagination } from '../components/admin/AdminUI';
import CommunityPostMedia, { CommunityPostContent } from '../components/CommunityPostMedia';
import CommunityPostActions from '../components/CommunityPostActions';

const statuses = [['PENDING', 'Chờ xử lý'], ['ACTION_TAKEN', 'Đã xử lý'], ['DISMISSED', 'Đã bỏ qua'], ['REVIEWED', 'Đã xem xét']];
export default function AdminCommunityReports() {
  const user = useStore(state => state.currentUser);
  if (!user) return <Navigate to="/login" state={{ from: '/admin/community-reports' }} replace />;
  if (user.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  return <Reports key={`${user.id}:${tokenStorage.epoch()}`} />;
}
function Reports() {
  const [params, setParams] = useSearchParams();
  const status = statuses.some(([key]) => key === params.get('status')) ? params.get('status') : 'PENDING';
  const reason = communityReasons.some(([key]) => key === params.get('reason')) ? params.get('reason') : '';
  const page = /^\d+$/.test(params.get('page') || '') && Number(params.get('page')) >= 1 && Number(params.get('page')) <= 1000000 ? Number(params.get('page')) : 1;
  const load = useCallback(signal => communityApi.reports({ status, reason: reason || undefined, page, pageSize: 10 }, signal), [status, reason, page]);
  const resource = useApiResource(load);
  function change(values) { const next = new URLSearchParams(params); next.set('page', '1'); Object.entries(values).forEach(([key, value]) => value ? next.set(key, String(value)) : next.delete(key)); setParams(next); }
  return <div className="admin-page"><AdminPageHeader title="Báo cáo cộng đồng" eyebrow="Vận hành và cộng đồng" description="Xem nội dung bị báo cáo, đối chiếu bằng chứng và ghi nhận quyết định kiểm duyệt." />
    <AdminToolbar actions={<AdminButton disabled={resource.loading} onClick={resource.reload}>Tải lại danh sách</AdminButton>}><label>Trạng thái<select value={status} onChange={event => change({ status: event.target.value })}>{statuses.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>Lý do<select value={reason} onChange={event => change({ reason: event.target.value })}><option value="">Tất cả</option>{communityReasons.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></AdminToolbar>
    <AdminResourceState resource={resource} empty={resource.data?.items.length === 0} emptyTitle="Không có báo cáo trên trang này." />
    {resource.data && <><p className="admin-muted">{resource.data.totalCount} báo cáo theo bộ lọc</p>{resource.data.items.map(report => <ReportCard key={report.id} report={report} onResolved={resource.reload} />)}<AdminPagination page={page} totalPages={Math.max(1, Math.ceil(resource.data.totalCount / 10))} onPageChange={next => change({ page: next })} loading={resource.loading} /></>}
  </div>;
}
export function ReportCard({ report, onResolved }) {
  const [open, setOpen] = useState(false);
  const postPath = communityIdentity(report.postType, report.postId)?.path;
  return <AdminPanel as="article" className="space-y-5"><div className="admin-record-header"><div><h2>#{report.id} · {report.postType} · {report.post.title}</h2><AdminStatusBadge tone={report.status === 'PENDING' ? 'warning' : report.status === 'ACTION_TAKEN' ? 'info' : 'neutral'}>{statuses.find(([key]) => key === report.status)?.[1] || report.status}</AdminStatusBadge></div></div>
    <AdminDataList items={[[ 'Người gửi', report.reporter.fullName ], ['Ngày gửi', dateLabel(report.createdAt)], ['Lý do', communityReasons.find(([key]) => key === report.reason)?.[1] || report.reason]]} />{report.description && <p className="admin-reason">{report.description}</p>}
    {report.adminNote && <AdminNotice>Ghi chú: {report.adminNote}</AdminNotice>}{report.reviewedBy && <p className="admin-muted">Xử lý bởi {report.reviewedBy.fullName} · {dateLabel(report.reviewedAt)}</p>}
    <div className="admin-actions"><AdminButton onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={`report-review-${report.id}`}>{open ? 'Thu gọn' : 'Xem bài và xử lý'}</AdminButton>{postPath && report.post.status !== 'HIDDEN' && <AdminLink to={postPath}>Mở bài công khai</AdminLink>}</div>
    {open && <div id={`report-review-${report.id}`}><ModerationPanel report={report} onResolved={onResolved} /></div>}
  </AdminPanel>;
}
function ModerationPanel({ report, onResolved }) {
  const load = useCallback(signal => communityApi.moderationPost(report.id, signal), [report.id]);
  const resource = useApiResource(load);
  const [action, setAction] = useState('DISMISS'), [note, setNote] = useState(''), [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const active = useRef(true), lock = useRef(false), epoch = tokenStorage.epoch();
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function resolve(event) {
    event.preventDefault(); if (lock.current) return;
    if (!confirm) { setConfirm(true); return; }
    lock.current = true; setBusy(true); setError('');
    try { await communityApi.resolveReport(report.id, { action, adminNote: note.trim() }, { sessionEpoch: epoch }); if (active.current && epoch === tokenStorage.epoch()) onResolved(); }
    catch (caught) { if (active.current && epoch === tokenStorage.epoch()) setError(communityError(caught)); }
    finally { lock.current = false; if (active.current) setBusy(false); }
  }
  return <div className="admin-subsection"><AdminResourceState resource={resource} missing="Bài đã bị xóa hoặc không còn tồn tại." />
    {resource.data && <div className="admin-moderation-post"><h3>Nội dung bài viết</h3><CommunityPostContent post={resource.data} detail /><CommunityPostMedia post={resource.data} /><CommunityPostActions key={resource.data.version} post={resource.data} user={{ role: 'Admin' }} onChanged={() => { resource.reload(); onResolved(); }} /></div>}
    {!!report.evidenceUrls.length && <div className="admin-evidence-links"><h3>Bằng chứng từ người báo cáo</h3>{report.evidenceUrls.map((url, index) => { const safe = safeHttpsUrl(url); return safe && <a key={index} href={safe} target="_blank" rel="noopener noreferrer">Xem bằng chứng {index + 1}</a>; })}</div>}
    {report.status === 'PENDING' && <form onSubmit={resolve} className="admin-form admin-decision"><h3 className="font-semibold">Xử lý báo cáo</h3><fieldset disabled={busy}><label>Quyết định<select value={action} onChange={event => { setAction(event.target.value); setConfirm(false); }}><option value="DISMISS">Bỏ qua báo cáo</option><option value="HIDE_POST">Ẩn bài viết</option></select></label><label>Ghi chú<textarea rows={3} maxLength={2000} value={note} onChange={event => { setNote(event.target.value); setConfirm(false); }} /></label></fieldset>{error && <AdminNotice role="alert" tone="danger">{error}</AdminNotice>}{confirm && <AdminNotice tone="warning">{action === 'HIDE_POST' ? 'Bài viết sẽ được ẩn khỏi cộng đồng.' : 'Báo cáo sẽ được đánh dấu đã bỏ qua.'}</AdminNotice>}<div className="admin-actions"><AdminButton type="submit" variant={confirm && action === 'HIDE_POST' ? 'danger' : 'primary'} disabled={busy || resource.loading || (!resource.data && !(resource.notFound && action === 'DISMISS'))} busy={busy}>{busy ? 'Đang xử lý…' : confirm ? 'Xác nhận quyết định' : 'Tiếp tục'}</AdminButton>{confirm && <AdminButton disabled={busy} onClick={() => setConfirm(false)}>Quay lại</AdminButton>}</div></form>}
  </div>;
}
