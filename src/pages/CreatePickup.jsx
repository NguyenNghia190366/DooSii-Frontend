import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { productApi } from '../api/productApi.js';
import { pickupApi } from '../api/pickupApi.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { adaptApiProduct } from '../lib/productAdapter.js';
import { pickupCanUse, pickupCreatePayload, pickupDate, pickupError, pickupErrorCode, pickupId, pickupNow, pickupPath, pickupQuoteAgreement, pickupClock, vietnamInput } from '../lib/pickup.js';
import { useApiResource } from '../lib/useApiResource.js';
import { money } from '../lib/orderAdapter.js';
import ApiResourceState from '../components/ApiResourceState';

const input = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2';
export default function CreatePickup() {
  const user = useStore(s => s.currentUser), location = useLocation(), { productId } = useParams();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (!pickupCanUse(user)) return <p role="alert">Tài khoản không có quyền giữ đồ tại shop.</p>;
  if (!pickupId(productId)) return <p role="alert">Sản phẩm không hợp lệ.</p>;
  return <PickupRequestForm key={`${user.id}:${productId}:${tokenStorage.epoch()}`} user={user} id={Number(productId)} />;
}
function PickupRequestForm({ user, id }) {
  const navigate = useNavigate(), epoch = tokenStorage.epoch(), active = useRef(true), lock = useRef(false), intent = useRef(null);
  const [values, setValues] = useState({ contactName: user.fullname || '', contactPhone: '', scheduledAt: '', buyerNote: '' });
  const [review, setReview] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const load = useCallback(async signal => {
    const [raw, quote] = await Promise.all([productApi.detail(id, signal), pickupApi.quote(id, signal)]);
    const product = adaptApiProduct(raw);
    return { product, quote: pickupQuoteAgreement(quote, product), clock: pickupClock(quote.serverTime) };
  }, [id]);
  const resource = useApiResource(load, true, `${user.id}:${epoch}`), product = resource.data?.product;
  useEffect(() => {
    if (resource.data) setValues(previous => previous.scheduledAt ? previous : { ...previous, scheduledAt: vietnamInput(Math.ceil((pickupNow(resource.data.clock) + 2 * 3600000) / 60000) * 60000) });
  }, [resource.data]);
  const valid = () => active.current && epoch === tokenStorage.epoch();
  const available = product && product.status === 'AVAILABLE' && product.isPublished && Number(product.sellerId) !== Number(user.id);
  function prepare(event) {
    event.preventDefault(); if (busy || !available) return;
    try {
      const quote = pickupQuoteAgreement(resource.data.quote, product);
      const draft = { ...pickupCreatePayload(product, values, resource.data.clock, '11111111-1111-4111-8111-111111111111'), quoteVersion: quote.quoteVersion };
      const signature = JSON.stringify({ ...draft, clientRequestId: undefined });
      if (intent.current?.signature !== signature) intent.current = { signature, id: crypto.randomUUID() };
      setReview({ payload: { ...draft, clientRequestId: intent.current.id }, title: product.name, price: quote.price, shop: quote.storeName, quote });
      setError(''); setUncertain(false);
    } catch (caught) { setError(caught.message); }
  }
  async function submit() {
    if (lock.current || !review) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const result = await pickupApi.create(review.payload, { sessionEpoch: epoch });
      if (valid()) navigate(pickupPath(result.id), { replace: true });
    } catch (caught) {
      if (valid()) {
        setError(pickupError(caught)); setUncertain(!caught.response);
        if (caught.response && !['IDEMPOTENCY_CONFLICT'].includes(pickupErrorCode(caught))) setReview(null);
      }
    } finally { lock.current = false; if (valid()) setBusy(false); }
  }
  return <main className="mx-auto max-w-2xl space-y-5 pb-8">
    <Link className="font-semibold text-indigo-700" to={`/product/${id}`}>← Về sản phẩm</Link><h1 className="text-3xl font-bold">Giữ để ghé shop</h1>
    <p>Món được giữ tạm khi gửi yêu cầu thành công. Hãy chờ shop duyệt trước khi ghé; hạn nhận là giờ hẹn cộng 30 phút.</p>
    <ApiResourceState resource={resource} missing="Sản phẩm không còn công khai hoặc bạn không thể gửi yêu cầu." />
    {product && <section className="space-y-2 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">{product.name}</h2><p className="font-bold text-indigo-700">{money(product.price)}</p><p>{product.shop?.name}</p>{product.shop?.address && <p>{product.shop.address}</p>}</section>}
    {resource.data?.quote && <PickupAgreement quote={resource.data.quote} />}
    {product && !available && <p role="alert">{Number(product.sellerId) === Number(user.id) ? 'Bạn không thể giữ sản phẩm của mình.' : 'Món này đang được giữ, đã bán hoặc ngừng công khai.'}</p>}
    {available && <form className="space-y-4 rounded-2xl border bg-white p-5" onSubmit={prepare}><fieldset disabled={busy || !!review} className="space-y-4 disabled:opacity-60">
      <label className="grid gap-1">Họ tên liên hệ<input required maxLength={256} autoComplete="name" className={input} value={values.contactName} onChange={e => setValues(v => ({ ...v, contactName: e.target.value }))} /></label>
      <label className="grid gap-1">Số điện thoại liên hệ<input required type="tel" maxLength={20} autoComplete="tel" className={input} value={values.contactPhone} onChange={e => setValues(v => ({ ...v, contactPhone: e.target.value }))} /></label>
      <label className="grid gap-1">Giờ đến shop (giờ Việt Nam, UTC+7)<input required type="datetime-local" className={`${input} min-w-0`} value={values.scheduledAt} onChange={e => setValues(v => ({ ...v, scheduledAt: e.target.value }))} /></label>
      <p className="text-sm text-slate-600">Chọn giờ từ 30 phút đến 24 giờ tới, phù hợp giờ mở cửa shop. Shop phản hồi trong tối đa 2 giờ hoặc trước giờ hẹn. Tối đa 3 lượt giữ đang hiệu lực.</p>
      <label className="grid gap-1">Ghi chú cho shop (tùy chọn)<textarea rows={3} maxLength={500} className={input} value={values.buyerNote} onChange={e => setValues(v => ({ ...v, buyerNote: e.target.value }))} /></label><button className="rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white">Xem lại yêu cầu</button>
    </fieldset></form>}
    {review && <section aria-label="Xác nhận yêu cầu giữ" className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-5"><h2 className="text-xl font-bold">Kiểm tra trước khi gửi</h2><p>{review.title} · {money(review.price)}</p><p>{review.shop} · {review.quote.storeAddress}</p><p>Hẹn đến: {pickupDate(review.payload.scheduledAt)} (giờ Việt Nam)</p><p>{review.payload.contactName} · {review.payload.contactPhone}</p><PickupAgreement quote={review.quote} />
      {uncertain && <p role="status">Chưa xác định yêu cầu đã được nhận hay chưa. Có thể gửi lại cùng yêu cầu hoặc kiểm tra danh sách trước.</p>}
      <div className="flex flex-wrap gap-3"><button type="button" disabled={busy} className="rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:opacity-50" onClick={submit}>{busy ? 'Đang gửi…' : uncertain ? 'Gửi lại cùng yêu cầu' : 'Xác nhận gửi yêu cầu'}</button><button type="button" disabled={busy} className="rounded-xl border bg-white px-4 py-3" onClick={() => setReview(null)}>Quay lại sửa</button></div></section>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
    <div className="flex flex-wrap gap-4"><button type="button" disabled={busy || !!review} onClick={resource.reload} className="font-semibold text-indigo-700 disabled:opacity-50">Tải lại thông tin</button><Link to="/holds?view=mine" className="font-semibold text-indigo-700">Lượt giữ của tôi</Link></div>
  </main>;
}
export function PickupAgreement({ quote }) {
  return <div className="space-y-2 rounded-xl border bg-white p-4"><p>Tổng giá món: <strong>{money(quote.price)}</strong> (đã gồm phí dịch vụ 2,5%). Phí ship: 0đ.</p>
    <p>Cọc {quote.depositRequired ? '20%' : 'không yêu cầu'}: <strong>{money(quote.depositAmount)}</strong></p><p>Trả tại shop: <strong>{money(quote.amountAtStore)}</strong></p>
    {quote.depositRequired ? <><p>Tiền cọc là một phần giá món. Chính sách: hoàn toàn bộ cọc khi hủy trước nhận hoặc không đến; không phạt mất cọc.</p><p role="status" className="text-amber-900">Sau khi shop duyệt, bạn có 15 phút thanh toán cọc qua PayOS. Chỉ đến nhận sau khi BE xác nhận cọc; chưa thu tiền khi gửi yêu cầu.</p></> : <p>Thanh toán toàn bộ tại quầy khi xem và nhận món. Shop cần đủ ví phí; khách không nạp thay.</p>}</div>;
}
