import { useCallback, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import useStore from '../store/useStore';
import { shopApi } from '../api/shopApi';
import { shopRelocationApi } from '../api/shopRelocationApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { adaptShop, hasShopLocation } from '../lib/shopAdapter';
import { formatShopAddress } from '../lib/shopApplicationLocation';
import { relocationPayload, relocationStatus } from '../lib/shopRelocationRequest';
import { useApiResource } from '../lib/useApiResource';
import ApiResourceState from '../components/ApiResourceState';
import RelocationLocationPicker from '../components/RelocationLocationPicker';

const inputClass = 'mt-1 w-full rounded-xl border border-slate-300 p-3 disabled:bg-slate-100';
const sectionClass = 'space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm';
const date = value => value ? new Date(value).toLocaleString('vi-VN') : '—';

export default function ShopAddressChangeForm() {
  const location = useLocation();
  const currentUser = useStore(state => state.currentUser);
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const load = useCallback(async signal => {
    const shop = adaptShop(await shopApi.me(signal));
    const history = await shopRelocationApi.list(shop.id, { page, pageSize: 10 }, signal);
    return { shop, history };
  }, [page]);
  const resource = useApiResource(load, currentUser?.role === 'Shopper', `${currentUser?.id}:${location.key}`);
  if (!currentUser) return <Navigate to="/login" replace />;
  if (currentUser.role !== 'Shopper') return <Navigate to="/dashboard" replace />;
  return <div className="mx-auto max-w-4xl space-y-6">
    <Link to="/shop-management" className="font-semibold text-indigo-600">← Thông tin shop</Link>
    <h1 className="text-3xl font-bold">Yêu cầu đổi vị trí shop</h1>
    <p className="text-slate-600">Mỗi shop chỉ có một yêu cầu đang chờ duyệt. Bản đồ và trang shop tiếp tục hiển thị vị trí hiện tại trong lúc chờ.</p>
    {notice && <p role="status" className="rounded-xl bg-green-50 p-4 text-green-800">{notice}</p>}
    {!resource.data ? <ApiResourceState resource={resource} missing="Không tìm thấy shop của bạn." /> : <RelocationContent key={`${currentUser.id}:${resource.data.shop.id}:${page}`} {...resource.data}
      onRefresh={resource.reload} onDone={message => { setNotice(message); resource.reload(); }} onPage={setPage} />}
  </div>;
}

function RequestDetails({ request }) {
  return <div className="space-y-2 break-words text-sm text-slate-700">
    <p className="font-bold">{relocationStatus(request.status)} · Yêu cầu #{request.id}</p>
    <p>Địa chỉ tại thời điểm gửi: {formatShopAddress(request.currentAddress) || 'Chưa có địa chỉ'}</p>
    <p>Tọa độ tại thời điểm gửi: {request.currentLatitude ?? '—'}, {request.currentLongitude ?? '—'}</p>
    <p>Địa chỉ đề xuất: {request.proposedAddress}</p>
    <p>Tọa độ đề xuất: {request.proposedLatitude}, {request.proposedLongitude}</p>
    <p className="whitespace-pre-wrap">Lý do: {request.reason}</p>
    <p>Ngày gửi: {date(request.createdAt)}</p>
    {request.cancelledAt && <p>Ngày hủy: {date(request.cancelledAt)}</p>}
    {request.reviewedAt && <p>Người duyệt: {request.reviewedByName || 'Admin'} (#{request.reviewedByUserId}) · {date(request.reviewedAt)}</p>}
    {request.reviewReason && <p className="whitespace-pre-wrap">Lý do xét duyệt: {request.reviewReason}</p>}
  </div>;
}

export function RelocationContent({ shop, history, onRefresh, onDone, onPage }) {
  const [form, setForm] = useState({ proposedAddress: '', proposedLatitude: '', proposedLongitude: '', reason: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const lock = useRef(false);
  const attempt = useRef(null);
  const pending = history.pendingRequest;
  const active = () => useStore.getState().currentUser?.id === shop.ownerId && useStore.getState().currentUser?.role === 'Shopper';
  const coordinates = form.proposedLatitude !== '' && form.proposedLongitude !== '' ? [Number(form.proposedLatitude), Number(form.proposedLongitude)] : null;
  const validPosition = coordinates && Number.isFinite(coordinates[0]) && Math.abs(coordinates[0]) <= 90 && Number.isFinite(coordinates[1]) && Math.abs(coordinates[1]) <= 180;
  async function submit(event) {
    event.preventDefault();
    if (lock.current || !active()) return;
    setError('');
    try {
      if (!attempt.current) {
        const body = relocationPayload(form, crypto.randomUUID());
        if (hasShopLocation(shop) && body.proposedLatitude === shop.lat && body.proposedLongitude === shop.lng) throw new Error('Hãy chọn vị trí mới khác vị trí hiện tại.');
        attempt.current = { body, sessionEpoch: tokenStorage.epoch() };
      }
      lock.current = true; setBusy(true);
      const request = await shopRelocationApi.create(shop.id, attempt.current.body, { sessionEpoch: attempt.current.sessionEpoch });
      if (active() && tokenStorage.epoch() === attempt.current.sessionEpoch) onDone(request.status === 'PENDING' ? 'Đã gửi yêu cầu đổi vị trí. Vị trí hiện tại được giữ nguyên.' : `Yêu cầu đã được ghi nhận: ${relocationStatus(request.status)}.`);
    } catch (failure) {
      if (!active()) return;
      const status = failure.response?.status;
      if (status && status < 500 && status !== 408) { attempt.current = null; setRetrying(false); }
      else if (attempt.current) setRetrying(true);
      setError(getApiError(failure));
    } finally { lock.current = false; setBusy(false); }
  }
  async function cancel() {
    if (lock.current || !active()) return;
    lock.current = true; setBusy(true); setError('');
    const epoch = tokenStorage.epoch();
    try {
      await shopRelocationApi.cancel(shop.id, pending.id, { sessionEpoch: epoch });
      if (active() && epoch === tokenStorage.epoch()) onDone('Đã hủy yêu cầu đổi vị trí.');
    } catch (failure) { if (active()) setError(getApiError(failure)); }
    finally { lock.current = false; setBusy(false); }
  }
  return <>
    <section className={sectionClass}>
      <h2 className="text-xl font-bold">{shop.name} · Vị trí hiện tại</h2>
      <p>{formatShopAddress(shop.address) || 'Chưa có địa chỉ'}</p>
      <p>Tọa độ: {shop.lat ?? '—'}, {shop.lng ?? '—'}</p>
      <button type="button" disabled={busy} onClick={onRefresh} className="font-semibold text-indigo-600 disabled:opacity-50">Tải lại yêu cầu và thông tin shop</button>
    </section>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
    {pending ? <section className={sectionClass}>
      <h2 className="text-xl font-bold">Yêu cầu đang chờ duyệt</h2>
      <RequestDetails request={pending} />
      {confirmCancel ? <div className="space-y-3 rounded-xl bg-amber-50 p-4">
        <p>Hủy yêu cầu này? Địa chỉ và vị trí hiện tại của shop sẽ giữ nguyên.</p>
        <button type="button" disabled={busy} onClick={cancel} className="mr-4 rounded-xl bg-red-600 px-4 py-2 font-bold text-white disabled:opacity-50">{busy ? 'Đang hủy...' : 'Xác nhận hủy yêu cầu'}</button>
        <button type="button" disabled={busy} onClick={() => setConfirmCancel(false)} className="font-semibold">Quay lại</button>
      </div> : <button type="button" onClick={() => setConfirmCancel(true)} className="font-semibold text-red-700">Hủy yêu cầu</button>}
    </section> : shop.status === 'active' ? <form onSubmit={submit} className={sectionClass}>
      <h2 className="text-xl font-bold">Vị trí đề xuất</h2>
      <fieldset disabled={busy || retrying} className="space-y-4">
        <label className="block font-semibold">Địa chỉ mới *<textarea required rows={2} maxLength={500} className={inputClass} value={form.proposedAddress} onChange={event => setForm({ ...form, proposedAddress: event.target.value })} /></label>
        <p className="text-sm text-slate-600">Chạm vào bản đồ để đặt ghim, kéo ghim hoặc nhập tọa độ bên dưới. Điểm được chọn chỉ là vị trí đề xuất.</p>
        <RelocationLocationPicker position={validPosition ? coordinates : null} initialPosition={hasShopLocation(shop) ? [shop.lat, shop.lng] : null} disabled={busy || retrying}
          onPick={({ lat, lng }) => setForm(previous => ({ ...previous, proposedLatitude: String(lat), proposedLongitude: String(lng) }))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="font-semibold">Vĩ độ *<input required type="number" step="any" min={-90} max={90} className={inputClass} value={form.proposedLatitude} onChange={event => setForm({ ...form, proposedLatitude: event.target.value })} /></label>
          <label className="font-semibold">Kinh độ *<input required type="number" step="any" min={-180} max={180} className={inputClass} value={form.proposedLongitude} onChange={event => setForm({ ...form, proposedLongitude: event.target.value })} /></label>
        </div>
        <label className="block font-semibold">Lý do đổi vị trí *<textarea required rows={3} maxLength={1000} className={inputClass} value={form.reason} onChange={event => setForm({ ...form, reason: event.target.value })} /></label>
      </fieldset>
      {retrying && <p role="status" className="text-amber-800">Chưa xác định được kết quả gửi. Bạn có thể gửi lại cùng yêu cầu hoặc tải lại lịch sử để kiểm tra.</p>}
      <button disabled={busy} className="rounded-xl bg-indigo-600 px-6 py-3 font-bold text-white disabled:opacity-50">{busy ? 'Đang gửi...' : retrying ? 'Gửi lại cùng yêu cầu' : 'Gửi yêu cầu đổi vị trí'}</button>
    </form> : <p className="rounded-xl bg-amber-50 p-4">Shop cần đang hoạt động để gửi yêu cầu mới.</p>}
    <section className={sectionClass}>
      <h2 className="text-xl font-bold">Lịch sử yêu cầu</h2>
      {history.items.length ? history.items.map(request => <article className="border-t pt-4" key={request.id}><RequestDetails request={request} /></article>) : <p>Chưa có yêu cầu đổi vị trí.</p>}
      <div className="flex items-center gap-4">
        <button type="button" disabled={busy || history.page <= 1} onClick={() => onPage(history.page - 1)} className="font-semibold text-indigo-600 disabled:text-slate-400">Trang trước</button>
        <span>Trang {history.page} · {history.totalCount} yêu cầu</span>
        <button type="button" disabled={busy || history.page * history.pageSize >= history.totalCount} onClick={() => onPage(history.page + 1)} className="font-semibold text-indigo-600 disabled:text-slate-400">Trang sau</button>
      </div>
    </section>
  </>;
}
