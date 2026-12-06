import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { orderApi } from '../api/orderApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { checkoutRequest, passCodCheckoutRequest, money } from '../lib/orderAdapter';
import { useApiResource } from '../lib/useApiResource';
import ApiResourceState from '../components/ApiResourceState';
import ProductMedia from '../components/ProductMedia';
import { shippingSettingsApi } from '../api/shippingSettingsApi';
import { isPositiveIntId } from '../lib/safeUrl';

const inputClass = 'mt-2 w-full rounded-xl border px-4 py-3';
export default function ApiCheckout({ pass = false }) {
  const user = useStore(state => state.currentUser);
  const { productId, postId } = useParams(), id = pass ? postId : productId;
  if (!user) return <Navigate to="/login" replace state={{ from: pass && isPositiveIntId(id) ? `/community/posts/${id}` : '/dashboard' }} />;
  if (!isPositiveIntId(id)) return <div className="mx-auto max-w-3xl space-y-4 py-8"><Link to={pass ? '/community' : '/discover'} className="font-semibold text-indigo-600">Quay lại</Link><p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-900">Mã sản phẩm không hợp lệ.</p></div>;
  return <CheckoutForm key={`${user.id}-${id}-${pass}`} user={user} id={id} pass={pass} />;
}
function CheckoutForm({ user, id, pass }) {
  const navigate = useNavigate();
  const [receiver, setReceiver] = useState({ name: user.fullname || '', phone: '', address: '', provinceCode: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState(pass ? 'COD' : 'PAYOS');
  const [shippingOptionCode, setShippingOptionCode] = useState('');
  const [passAddress, setPassAddress] = useState('');
  useEffect(() => { const timer = setTimeout(() => setPassAddress(pass ? receiver.address.trim() : ''), 400); return () => clearTimeout(timer); }, [pass, receiver.address]);
  const pending = useRef(false);
  const mounted = useRef(true);
  const requestId = useRef(crypto.randomUUID());
  const requestKey = useRef('');
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const load = useCallback(signal => pass ? orderApi.quotePassCod(id, signal, receiver.provinceCode, passAddress) : orderApi.quote(id, signal, receiver.provinceCode, shippingOptionCode), [id, pass, receiver.provinceCode, shippingOptionCode, passAddress]);
  const resource = useApiResource(load, true, user.id);
  const provinceLoad = useCallback(signal => shippingSettingsApi.provinces(signal), []);
  const provinces = useApiResource(provinceLoad);
  async function submit(event) {
    event.preventDefault();
    if (pending.current || !resource.data || (!resource.data.shippingReady || resource.data.receiverProvinceCode !== receiver.provinceCode || (pass && resource.data.receiverAddress !== receiver.address.trim()))) return;
    pending.current = true; setBusy(true); setError('');
    const epoch = tokenStorage.epoch();
    try {
      const body = pass ? passCodCheckoutRequest(resource.data, receiver, requestId.current, paymentMethod) : checkoutRequest(resource.data, receiver, requestId.current, paymentMethod);
      const key = JSON.stringify({ ...body, clientRequestId: undefined });
      if (requestKey.current && requestKey.current !== key) requestId.current = crypto.randomUUID();
      requestKey.current = key; body.clientRequestId = requestId.current;
      if (pass && body.passPostId !== Number(id)) throw new Error('Báo giá không khớp bài PASS. Hãy tải lại.');
      const order = pass ? await orderApi.createPass(body, { sessionEpoch: epoch }) : await orderApi.create(body, { sessionEpoch: epoch });
      if (mounted.current && tokenStorage.epoch() === epoch) navigate(`/orders/${order.id}`, { replace: true });
    } catch (failure) { if (mounted.current && tokenStorage.epoch() === epoch) setError(getApiError(failure)); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  const quote = resource.data;
  return <div className="mx-auto max-w-5xl space-y-6">
    <Link to={pass ? `/community/posts/${id}` : `/product/${id}`} className="font-semibold text-indigo-600">← {pass ? 'Về bài PASS' : 'Về sản phẩm'}</Link>
    <h1 className="text-3xl font-bold">Đặt hàng</h1>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error} <button disabled={busy} type="button" onClick={() => { setError(''); resource.reload(); }} className="font-semibold underline">Tải lại báo giá</button></p>}
    <div className="grid gap-6 md:grid-cols-2">
      <form onSubmit={submit} className="rounded-2xl border bg-white p-6"><fieldset disabled={busy} className="space-y-4 disabled:opacity-60"><h2 className="text-xl font-bold">Thông tin người nhận</h2>
        <label className="block text-sm font-semibold">Họ tên *<input required maxLength={256} className={inputClass} value={receiver.name} onChange={e => setReceiver(r => ({ ...r, name: e.target.value }))} autoComplete="name" /></label>
        <label className="block text-sm font-semibold">Số điện thoại *<input required type="tel" maxLength={20} className={inputClass} value={receiver.phone} onChange={e => setReceiver(r => ({ ...r, phone: e.target.value }))} autoComplete="tel" /></label>
        {<><ApiResourceState resource={provinces} /><label className="block text-sm font-semibold">Tỉnh/thành nhận hàng *<select required className={`${inputClass} bg-white pr-9`} value={receiver.provinceCode} onChange={e => { setError(''); setReceiver(r => ({ ...r, provinceCode: e.target.value })); }}><option value="">Chọn tỉnh/thành để tính phí ship</option>{provinces.data?.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label></>}
        <label className="block text-sm font-semibold">Địa chỉ giao hàng *<textarea required maxLength={500} rows={3} className={inputClass} value={receiver.address} onChange={e => setReceiver(r => ({ ...r, address: e.target.value }))} autoComplete="street-address" /></label>
        <fieldset className="space-y-3"><legend className="mb-2 font-bold">Hình thức thanh toán</legend>{([['PAYOS', 'Online qua QR'], ['COD', 'Tiền mặt khi nhận hàng (COD)']]).map(([value, label]) => <label key={value} className="flex items-center gap-3 rounded-xl border p-3"><input type="radio" name="paymentMethod" checked={paymentMethod === value} onChange={() => { setPaymentMethod(value); requestId.current = crypto.randomUUID(); }} />{label}</label>)}</fieldset>
        <p className="text-sm text-slate-500">{paymentMethod === 'COD' ? (pass ? 'Thanh toán cho người giao hàng khi nhận. Người PASS cần đủ ví phí COD để giữ hoa hồng khi đặt; khách không phải nạp ví phí. Đơn COD không dùng cơ chế hoàn tiền từ ví DooSii.' : 'Thanh toán cho người giao hàng khi nhận. Shop cần đủ số dư ví phí COD để giữ phí khi đặt đơn; khách không nạp ví phí của shop.') : 'Sau khi đặt, món đồ được giữ trong 15 phút để thanh toán QR.'}</p>
        <button disabled={!quote || resource.loading || !quote.shippingReady || (pass && quote.receiverAddress !== receiver.address.trim())} className="w-full rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? 'Đang tạo đơn…' : paymentMethod === 'COD' ? 'Đặt hàng COD' : 'Đặt hàng và tiếp tục thanh toán'}</button>
      </fieldset></form>
      <section className="space-y-5 rounded-2xl border bg-white p-6"><ApiResourceState resource={resource} missing="Sản phẩm không còn khả dụng." />{quote && <><div className="flex gap-4"><ProductMedia src={quote.thumbnail} alt={quote.productName} className="h-24 w-24 rounded-xl object-contain" /><div><h2 className="text-xl font-bold">{quote.productName}</h2><p className="mt-2 text-slate-500">Số lượng: 1</p></div></div>
        {!quote.shippingConfigured && <p role="alert">Người bán chưa cấu hình nơi gửi và phí ship. Hãy liên hệ người bán trước khi đặt.</p>}
        {!pass && <label className="block font-semibold">Đơn vị vận chuyển<select value={shippingOptionCode || quote.shippingOptionCode || ''} onChange={e => { setError(''); setShippingOptionCode(e.target.value); }} disabled={busy} className="mt-2 block w-full rounded-xl border bg-white py-3 pl-3 pr-9"><option value="">Chọn đơn vị vận chuyển</option>{quote.shippingOptions?.map(c => <option key={c.code} value={c.code}>{c.name}{c.fee != null ? ` · ${money(c.fee)}` : ''}</option>)}</select></label>}
        {!quote.shippingReady ? <p>Nhập tỉnh/thành, địa chỉ nhận hàng và chọn vận chuyển để xem tổng thanh toán.</p> : <>
        {quote.shippingOptionName && <p>Vận chuyển bởi: {quote.shippingOptionName}</p>}
        {quote.senderProvinceName && <p>Nơi gửi: {quote.senderAddress}, {quote.senderProvinceName}. Nơi nhận: {pass ? quote.receiverAddress + ', ' : ''}{quote.receiverProvinceName}.</p>}
        {quote.feeIncludedInPrice && <p className="text-sm text-slate-500">Giá sản phẩm đã gồm phí dịch vụ 2,5%; không cộng phí thêm khi thanh toán.</p>}<dl className="space-y-3">{[['Giá sản phẩm', quote.productPrice], ['Phí vận chuyển', quote.shippingFee], ['Tổng thanh toán', quote.totalAmount - (paymentMethod === 'COD' && !quote.feeIncludedInPrice ? quote.escrowFee : 0)]].map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt>{label}</dt><dd className="font-bold">{money(value)}</dd></div>)}</dl>
        <p className="text-sm text-slate-500">Phí ship đã tính trong tổng tiền; không trả thêm cước cho người giao hàng. Đơn mới được tạo theo báo giá đang hiển thị.</p></>}</>}
        <button disabled={busy} onClick={resource.reload} className="text-sm font-semibold text-indigo-600">Tải lại báo giá</button>
        {!pass && shippingOptionCode && <button disabled={busy} onClick={() => setShippingOptionCode('')} className="ml-4 text-sm text-indigo-600">Chọn lại đơn vị vận chuyển</button>}
      </section>
    </div>
  </div>;
}
