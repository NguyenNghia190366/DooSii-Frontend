import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { communityApi } from '../api/communityApi.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { communityError } from '../lib/communityWrite.js';

const button = 'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-40';
export default function CommunityPostActions({ post, user, onChanged }) {
  const [pending, setPending] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [conflict, setConflict] = useState(false);
  const [share, setShare] = useState(''); const active = useRef(true), lock = useRef(false); const epoch = tokenStorage.epoch();
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const owner = user?.id === post.author?.id, admin = user?.role === 'Admin';
  const editable = owner && !post.hiddenByAdmin && ['CasualUser', 'Shopper'].includes(user?.role);
  const valid = () => active.current && epoch === tokenStorage.epoch();
  async function apply() {
    if (lock.current || !pending || conflict) return;
    lock.current = true; setBusy(true); setError('');
    try {
      if (pending === 'sale') await communityApi.sale(post.id, { saleStatus: post.saleStatus === 'SOLD' ? 'AVAILABLE' : 'SOLD', version: post.version }, { sessionEpoch: epoch });
      else await communityApi.visibility(post.id, { visibilityStatus: post.status === 'HIDDEN' ? 'ACTIVE' : 'HIDDEN', version: post.version }, { sessionEpoch: epoch });
      if (valid()) onChanged();
    } catch (caught) { if (valid()) { setError(communityError(caught)); if (caught.response?.status === 409) setConflict(true); } }
    finally { lock.current = false; if (valid()) { setBusy(false); setPending(null); } }
  }
  async function copy() {
    const url = new URL(post.path, window.location.origin).href;
    try { await navigator.clipboard.writeText(url); if (valid()) setShare('Đã sao chép liên kết bài viết.'); }
    catch { if (valid()) setShare(url); }
  }
  return <section className="community-post-actions space-y-3 border-t pt-4" aria-label="Thao tác bài viết">
    <div className="flex flex-wrap gap-2">{post.status === 'ACTIVE' && <button type="button" className={button} onClick={copy}>Sao chép liên kết</button>}{editable && <Link className={button} to={`${post.path}/edit`}>Chỉnh sửa bài</Link>}{(admin || owner && !post.hiddenByAdmin && user?.role !== 'Banned') && <button type="button" className={button} disabled={busy || conflict} onClick={() => setPending('visibility')}>{post.status === 'HIDDEN' ? 'Mở lại bài' : 'Ẩn bài'}</button>}{editable && post.postType === 'PASS' && user?.role === 'CasualUser' && <button type="button" className={button} disabled={busy || conflict} onClick={() => setPending('sale')}>{post.saleStatus === 'SOLD' ? 'Đánh dấu còn bán' : 'Đánh dấu đã bán'}</button>}</div>
    {share && <p role="status" className="break-all text-sm text-emerald-700">{share}</p>}
    {pending && <div className="space-y-2 rounded-xl bg-amber-50 p-3"><p>{pending === 'sale' ? `Xác nhận đổi trạng thái món đồ thành ${post.saleStatus === 'SOLD' ? 'còn bán' : 'đã bán'}?` : post.status === 'HIDDEN' ? 'Xác nhận mở lại bài trên cộng đồng?' : 'Xác nhận ẩn bài khỏi cộng đồng?'}</p><button type="button" disabled={busy} className={button} onClick={apply}>{busy ? 'Đang lưu…' : 'Xác nhận'}</button><button type="button" disabled={busy} className={`${button} ml-2`} onClick={() => setPending(null)}>Hủy</button></div>}
    {error && <p role="alert" className="text-red-700">{error}</p>}{conflict && <button type="button" className={button} onClick={onChanged}>Tải trạng thái mới nhất</button>}
  </section>;
}
