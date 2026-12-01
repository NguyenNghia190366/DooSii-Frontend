import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import useStore from '../store/useStore';
import { communityApi } from '../api/communityApi.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { communityCommentPayload, communityError, communityReasons } from '../lib/communityWrite.js';
import { useApiResource } from '../lib/useApiResource.js';
import { dateLabel } from '../lib/orderAdapter.js';
import ApiResourceState from './ApiResourceState';
import UserAvatar from './UserAvatar';

const button = 'rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-40';
const field = 'w-full rounded-xl border border-slate-300 bg-white p-3';
function useSessionGuard() {
  const epoch = tokenStorage.epoch(), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  return { epoch, valid: () => active.current && epoch === tokenStorage.epoch() };
}
const LoginLink = ({ path, children }) => <Link to="/login" state={{ from: path }} className="text-sm font-semibold text-indigo-700 underline">{children}</Link>;

export default function CommunityInteractions({ post, detail = false }) {
  const user = useStore(state => state.currentUser);
  return <Interactions key={`${post.key}:${user?.id || 'guest'}:${tokenStorage.epoch()}`} post={post} user={user} detail={detail} />;
}
function Interactions({ post, user, detail }) {
  const [summary, setSummary] = useState(post.summary);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const lock = useRef(false), session = useSessionGuard();
  useEffect(() => { setSummary(post.summary); }, [post.summary]);
  async function like() {
    if (lock.current || !summary) return;
    lock.current = true; setBusy(true); setError('');
    const previous = summary, next = !summary.likedByMe;
    setSummary({ ...summary, likedByMe: next, reactionCount: Math.max(0, summary.reactionCount + (next ? 1 : -1)) });
    try { const result = await communityApi.like(post.postType, post.postId, next, { sessionEpoch: session.epoch }); if (session.valid()) setSummary(result); }
    catch (caught) { if (session.valid()) { setSummary(previous); setError(communityError(caught)); } }
    finally { lock.current = false; if (session.valid()) setBusy(false); }
  }
  async function refreshSummary() {
    try { const rows = await communityApi.summaries([post]); if (session.valid()) setSummary(rows[0] || null); }
    catch (caught) { if (session.valid()) setError(communityError(caught)); }
  }
  return <section className="community-post-interactions space-y-4 border-t border-slate-100 pt-4">
    {!summary ? <p className="text-sm text-slate-500">Bài viết không còn công khai. Hãy tải lại trang.</p> : <div className="flex flex-wrap items-center gap-3">
      {user && user.role !== 'Banned' ? <button type="button" aria-pressed={summary.likedByMe} disabled={busy} className={`${button} ${summary.likedByMe ? 'border-rose-400 bg-rose-50 text-rose-700' : ''}`} onClick={like}>{summary.likedByMe ? '♥ Đã thích' : '♡ Thích'} · {summary.reactionCount}</button> : <LoginLink path={post.path}>♡ Thích · {summary.reactionCount}</LoginLink>}
      <Link className="text-sm text-indigo-700 underline" to={`${post.path}#comments`}>{summary.commentCount} bình luận</Link>
      {user && user.role !== 'Banned' && user.id !== post.author?.id && <button type="button" className={`${button} ml-auto`} onClick={() => setReportOpen(!reportOpen)}>Báo cáo</button>}
      {!user && <LoginLink path={post.path}>Đăng nhập để báo cáo</LoginLink>}
    </div>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {reportOpen && <ReportForm post={post} onClose={() => setReportOpen(false)} />}
    {detail && summary && <Comments post={post} user={user} onChanged={refreshSummary} />}
  </section>;
}
function ReportForm({ post, onClose }) {
  const [reason, setReason] = useState('SCAM'), [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false);
  const lock = useRef(false), session = useSessionGuard();
  async function send(event) {
    event.preventDefault(); if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await communityApi.report(post.postType, post.postId, { reason, description: description.trim() }, { sessionEpoch: session.epoch }); if (session.valid()) setSent(true); }
    catch (caught) { if (session.valid()) setError(communityError(caught)); }
    finally { lock.current = false; if (session.valid()) setBusy(false); }
  }
  return <div className="space-y-3 rounded-xl bg-amber-50 p-4"><h3 className="font-bold">Báo cáo bài viết</h3>{sent ? <p role="status">Đã gửi báo cáo, admin sẽ xem xét.</p> : <form onSubmit={send} className="space-y-3"><fieldset disabled={busy} className="space-y-3"><label className="grid gap-1 text-sm">Lý do<select className={field} value={reason} onChange={event => setReason(event.target.value)}>{communityReasons.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label><label className="grid gap-1 text-sm">Mô tả thêm<textarea className={field} rows={3} maxLength={1000} value={description} onChange={event => setDescription(event.target.value)} /></label></fieldset>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className={button}>{busy ? 'Đang gửi…' : 'Gửi báo cáo'}</button></form>}<button type="button" disabled={busy} className="text-sm underline" onClick={onClose}>Đóng</button></div>;
}
function CommentForm({ post, parentId, onSaved, label = 'Gửi bình luận' }) {
  const [content, setContent] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const request = useRef(null), lock = useRef(false), session = useSessionGuard();
  async function send(event) {
    event.preventDefault(); if (lock.current) return;
    setError(''); let payload;
    try {
      const signature = JSON.stringify([content.trim(), parentId || null]);
      if (request.current?.signature !== signature) request.current = { signature, id: crypto.randomUUID() };
      payload = communityCommentPayload(content, parentId, request.current.id);
    } catch (caught) { setError(caught.message); return; }
    lock.current = true; setBusy(true);
    try {
      await communityApi.comment(post.postType, post.postId, payload, { sessionEpoch: session.epoch });
      if (session.valid()) { setContent(''); request.current = null; onSaved(); }
    } catch (caught) { if (session.valid()) setError(communityError(caught)); }
    finally { lock.current = false; if (session.valid()) setBusy(false); }
  }
  return <form onSubmit={send} className="space-y-2"><label className="grid gap-1 text-sm">{parentId ? 'Nội dung trả lời' : 'Viết bình luận'}<textarea className={field} rows={2} maxLength={1000} required disabled={busy} value={content} onChange={event => setContent(event.target.value)} /></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className={button}>{busy ? 'Đang gửi…' : label}</button></form>;
}
function Comments({ post, user, onChanged }) {
  const [page, setPage] = useState(1), [version, setVersion] = useState(0);
  const load = useCallback(signal => communityApi.comments(post.postType, post.postId, { page, pageSize: 10 }, signal), [post.postType, post.postId, page]);
  const resource = useApiResource(load);
  function changed() { resource.reload(); setVersion(value => value + 1); onChanged(); }
  function added() { setPage(1); changed(); }
  return <section id="comments" className="scroll-mt-28 space-y-4"><h3 className="text-xl font-bold">Bình luận</h3>
    {user && user.role !== 'Banned' ? <CommentForm post={post} onSaved={added} /> : !user ? <LoginLink path={`${post.path}#comments`}>Đăng nhập để bình luận</LoginLink> : <p>Tài khoản đang bị khóa.</p>}
    <ApiResourceState resource={resource} missing="Bài viết không còn công khai." />
    {resource.data && <><div className="space-y-4">{resource.data.items.map(comment => <CommentRow key={comment.id} comment={comment} post={post} user={user} onChanged={changed} version={version} />)}</div>{!resource.data.items.length && <p className="text-sm text-slate-500">Chưa có bình luận trên trang này.</p>}<CommentPagination resource={resource.data} page={page} setPage={setPage} /></>}
  </section>;
}
function CommentPagination({ resource, page, setPage }) {
  if (resource.totalPages <= 1 && page === 1) return null;
  return <div className="flex items-center gap-3"><button className={button} type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trang trước</button><span className="text-sm">Trang {page} / {Math.max(resource.totalPages, 1)}</span><button className={button} type="button" disabled={page >= resource.totalPages} onClick={() => setPage(page + 1)}>Trang sau</button></div>;
}
function CommentRow({ comment, post, user, onChanged, reply = false, version }) {
  const [expanded, setExpanded] = useState(false), [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false), session = useSessionGuard();
  const canDelete = user && user.role !== 'Banned' && (user.id === comment.authorId || user.role === 'Admin') && !comment.isDeleted;
  async function remove() {
    if (lock.current) return; lock.current = true; setBusy(true); setError('');
    try { await communityApi.deleteComment(post.postType, post.postId, comment.id, { sessionEpoch: session.epoch }); if (session.valid()) onChanged(); }
    catch (caught) { if (session.valid()) setError(communityError(caught)); }
    finally { lock.current = false; if (session.valid()) { setBusy(false); setConfirmDelete(false); } }
  }
  return <article className={`space-y-3 rounded-xl border border-slate-100 p-3 ${reply ? 'bg-slate-50' : 'bg-white'}`}>
    <div className="flex gap-3"><UserAvatar src={comment.avatarUrl} name={comment.authorName} className="h-9 w-9 rounded-full" /><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{comment.authorName}</p><time className="text-xs text-slate-500">{dateLabel(comment.createdAt)}</time><p className="mt-2 whitespace-pre-wrap break-words text-sm">{comment.content}</p></div></div>
    <div className="flex flex-wrap gap-3">{!reply && <button className="text-sm text-indigo-700 underline" type="button" onClick={() => setExpanded(!expanded)}>{expanded ? 'Thu gọn trả lời' : 'Xem / trả lời bình luận'}</button>}{canDelete && !confirmDelete && <button type="button" className="text-sm text-red-700 underline" onClick={() => setConfirmDelete(true)}>Xóa</button>}{confirmDelete && <><span className="text-sm">Xóa bình luận này?</span><button type="button" disabled={busy} className="text-sm text-red-700 underline" onClick={remove}>{busy ? 'Đang xóa…' : 'Xác nhận xóa'}</button><button disabled={busy} type="button" className="text-sm underline" onClick={() => setConfirmDelete(false)}>Hủy</button></>}</div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {expanded && !reply && <Replies post={post} root={comment} user={user} onChanged={onChanged} version={version} />}
  </article>;
}
function Replies({ post, root, user, onChanged, version }) {
  const [page, setPage] = useState(1);
  const load = useCallback(signal => communityApi.comments(post.postType, post.postId, { page, pageSize: 10, parentId: root.id }, signal), [post.postType, post.postId, page, root.id]);
  const resource = useApiResource(load, true, version);
  function added() { setPage(1); onChanged(); }
  return <div className="space-y-3 border-l-2 border-indigo-100 pl-3">
    {user && user.role !== 'Banned' && !root.isDeleted && <CommentForm post={post} parentId={root.id} onSaved={added} label="Gửi trả lời" />}
    <ApiResourceState resource={resource} />
    {resource.data && <>{resource.data.items.map(comment => <CommentRow key={comment.id} comment={comment} post={post} user={user} onChanged={onChanged} reply />)}{!resource.data.items.length && <p className="text-sm text-slate-500">Chưa có trả lời.</p>}<CommentPagination resource={resource.data} page={page} setPage={setPage} /></>}
  </div>;
}
