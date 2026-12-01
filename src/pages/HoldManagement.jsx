import PickupDepositPayment from '../components/PickupDepositPayment';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { pickupApi } from '../api/pickupApi.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { useApiResource } from '../lib/useApiResource.js';
import { monotonicNow, pickupActions, pickupCanUse, pickupDate, pickupDirections, pickupError, pickupErrorCode, pickupId, pickupMutation, pickupPath, pickupReasons, pickupStatuses } from '../lib/pickup.js';
import { money } from '../lib/orderAdapter.js';
import ApiResourceState from '../components/ApiResourceState';
import PickupCode from '../components/PickupCode';

const button = 'rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold disabled:opacity-40';
const primary = 'rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:opacity-40';
function useTick() { const [now, setNow] = useState(monotonicNow); useEffect(() => { const timer = setInterval(() => setNow(monotonicNow()), 1000); return () => clearInterval(timer); }, []); return now; }
export default function HoldManagement() {
  const user = useStore(s => s.currentUser), location = useLocation(), [search] = useSearchParams(), params = useParams();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (!pickupCanUse(user)) return <p role="alert">Tài khoản không có quyền quản lý lượt giữ tại shop.</p>;
  const rawId = params.id ?? search.get('reservationId'), id = pickupId(rawId);
  if (rawId !== null && rawId !== undefined && !id) return <p role="alert">Mã lượt giữ không hợp lệ. <Link to="/holds">Về danh sách</Link></p>;
  return id ? <PickupDetail key={`${user.id}:${id}:${tokenStorage.epoch()}`} id={id} user={user} /> : <PickupList key={`${user.id}:${tokenStorage.epoch()}`} user={user} />;
}
function PickupList({ user }) {
  const [search, setSearch] = useSearchParams(), now = useTick();
  const view = user.role === 'Shopper' && search.get('view') !== 'mine' ? 'shop' : 'mine';
  const status = Object.hasOwn(pickupStatuses, search.get('status')) ? search.get('status') : '';
  const rawPage = Number(search.get('page') || 1), page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 1000000 ? rawPage : 1;
  const load = useCallback(signal => pickupApi.list(view, { page, pageSize: 12, ...(status ? { status } : {}) }, signal), [view, page, status]);
  const resource = useApiResource(load, true, `${user.id}:${tokenStorage.epoch()}`);
  const change = patch => setSearch({ view, ...(status ? { status } : {}), page: '1', ...patch });
  return <main className="mx-auto max-w-5xl space-y-5 pb-8"><h1 className="text-3xl font-bold">Giữ đồ tại shop</h1><p>Chờ shop duyệt trước khi ghé. Không thu cọc; bạn xem món và thanh toán tại quầy khi nhận. Lượt mới giữ món ngay trong hạn shop phản hồi; shop cần đủ ví phí.</p>
    <div className="flex flex-wrap items-center gap-3"><button className={button} aria-pressed={view === 'mine'} onClick={() => change({ view: 'mine' })}>Lượt giữ của tôi</button>{user.role === 'Shopper' && <button className={button} aria-pressed={view === 'shop'} onClick={() => change({ view: 'shop' })}>Khách giữ tại shop</button>}
      <label>Trạng thái <select className="rounded-xl border bg-white p-2" value={status} onChange={e => change({ status: e.target.value })}><option value="">Tất cả</option>{Object.entries(pickupStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><button className={button} onClick={resource.reload}>Tải lại danh sách</button></div>
    <ApiResourceState resource={resource} />
    {resource.data && <><p>{resource.data.totalItems} lượt giữ</p>{!resource.data.items.length && <p className="rounded-xl bg-white p-5">Chưa có lượt giữ phù hợp. <Link className="text-indigo-700 underline" to="/">Khám phá sản phẩm</Link></p>}
      <div className="grid gap-4 md:grid-cols-2">{resource.data.items.map(row => <article key={row.id} className="space-y-2 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold"><Link to={pickupPath(row.id)}>{row.productTitle}</Link></h2><p className="font-semibold text-indigo-700">{pickupStatuses[row.status] || row.status}</p><p>{money(row.price)} · Lượt #{row.id}</p>{view === 'shop' && <p>Khách: {row.contactName}</p>}<p>Hẹn: {pickupDate(row.scheduledAt)}</p>{row.status === 'PENDING' && <p>Shop phản hồi trước {pickupDate(row.responseDeadline)}</p>}{row.expiresAt && <p>Hạn giữ: {pickupDate(row.expiresAt)}</p>}{pickupActions(row, user, now).expired && <p className="text-amber-800">Đã đến hạn, hãy tải lại để cập nhật trạng thái.</p>}<Link className="inline-block font-semibold text-indigo-700 underline" to={pickupPath(row.id)}>Xem lượt giữ</Link></article>)}</div>
      <div className="flex items-center gap-3"><button className={button} disabled={page <= 1} onClick={() => change({ page: String(page - 1) })}>Trang trước</button><span>Trang {page}</span><button className={button} disabled={page >= resource.data.totalPages} onClick={() => change({ page: String(page + 1) })}>Trang sau</button></div></>}
  </main>;
}
function PickupDetail({ id, user }) {
  const epoch = tokenStorage.epoch(), load = useCallback(signal => pickupApi.detail(id, signal), [id]);
  const resource = useApiResource(load, true, `${user.id}:${epoch}`);
  const current = resource.data, refresh = resource.reload;
  useEffect(() => {
    if (!current || !['PENDING', 'ACCEPTED'].includes(current.status)) return;
    const controller = new AbortController(); let timer;
    async function poll() {
      try { const next = await pickupApi.detail(id, controller.signal); if (!controller.signal.aborted && epoch === tokenStorage.epoch() && next.version !== current.version) { refresh(); return; } }
      catch { /* Keep the current view and offer explicit reload during a temporary outage. */ }
      if (!controller.signal.aborted && epoch === tokenStorage.epoch()) timer = setTimeout(poll, 5000);
    }
    timer = setTimeout(poll, 5000);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [id, epoch, current, refresh]);
  if (!resource.data) return <div className="space-y-4"><Link to="/holds" className="text-indigo-700">← Danh sách lượt giữ</Link><ApiResourceState resource={resource} missing="Lượt giữ không tồn tại hoặc không thuộc bạn/shop của bạn." /></div>;
  return <PickupDetailBody key={`${resource.data.version}:${resource.data.depositStatus}:${resource.data.depositReviewRequired}`} initial={resource.data} user={user} epoch={epoch} reload={resource.reload} />;
}
export function PickupDetailBody({ initial, user, epoch, reload }) {
  const [row, setRow] = useState(initial), [action, setAction] = useState(null), [review, setReview] = useState(null), [reason, setReason] = useState(''), [code, setCode] = useState(''), [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [needsReload, setNeedsReload] = useState(false), [uncertain, setUncertain] = useState(false), [lockedUntil, setLockedUntil] = useState(0);
  const lock = useRef(false), active = useRef(true), now = useTick();
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const valid = () => active.current && tokenStorage.epoch() === epoch;
  const actions = pickupActions(row, user, now), lockedSeconds = Math.max(0, Math.ceil((lockedUntil - now) / 1000)), directions = pickupDirections(row);
  function open(kind) { setAction({ kind, version: row.version }); setReview(null); setReason(''); setCode(''); setConfirmed(false); setError(''); setUncertain(false); }
  function prepare(event) {
    event.preventDefault(); if (busy || needsReload || (action.kind === 'verify' && lockedSeconds)) return;
    try { setReview(pickupMutation({ ...row, version: action.version }, action.kind, { reason, code, confirmed })); setError(''); }
    catch (caught) { setError(caught.message); }
  }
  async function mutate() {
    if (lock.current || !review || needsReload) return;
    const kind = action.kind;
    if (!actions[{ accept: 'canAccept', reject: 'canReject', cancel: 'canCancel', verify: 'canVerify', complete: 'canComplete' }[kind]] || (kind === 'verify' && lockedSeconds)) { setError('Lượt giữ đã đến hạn hoặc không còn cho phép thao tác. Hãy tải lại.'); return; }
    lock.current = true; setBusy(true); setError('');
    try {
      const updated = await pickupApi[kind](row.id, review, { sessionEpoch: epoch });
      if (valid()) { setRow(updated); setAction(null); setReview(null); setCode(''); setReason(''); setConfirmed(false); setUncertain(false); setLockedUntil(0); }
    } catch (caught) {
      if (valid()) {
        setError(pickupError(caught)); setUncertain(!caught.response);
        const failure = pickupErrorCode(caught), detail = caught.response?.data?.data;
        if (['INVALID_PICKUP_CODE', 'PICKUP_CODE_LOCKED'].includes(failure)) {
          if (detail?.version) { setRow(r => ({ ...r, version: detail.version })); setAction(a => ({ ...a, version: detail.version })); }
          if (failure === 'PICKUP_CODE_LOCKED') setLockedUntil(monotonicNow() + Math.max(1, Number(detail?.retryAfterSeconds) || Number(caught.response?.headers?.['retry-after']) || 900) * 1000);
          setCode(''); setReview(null);
        } else if (caught.response?.status === 409 || caught.response?.status === 403 || caught.response?.status === 404) { setNeedsReload(true); setCode(''); setReview(null); }
      }
    } finally { lock.current = false; if (valid()) setBusy(false); }
  }
  return <main className="mx-auto max-w-3xl space-y-5 pb-8"><Link to={`/holds?view=${actions.buyer ? 'mine' : 'shop'}`} className="font-semibold text-indigo-700">← Danh sách lượt giữ</Link>
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold">Lượt giữ #{row.id}</h1><button className={button} disabled={busy} onClick={reload}>Tải lại trạng thái</button></div>
    <section className="space-y-3 rounded-2xl border bg-white p-5"><p className="font-bold text-indigo-700">{pickupStatuses[row.status] || row.status}</p><h2 className="text-2xl font-bold">{row.productTitle}</h2><p className="text-xl font-bold">{money(row.price)}</p><p>Giá đã gồm phí dịch vụ 2,5%. Phí ship: 0đ.</p><p>Cọc theo thỏa thuận: {money(row.depositAmount)} · Trả tại shop: {money(row.amountAtStore)}</p>{row.depositRequired && <p role="status" className="rounded-xl bg-amber-50 p-3">Lượt giữ yêu cầu cọc 20%. Chỉ giao hàng khi BE xác nhận đủ cọc; khách trả phần còn lại tại quầy. Hủy trước nhận hoặc không đến được hoàn toàn bộ cọc đã thu.</p>}<Link className="text-indigo-700 underline" to={`/product/${row.productId}`}>Xem sản phẩm hiện tại</Link>
      <dl className="grid gap-3 sm:grid-cols-2"><div><dt>Giờ hẹn (Việt Nam)</dt><dd className="font-semibold">{pickupDate(row.scheduledAt)}</dd></div><div><dt>{row.status === 'PENDING' ? 'Hạn shop phản hồi' : 'Hạn đến nhận'}</dt><dd className="font-semibold">{pickupDate(row.status === 'PENDING' ? row.responseDeadline : row.expiresAt)}</dd></div><div><dt>Liên hệ</dt><dd className="break-words">{row.contactName} · {row.contactPhone}</dd></div><div><dt>Đã tạo</dt><dd>{pickupDate(row.createdAt)}</dd></div></dl>
      {row.buyerNote && <p className="whitespace-pre-wrap break-words">Ghi chú: {row.buyerNote}</p>}{row.closeReason && <p className="whitespace-pre-wrap break-words">Kết quả: {pickupReasons[row.closeReason] || row.closeReason}</p>}{row.status === 'PENDING' && <p className="rounded-xl bg-amber-50 p-3">{row.locksOnRequest ? 'Món đã được giữ tạm trong hạn phản hồi. Hãy chờ shop duyệt trước khi ghé.' : 'Yêu cầu cũ chưa khóa món. Hãy chờ shop duyệt trước khi ghé.'}</p>}</section>
    {row.depositRequired && <PickupDepositPayment key={`${row.id}:${row.depositStatus}:${epoch}`} row={row} buyer={actions.buyer} onChanged={reload} />}
    {actions.seller && row.locksOnRequest && !row.depositRequired && <p className="rounded-xl border bg-indigo-50 p-4">Phí dịch vụ: {money(row.commissionFee)} · {({HELD:'Đang giữ',CHARGED:'Đã thu',RELEASED:'Đã trả khoản giữ',FREE:'Không có phí'})[row.feeStatus] || 'Cần đối soát'}. <Link className="underline" to="/cod-fee-wallet">Xem ví phí</Link></p>}
    <section className="space-y-3 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">Địa điểm nhận</h2><Link to={`/shop/${row.storeId}`} className="font-semibold text-indigo-700 underline">{row.storeName || `Xem shop #${row.storeId}`}</Link>{row.storeAddress ? <p className="break-words">{row.storeAddress}</p> : <p>Địa chỉ nhận sẽ được chốt khi shop duyệt.</p>}{directions && !row.storeLocationChanged && <a href={directions} target="_blank" rel="noopener noreferrer" className="inline-block rounded-xl border px-4 py-2 font-semibold">Chỉ đường đến điểm nhận</a>}{row.storeLocationChanged && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-900">{row.status === 'ACCEPTED' ? 'Shop đã thay đổi địa điểm. Địa chỉ trên là địa chỉ lúc duyệt; hãy liên hệ shop, hủy và tạo lượt giữ mới trước khi ghé.' : 'Shop hiện ở địa điểm khác. Địa chỉ trên được lưu theo lượt giữ này.'}</p>}</section>
    {actions.expired && <p role="status" className="rounded-xl bg-amber-50 p-4">Đã đến hạn. Hãy tải lại để kiểm tra trạng thái mới nhất.</p>}
    {row.pickupCodeVerifiedAt && <section className="space-y-2 rounded-xl border bg-emerald-50 p-4"><h2 className="font-bold">Đã kiểm tra mã nhận</h2><p>Shop kiểm tra mã lúc {pickupDate(row.pickupCodeVerifiedAt)}. Đây là xác minh quyền nhận lượt giữ, không phải xác minh CCCD.</p>{row.status === 'ACCEPTED' && <p>Chưa xác nhận thu tiền và giao món. Khách kiểm tra món, đồng ý nhận rồi trả {money(row.amountAtStore)} tại quầy; vẫn có thể hủy trước nhận theo chính sách.</p>}</section>}
    {actions.canCode && <PickupCode key={`${row.version}:${!!action}`} id={row.id} epoch={epoch} disabled={busy || !!action} />}
    {lockedSeconds > 0 && <p role="status" className="rounded-xl bg-amber-50 p-4">Tạm khóa thử mã. Có thể thử lại sau {Math.ceil(lockedSeconds / 60)} phút (khoảng {lockedSeconds} giây).</p>}
    <div className="flex flex-wrap gap-3">{actions.canAccept && <button className={primary} disabled={busy || !!action || needsReload} onClick={() => open('accept')}>Duyệt giữ món</button>}{actions.canReject && <button className={button} disabled={busy || !!action || needsReload} onClick={() => open('reject')}>Từ chối yêu cầu</button>}{actions.canVerify && <button className={primary} disabled={busy || !!action || needsReload || lockedSeconds > 0} onClick={() => open('verify')}>Kiểm tra mã nhận</button>}{actions.canComplete && <button className={primary} disabled={busy || !!action || needsReload} onClick={() => open('complete')}>Xác nhận đã thu đủ tiền và giao món</button>}{actions.canCancel && <button className={button} disabled={busy || !!action || needsReload} onClick={() => open('cancel')}>Hủy lượt giữ</button>}</div>
    {action && <section aria-label="Thao tác lượt giữ" className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50 p-5"><h2 className="text-xl font-bold">{{ accept: 'Duyệt yêu cầu giữ', reject: 'Từ chối yêu cầu', cancel: 'Hủy lượt giữ', verify: 'Kiểm tra mã nhận', complete: 'Xác nhận thu tiền và giao món' }[action.kind]}</h2>
      {!review ? <form onSubmit={prepare} className="space-y-4"><fieldset disabled={busy || needsReload || (action.kind === 'verify' && lockedSeconds > 0)} className="space-y-4">{['reject', 'cancel'].includes(action.kind) && <label className="grid gap-1">Lý do<textarea autoFocus required rows={3} maxLength={500} className="w-full rounded-xl border bg-white p-3" value={reason} onChange={e => setReason(e.target.value)} /></label>}
        {action.kind === 'accept' && <p>Shop đồng ý giữ {row.productTitle} với giá {money(row.price)} cho khách đến lúc {pickupDate(row.scheduledAt)}. Địa chỉ shop hiện công khai sẽ được dùng làm điểm nhận.</p>}
        {action.kind === 'verify' && <><p>Mã chỉ xác minh quyền nhận lượt giữ. Bước này chưa xác nhận thu tiền, giao hàng hoặc tất toán.</p><label className="grid gap-1">Mã nhận 6 chữ số<input autoFocus required type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="off" className="w-full rounded-xl border bg-white p-3 text-2xl tracking-widest" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} /></label></>}
        {action.kind === 'complete' && <><p>Đã kiểm tra mã lúc {pickupDate(row.pickupCodeVerifiedAt)}. Cho khách kiểm tra món và đồng ý nhận trước khi thu tiền.</p><p>Phần khách trả tại quầy: <strong>{money(row.amountAtStore)}</strong>. Shop kiểm tra tiền thực nhận; hệ thống không tự xác minh tiền mặt/chuyển khoản trực tiếp.</p><label className="flex items-start gap-3"><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /><span>Tôi đã nhận đủ {money(row.amountAtStore)} tại quầy và giao đúng món cho khách.</span></label></>}
        <button className={primary}>Kiểm tra và tiếp tục</button></fieldset></form> : <div className="space-y-3"><p>{action.kind === 'complete' ? `Xác nhận đã giao ${row.productTitle}, nhận đủ ${money(row.amountAtStore)} tại quầy và hoàn tất lượt giữ?` : action.kind === 'verify' ? 'Kiểm tra mã nhận trước thanh toán? Mã đúng chỉ ghi nhận quyền nhận lượt giữ, chưa hoàn tất hoặc thu phí.' : action.kind === 'accept' ? 'Món sẽ được khóa cho khách; các yêu cầu chờ khác cùng món sẽ được hủy.' : `Xác nhận ${action.kind === 'reject' ? 'từ chối' : 'hủy'}? ${review.reason}`}</p>{uncertain && <p>Chưa xác định kết quả. Bạn có thể gửi lại đúng thao tác này hoặc tải lại trạng thái.</p>}<button className={primary} type="button" disabled={busy || needsReload || actions.expired || (action.kind === 'verify' && lockedSeconds > 0)} onClick={mutate}>{busy ? 'Đang xử lý…' : uncertain ? 'Gửi lại cùng thao tác' : 'Xác nhận thao tác'}</button></div>}
      <button type="button" disabled={busy} className={button} onClick={() => { setAction(null); setReview(null); setCode(''); setReason(''); setConfirmed(false); }}>Quay lại</button></section>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}{needsReload && <button type="button" className={button} disabled={busy} onClick={reload}>Tải phiên bản mới nhất</button>}
  </main>;
}
