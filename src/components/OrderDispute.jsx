import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { disputeApi } from '../api/disputeApi.js';
import { uploadImage, imageAccept } from '../api/uploadApi.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { getApiError } from '../api/axiosClient.js';
import { canDispute, buildDispute, disputeStatuses, evidenceUrl } from '../lib/dispute.js';
import { dateLabel } from '../lib/orderAdapter.js';
import { useApiResource } from '../lib/useApiResource.js';
import ApiResourceState from './ApiResourceState';
import ProductMedia from './ProductMedia';

const button = 'rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold disabled:opacity-40';
const errorText = error => error.response?.data?.message || getApiError(error);
export function DisputeEvidence({ dispute }) {
  function safe(url) { try { return evidenceUrl(url); } catch { return null; } }
  const video = safe(dispute.evidenceVideoUrl);
  return <section className="space-y-4"><p className="whitespace-pre-wrap break-words">{dispute.reason}</p>{video && <a href={video} target="_blank" rel="noreferrer" className="font-semibold text-indigo-700 underline">Mở video bằng chứng</a>}<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{(dispute.evidenceImages || []).filter(safe).map((url, index) => <a key={url} href={url} target="_blank" rel="noreferrer" aria-label={`Mở ảnh bằng chứng ${index + 1}`}><ProductMedia src={url} alt={`Bằng chứng ${index + 1}`} className="aspect-square w-full rounded-xl border object-contain" /></a>)}</div></section>;
}
export function DisputeInformation({ dispute }) {
  return <div className="space-y-4"><p className="font-semibold text-amber-800">{disputeStatuses[dispute.status] || dispute.status}</p><p className="text-sm text-slate-500">Gửi bởi {dispute.raisedByUserName} · {dateLabel(dispute.createdAt)}</p><DisputeEvidence dispute={dispute} />{dispute.adminVerdict && <div className="space-y-2 rounded-xl bg-slate-50 p-4"><h3 className="font-bold">Giải trình của admin</h3><p className="whitespace-pre-wrap break-words">{dispute.adminVerdict}</p><p className="text-sm text-slate-500">{dateLabel(dispute.resolvedAt)}</p></div>}</div>;
}
export default function OrderDispute({ order, user, onChanged, disabled, onBusyChange }) {
  const load = useCallback(async signal => {
    try { return await disputeApi.forOrder(order.id, signal); }
    catch (error) { if (error.response?.status === 404) return null; throw error; }
  }, [order.id]);
  const resource = useApiResource(load, true, `${user.id}:${order.version}`);
  return <section className="space-y-4 rounded-2xl border border-amber-200 bg-white p-6"><h2 className="text-xl font-bold">Khiếu nại đơn hàng</h2><ApiResourceState resource={resource} />
    {!resource.loading && !resource.error && (resource.data ? <><DisputeInformation dispute={resource.data} />{user.role === 'Admin' && <Link to={`/admin/disputes/${order.id}`} className="inline-block font-semibold text-indigo-700 underline">Xem và phân xử</Link>}</> : canDispute(order, user.id) && user.role !== 'Banned' ? <DisputeForm key={order.id} order={order} disabled={disabled} onBusyChange={onBusyChange} onSaved={() => { resource.reload(); onChanged(); }} /> : <p className="text-sm text-slate-500">Đơn hàng chưa có khiếu nại.{String(order.buyerId) === String(user.id) && ' Chỉ người mua được gửi trong quá trình giao hoặc tối đa 24 giờ sau khi nhận hàng.'}</p>)}
  </section>;
}
function DisputeForm({ order, onSaved, disabled, onBusyChange }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState(''), [video, setVideo] = useState('');
  const [files, setFiles] = useState([]), [previews, setPreviews] = useState([]), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const cache = useRef(new Map()), lock = useRef(false), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { const urls = files.map(file => URL.createObjectURL(file)); setPreviews(urls); return () => urls.forEach(url => URL.revokeObjectURL(url)); }, [files]);
  async function submit(event) {
    event.preventDefault(); if (lock.current || disabled) return;
    lock.current = true; setBusy(true); onBusyChange?.(true); setError(''); const epoch = tokenStorage.epoch();
    const checkSession = () => { if (!active.current || epoch !== tokenStorage.epoch()) throw new Error('Phiên đăng nhập đã thay đổi.'); };
    try {
      const body = await buildDispute(reason, video, files, { cache: cache.current, checkSession, upload: file => uploadImage(file, 'disputes', { sessionEpoch: epoch }) });
      checkSession(); await disputeApi.create(order.id, body, { sessionEpoch: epoch });
      if (active.current && epoch === tokenStorage.epoch()) onSaved();
    } catch (caught) { if (active.current && epoch === tokenStorage.epoch()) setError(errorText(caught)); }
    finally { lock.current = false; onBusyChange?.(false); if (active.current) setBusy(false); }
  }
  if (!open) return <div className="space-y-3"><p className="text-sm text-slate-600">Nếu món đồ có vấn đề, hãy gửi bằng chứng trước khi xác nhận hoàn tất đơn.{order.disputeDeadline && ` Hạn gửi: ${dateLabel(order.disputeDeadline)}.`}</p><button disabled={disabled} className={button} onClick={() => setOpen(true)}>Gửi khiếu nại</button></div>;
  return <form onSubmit={submit} className="space-y-4"><fieldset disabled={busy || disabled} className="space-y-4"><label className="grid gap-2 font-semibold">Lý do khiếu nại<textarea required maxLength={1000} rows={4} className="w-full rounded-xl border p-3 font-normal" value={reason} onChange={event => setReason(event.target.value)} /></label><label className="grid gap-2">Đường dẫn video mở hàng (HTTPS)<input type="url" maxLength={500} className="w-full rounded-xl border p-3" value={video} onChange={event => setVideo(event.target.value)} /></label><label className="grid gap-2">Ảnh bằng chứng<input type="file" multiple accept={imageAccept} onChange={event => { const next = [...(event.target.files || [])]; event.target.value = ''; if (files.length + next.length > 5) { setError('Chọn tối đa 5 ảnh.'); return; } setFiles([...files, ...next]); }} /><span className="text-sm text-slate-500">Cần video hoặc ít nhất 2 ảnh khác nhau. Tối đa 5 ảnh JPG/PNG/WebP, mỗi ảnh không quá 5 MB.</span></label><div className="grid grid-cols-3 gap-3">{files.map((file, index) => <div key={index}><img src={previews[index]} alt={`Bằng chứng chọn ${index + 1}`} className="aspect-square w-full rounded-xl object-cover" /><button type="button" className="text-sm text-red-700 underline" onClick={() => setFiles(files.filter((_, i) => i !== index))}>Bỏ ảnh</button></div>)}</div></fieldset>{error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}<div className="flex gap-3"><button disabled={busy || disabled} className="rounded-xl bg-amber-600 px-5 py-3 font-bold text-white disabled:opacity-40">{busy ? 'Đang tải bằng chứng và gửi…' : 'Xác nhận gửi khiếu nại'}</button><button type="button" disabled={busy || disabled} onClick={() => setOpen(false)} className={button}>Đóng form</button></div></form>;
}
