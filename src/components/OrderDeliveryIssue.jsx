import { useCallback, useEffect, useRef, useState } from 'react';
import { deliveryIssueApi } from '../api/deliveryIssueApi';
import { getApiError } from '../api/axiosClient';
import { tokenStorage } from '../api/tokenStorage';
import { useApiResource } from '../lib/useApiResource';
import { dateLabel } from '../lib/orderAdapter';
import { safeHttpsUrl } from '../lib/safeUrl';

const labels = { FAILED: 'Giao thất bại · chờ xử lý', RETRYING: 'Đang thử giao lại', RETURNING: 'Hàng đang hoàn về', RETURNED: 'Người bán đã nhận hàng hoàn', DELIVERED: 'Đã ghi nhận giao thành công' };
const eventLabels = { fail: 'Người bán báo giao thất bại', retry: 'Người bán ghi nhận giao lại', return: 'Người bán ghi nhận hoàn hàng về', receive: 'Người bán xác nhận đã nhận lại hàng', delivered: 'Người bán xác nhận giao thành công' };
export default function OrderDeliveryIssue({ order, user, onStatus, onChanged }) {
  const enabled = order.paymentMethod === 'COD';
  const load = useCallback(signal => deliveryIssueApi.get(order.id, signal), [order.id]);
  const resource = useApiResource(load, enabled, user.id);
  const [action, setAction] = useState(''); const [note, setNote] = useState(''); const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const pending = useRef(false);
  const issue = resource.data;
  useEffect(() => { onStatus({ ready: !enabled || (!resource.loading && !resource.error), status: issue?.status || null }); }, [enabled, resource.loading, resource.error, issue?.status, onStatus]);
  if (!enabled) return null;
  const seller = String(user.id) === String(order.sellerId) && user.role !== 'Banned';
  const canFail = seller && order.status === 'COD_IN_TRANSIT' && (!issue || issue.status === 'RETRYING') && !resource.loading && !resource.error;
  async function submit(event) {
    event.preventDefault(); if (pending.current) return;
    const trimmedUrl = url.trim();
    const validatedUrl = trimmedUrl ? safeHttpsUrl(trimmedUrl) : '';
    if (trimmedUrl && !validatedUrl) {
      setError('Liên kết bằng chứng phải là URL https:// hợp lệ (tối đa 500 ký tự).');
      return;
    }
    pending.current = true; setBusy(true); setError(''); const epoch = tokenStorage.epoch();
    try {
      await deliveryIssueApi.change(order.id, action, { note, evidenceUrl: validatedUrl, version: issue?.version || order.version }, { sessionEpoch: epoch });
      if (epoch === tokenStorage.epoch()) { setAction(''); setNote(''); setUrl(''); resource.reload(); onChanged(); }
    } catch (e) { if (epoch === tokenStorage.epoch()) setError(getApiError(e)); }
    finally { pending.current = false; setBusy(false); }
  }
  const safeIssueEvidenceUrl = safeHttpsUrl(issue?.evidenceUrl);
  return <section className="space-y-3 rounded-2xl border bg-white p-6"><h2 className="text-xl font-bold">Giao thất bại và hoàn hàng</h2>
    {resource.loading && <p>Đang tải thông tin vận chuyển…</p>}{resource.error && <p role="alert">Không thể tải thông tin vận chuyển. <button className="underline" onClick={resource.reload}>Thử lại</button></p>}
    {!resource.loading && !resource.error && !issue && <p>Chưa ghi nhận lần giao thất bại.</p>}
    {issue && <><p className="font-semibold">{labels[issue.status] || issue.status}</p><p>Lý do gần nhất: {issue.reason}</p><p className="text-sm text-slate-600">Thông tin do người bán ghi nhận, chưa được đơn vị vận chuyển tự xác minh.</p>{safeIssueEvidenceUrl && <a className="text-indigo-700 underline" target="_blank" rel="noopener noreferrer" href={safeIssueEvidenceUrl}>Xem bằng chứng gần nhất</a>}<details><summary>Lịch sử vận chuyển</summary><ul>{issue.events.map((e, index) => { const safeEventUrl = safeHttpsUrl(e.evidenceUrl); return <li key={`${e.action}-${index}`}>{dateLabel(e.createdAt)} · {eventLabels[e.action] || e.action}{e.note ? ` · ${e.note}` : ''}{safeEventUrl && <> · <a href={safeEventUrl} target="_blank" rel="noopener noreferrer" className="underline">Bằng chứng</a></>}</li>; })}</ul></details></>}
    <div className="flex flex-wrap gap-2">{canFail && <button type="button" className="rounded-xl border px-4 py-2" onClick={() => setAction('fail')}>Báo giao thất bại</button>}{seller && issue?.status === 'FAILED' && <><button type="button" className="rounded-xl border px-4 py-2" onClick={() => setAction('retry')}>Thử giao lại</button><button type="button" className="rounded-xl border px-4 py-2" onClick={() => setAction('return')}>Chuyển hoàn về</button></>}{seller && issue?.status === 'RETURNING' && <button type="button" className="rounded-xl border px-4 py-2" onClick={() => setAction('receive')}>Đã nhận lại hàng hoàn</button>}</div>
    {action && <form onSubmit={submit} className="space-y-3 rounded-xl bg-slate-50 p-4"><h3 className="font-semibold">{{ fail: 'Báo giao thất bại', retry: 'Thử giao lại', return: 'Chuyển hoàn về', receive: 'Xác nhận đã nhận lại hàng' }[action]}</h3>
      {action === 'fail' && <><label className="block">Lý do *<textarea className="w-full rounded-xl border p-2" required maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></label><label className="block">Liên kết bằng chứng HTTPS (không bắt buộc)<input className="w-full rounded-xl border p-2" type="url" maxLength={500} value={url} onChange={e => setUrl(e.target.value)} /></label><p>Chỉ ghi nhận thông tin từ người bán; không tự động kết luận người mua bom hàng.</p></>}
      {action === 'retry' && <p>Chỉ xác nhận khi đã thống nhất thử giao lại. Đơn vẫn được giữ cho người mua.</p>}
      {action === 'return' && <p>Hàng đang hoàn về; món vẫn được giữ và chưa mở bán.</p>}
      {action === 'receive' && <p>Chỉ xác nhận khi đã nhận lại hàng. Đơn sẽ kết thúc giao không thành công; sản phẩm shop hoặc bài PASS sẽ được ẩn để người bán kiểm tra trước khi đăng lại.</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}<div className="flex gap-2"><button disabled={busy} className="rounded-xl bg-indigo-700 px-4 py-2 text-white">{busy ? 'Đang lưu…' : 'Xác nhận'}</button><button type="button" disabled={busy} className="rounded-xl border px-4 py-2" onClick={() => { setAction(''); setError(''); }}>Hủy</button></div></form>}
  </section>;
}
