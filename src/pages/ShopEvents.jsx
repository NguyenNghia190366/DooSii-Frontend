import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import useStore from '../store/useStore';
import { tokenStorage } from '../api/tokenStorage.js';
import { shopApi } from '../api/shopApi.js';
import { walletApi } from '../api/walletApi.js';
import { announcementApi } from '../api/announcementApi.js';
import { uploadImage, imageAccept, validateUploadImage } from '../api/uploadApi.js';
import { getApiError } from '../api/axiosClient.js';
import { useApiResource } from '../lib/useApiResource.js';
import { eventPayload } from '../lib/announcement.js';
import { money, dateLabel } from '../lib/orderAdapter.js';
import ApiResourceState from '../components/ApiResourceState';
import { EventCard } from '../components/UpcomingEvents';
const blank = { title: '', description: '', eventTime: '', bannerUrl: '' };
const button = 'rounded-xl border bg-white px-4 py-2 font-semibold disabled:opacity-40';
export default function ShopEvents() {
  const user = useStore(state => state.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Shopper') return <Navigate to="/dashboard" replace />;
  return <Content key={`${user.id}:${tokenStorage.epoch()}`} />;
}
function Content() {
  const load = useCallback(async signal => {
    const [shop, wallet, options] = await Promise.all([shopApi.me(signal), walletApi.summary(signal), announcementApi.options(signal)]);
    return { shop, wallet, options };
  }, []);
  const loadHistory = useCallback(signal => announcementApi.mine(signal), []);
  const resource = useApiResource(load), history = useApiResource(loadHistory);
  const refresh = () => { resource.reload(); history.reload(); };
  return <div className="mx-auto max-w-5xl space-y-6"><Link to="/shop-management" className="font-semibold text-indigo-700">← Quản lý shop</Link><h1 className="text-3xl font-bold">Sự kiện khui kiện</h1><p>Thông báo ngày giờ shop ra hàng mới để khách đến xem và lựa đồ.</p><button className={button} disabled={resource.loading || history.loading} onClick={refresh}>Tải lại sự kiện và ví</button><ApiResourceState resource={resource} missing="Chưa tìm thấy shop. Hãy hoàn tất hồ sơ mở shop trước." />
    <EventForm context={resource.data} onChanged={refresh} />
    <section className="space-y-4"><h2 className="text-2xl font-bold">Sự kiện shop đã đăng</h2><ApiResourceState resource={history} />{history.data && (!history.data.length ? <p>Shop chưa đăng sự kiện nào.</p> : <div className="grid gap-4 md:grid-cols-2">{history.data.map(item => <EventCard key={item.id} item={item} own />)}</div>)}</section>
  </div>;
}
export function EventForm({ context, onChanged }) {
  const [values, setValues] = useState(blank), [file, setFile] = useState(null), [preview, setPreview] = useState('');
  const [review, setReview] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState(''), [uncertain, setUncertain] = useState(false);
  const active = useRef(true), lock = useRef(false), request = useRef(null), uploads = useRef(new Map());
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { if (!file) { setPreview(''); return; } const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url); }, [file]);
  const ready = context && context.shop.isActive && context.options.remainingToday > 0 && context.wallet.availableBalance >= context.options.broadcastFee;
  async function submit(event) {
    event.preventDefault(); if (lock.current) return; setError(''); setMessage('');
    if (!review) {
      try {
        if (!ready) throw new Error('Shop cần đang hoạt động, còn lượt đăng và đủ số dư khả dụng. Hãy tải lại để kiểm tra.');
        if (file) validateUploadImage(file);
        setReview(eventPayload({ ...values, bannerUrl: file ? '' : values.bannerUrl }, context.shop.id, context.options.broadcastFee, crypto.randomUUID()));
      } catch (caught) { setError(caught.message); }
      return;
    }
    const epoch = tokenStorage.epoch(); const current = () => active.current && epoch === tokenStorage.epoch();
    lock.current = true; setBusy(true); let posted = false;
    try {
      let body = request.current;
      if (!body) {
        let url = review.bannerUrl;
        if (file) { if (!uploads.current.has(file)) { const result = await uploadImage(file, 'stores', { sessionEpoch: epoch }); if (!current()) return; uploads.current.set(file, result.url); } url = uploads.current.get(file); }
        if (!current()) return;
        body = { ...review, bannerUrl: url }; request.current = body;
      }
      posted = true;
      const saved = await announcementApi.create(body, { sessionEpoch: epoch }); if (!current()) return;
      setMessage(`Đã đăng sự kiện #${saved.id}. Phí ${money(saved.broadcastFee)} được thanh toán bằng ví.`); request.current = null; setReview(null); setUncertain(false); setValues(blank); setFile(null); uploads.current.clear(); onChanged();
    } catch (caught) {
      if (!current()) return;
      const unknown = posted && (!caught.response || caught.response.status >= 500);
      setUncertain(unknown);
      setError(unknown ? 'Chưa xác định kết quả đăng. Tải lại lịch sử trước; nếu gửi lại, hệ thống dùng cùng mã để tránh đăng và trừ phí hai lần.' : getApiError(caught));
      if (!unknown) { request.current = null; setReview(null); if (posted) onChanged(); }
    } finally { lock.current = false; if (current()) setBusy(false); }
  }
  return <section className="space-y-4 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">Đăng sự kiện mới</h2>{context && <div className="space-y-2"><p>Shop: <strong>{context.shop.name}</strong> · Số dư khả dụng: <strong>{money(context.wallet.availableBalance)}</strong></p><p>Phí đăng: <strong>{money(context.options.broadcastFee)}</strong> / sự kiện · Còn {context.options.remainingToday}/{context.options.dailyLimit} lượt hôm nay.</p><p className="text-sm text-slate-500">Lượt đăng được mở lại lúc {dateLabel(context.options.resetsAt)} (giờ thiết bị). Ngày giới hạn được tính theo UTC.</p></div>}
    <p className="text-sm text-slate-600">Phí được trừ khi đăng thành công bằng ví DooSii. Sự kiện đã đăng chưa có chức năng sửa hoặc hủy.</p>{!ready && !review && <p className="text-amber-800">Chưa thể đăng. Kiểm tra trạng thái shop, lượt đăng và số dư ví. <Link to="/wallet" className="underline">Xem ví</Link></p>}
    <form onSubmit={submit} className="space-y-4"><fieldset disabled={busy || !!review || !ready} className="grid gap-4">
      <label className="grid gap-2">Tiêu đề<input required maxLength={200} className="rounded-xl border p-3" value={values.title} onChange={e => setValues({ ...values, title: e.target.value })} /></label>
      <label className="grid gap-2">Ngày giờ diễn ra<input required type="datetime-local" className="rounded-xl border p-3" value={values.eventTime} onChange={e => setValues({ ...values, eventTime: e.target.value })} /><span className="text-sm text-slate-500">Nhập theo múi giờ thiết bị: {Intl.DateTimeFormat().resolvedOptions().timeZone}.</span></label>
      <label className="grid gap-2">Mô tả<textarea rows={4} maxLength={1000} className="rounded-xl border p-3" value={values.description} onChange={e => setValues({ ...values, description: e.target.value })} /></label>
      <label className="grid gap-2">Ảnh banner (không bắt buộc)<input type="file" accept={imageAccept} onChange={e => { const chosen = e.target.files?.[0]; e.target.value = ''; if (!chosen) return; try { validateUploadImage(chosen); setFile(chosen); setError(''); } catch (caught) { setError(caught.message); } }} /><span className="text-sm text-slate-500">JPG, PNG hoặc WebP, tối đa 5 MB; hoặc dùng đường dẫn ảnh bên dưới.</span></label>
      {preview && <div className="space-y-2"><img src={preview} alt="Xem trước banner" className="h-48 max-w-full rounded-xl object-contain" /><button type="button" className={button} onClick={() => setFile(null)}>Bỏ ảnh đã chọn</button></div>}
      {!file && <label className="grid gap-2">Đường dẫn banner HTTPS<input type="url" maxLength={500} className="rounded-xl border p-3" value={values.bannerUrl} onChange={e => setValues({ ...values, bannerUrl: e.target.value })} /></label>}
    </fieldset>
    {review && <div className="space-y-2 rounded-xl bg-amber-50 p-4"><h3 className="font-bold">Xác nhận đăng và thanh toán</h3><p className="break-words">{review.title} · {dateLabel(review.eventTime)}</p><p>Trừ {money(review.expectedFee)} từ ví để công khai sự kiện và gửi thông báo đến người dùng.</p></div>}
    {error && <p role="alert" className="text-red-700">{error}</p>}{message && <p role="status" className="text-emerald-700">{message}</p>}
    <div className="flex flex-wrap gap-3"><button disabled={busy || !review && !ready} className="rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white disabled:opacity-40">{busy ? 'Đang đăng…' : review ? uncertain ? 'Gửi lại cùng yêu cầu' : 'Xác nhận đăng và trừ phí' : 'Xem lại sự kiện'}</button>{review && !uncertain && <button type="button" disabled={busy} className={button} onClick={() => setReview(null)}>Sửa nội dung</button>}</div>
    </form></section>;
}
