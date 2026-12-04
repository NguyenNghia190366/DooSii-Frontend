import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { orderApi } from '../api/orderApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { adaptOrder, dateLabel, money, orderActions } from '../lib/orderAdapter';
import { useApiResource } from '../lib/useApiResource';
import ApiResourceState from '../components/ApiResourceState';
import ProductMedia from '../components/ProductMedia';
import OrderPayment from '../components/OrderPayment';
import OrderShopReview from '../components/OrderShopReview';
import OrderDispute from '../components/OrderDispute';
import OrderRefundTransfer from '../components/OrderRefundTransfer';
import OrderProgress from '../components/OrderProgress';
import OrderReturn from '../components/OrderReturn';
import OrderDeliveryIssue from '../components/OrderDeliveryIssue';
import OrderShipment from '../components/OrderShipment';
import OrderShippingForm from '../components/OrderShippingForm';
import { canReviewOrder } from '../lib/storeReview';
import { isPositiveIntId } from '../lib/safeUrl';

export default function ApiOrderDetail() {
  const { id } = useParams();
  const user = useStore(state => state.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (!isPositiveIntId(id)) return <div className="space-y-4"><Link to="/orders" className="font-semibold text-indigo-600">Về đơn hàng</Link><p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-900">Mã đơn hàng không hợp lệ.</p></div>;
  return <OrderDetail key={`${user.id}-${id}`} user={user} id={id} />;
}
function OrderDetail({ user, id }) {
  const [busy, setBusy] = useState(false);
  const [disputeBusy, setDisputeBusy] = useState(false);
  const [deliveryState, setDeliveryState] = useState({ ready: false, status: null });
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  const pending = useRef(false);
  const mounted = useRef(true);
  const load = useCallback(signal => orderApi.detail(id, signal).then(adaptOrder), [id]);
  const resource = useApiResource(load, true, user.id);
  const refresh = resource.reload;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const order = resource.data;
  async function mutate(kind, body) {
    if (pending.current || disputeBusy) return;
    const epoch = tokenStorage.epoch(); pending.current = true; setBusy(true); setError('');
    try {
      await orderApi[kind](id, { ...body, version: order.version }, { sessionEpoch: epoch });
      if (mounted.current && tokenStorage.epoch() === epoch) { setConfirming(false); resource.reload(); }
    } catch (failure) { if (mounted.current && tokenStorage.epoch() === epoch) setError(failure.response?.data?.message || getApiError(failure)); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  if (!order) return <div className="space-y-4"><Link to="/orders" className="font-semibold text-indigo-600">Về đơn hàng</Link><ApiResourceState resource={resource} missing="Không tìm thấy đơn hàng." /></div>;
  const actions = orderActions(order, user.id);
  const sellerLabel = order.items.some(item => item.sourceType === 'PASS_POST') ? 'Người bán' : 'Shop';
  return <div className="mx-auto max-w-5xl space-y-6">
    <Link to="/orders" className="font-semibold text-indigo-600">← Danh sách đơn hàng</Link>
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-2xl font-bold">Đơn hàng #{order.id}</h1><p className="mt-2 font-semibold text-indigo-600">{order.statusLabel}</p><p className="mt-1 text-sm text-slate-500">{dateLabel(order.createdAt)}</p></div><button disabled={busy || disputeBusy} onClick={() => { setError(''); resource.reload(); }} className="rounded-xl border px-4 py-2">Tải lại đơn</button></div>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
    {order.paymentReviewRequired && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-900">Đã ghi nhận giao dịch cần đối soát cho đơn #{order.id}. Không chuyển thêm tiền. Hãy liên hệ DooSii để kiểm tra giao dịch; trạng thái đơn hiện tại chưa xác nhận khoản này được dùng để giao hàng.</p>}
    {order.paymentMethod === 'PAYOS' && order.status === 'COMPLETED_RELEASED' && <p className="rounded-xl bg-indigo-50 p-4">Đơn đã hoàn tất và ghi nhận số dư người bán trong hệ thống. Đây chưa phải xác nhận chuyển khoản ngân hàng cho shop.</p>}
    {order.paymentMethod === 'PAYOS' && order.status === 'REFUNDED' && <p className="rounded-xl bg-amber-50 p-4">Hệ thống đã ghi nhận quyết định hoàn tiền. Xem mục Hoàn tiền về ngân hàng để theo dõi lệnh chi; chỉ trạng thái cổng xác nhận thành công mới xác nhận kết quả chuyển tiền.</p>}
    <div className="grid gap-6 md:grid-cols-2"><section className="space-y-4 rounded-2xl border bg-white p-6"><h2 className="text-xl font-bold">Sản phẩm đã đặt</h2>{order.items.map(item => <div key={item.id} className="flex gap-4"><ProductMedia src={item.thumbnailSnapshot} alt={item.productNameSnapshot} className="h-24 w-24 rounded-xl object-contain" /><div><p className="font-semibold">{item.productNameSnapshot}</p><p className="mt-2">{money(item.priceSnapshot)}</p>{item.sourceType === 'PASS_POST' && item.passPostId ? <Link to={`/community/posts/${item.passPostId}`} className="text-sm text-indigo-600">Xem bài PASS</Link> : item.productId ? <Link to={`/product/${item.productId}`} className="text-sm text-indigo-600">Xem sản phẩm</Link> : null}</div></div>)}<dl className="space-y-3">{[['Giá sản phẩm', order.productPrice], ['Vận chuyển', order.shippingFee], ...(order.paymentMethod === 'PAYOS' ? [[order.feeIncludedInPrice ? 'Phí dịch vụ (đã gồm trong giá)' : 'Phí ký quỹ', order.escrowFee]] : []), ['Tổng thanh toán', order.totalAmount]].map(([label, value]) => <div key={label} className="flex justify-between"><dt>{label}</dt><dd className="font-bold">{money(value)}</dd></div>)}</dl></section>
      <section className="space-y-3 rounded-2xl border bg-white p-6"><h2 className="text-xl font-bold">Thông tin giao nhận</h2><p>Người mua: {order.buyerName}</p><p>Người nhận: {order.receiverName}</p><p>Số điện thoại: {order.receiverPhone}</p><p className="whitespace-pre-wrap">Địa chỉ giao hàng: {order.shippingAddress}</p><p>Hình thức thanh toán: {order.paymentMethod === 'COD' ? 'Tiền mặt khi nhận hàng (COD)' : 'Online qua QR · ký quỹ DooSii'}</p>{order.storeName ? <p>Shop bán: {order.storeName}</p> : <p>Người bán: {order.sellerName}</p>}<p>Đơn vị vận chuyển: {order.shippingCarrier || 'Chưa có thông tin'}</p><p>Mã vận đơn: {order.trackingCode || 'Chưa có thông tin'}</p></section>
    </div>
    <OrderShipment order={order} onChanged={refresh} />
    {order.paymentMethod === 'PAYOS' && order.status === 'IN_TRANSIT' && !order.deliveredAt && <p className="rounded-xl bg-amber-50 p-4">Chưa có xác nhận nhận kiện từ khách. Hệ thống không tự suy đoán đã giao từ ngày gửi hoặc mã vận đơn. Nếu chưa nhận được hàng, hãy liên hệ người bán hoặc gửi khiếu nại trong mục bên dưới; không bấm xác nhận nhận kiện.</p>}
    {order.shippingOptionName && <p className="rounded-xl border bg-white p-4">Đơn vị vận chuyển đã chọn khi đặt hàng: <strong>{order.shippingOptionName}</strong></p>}
    {order.receiverProvinceName && <section className="space-y-2 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">Thông tin giao hàng đã chốt</h2><p>Nơi gửi: {order.senderAddressSnapshot}, {order.senderProvinceName}</p><p>Nơi nhận: {order.shippingAddress}, {order.receiverProvinceName}</p><p>Phí ship: {money(order.shippingFee)}. Phí và địa chỉ được lưu theo thời điểm đặt hàng.</p></section>}
    {String(order.buyerId) === String(user.id) && <OrderProgress order={order} sellerLabel={sellerLabel} />}
    {order.status === 'COD_COMPLETED' && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">Người bán đã xác nhận giao hàng thành công và thu đủ tiền COD. DooSii chưa đối soát trạng thái này với đơn vị vận chuyển. Nếu thông tin không đúng, hãy liên hệ người bán hoặc DooSii để được hỗ trợ.</p>}
    <OrderDispute key={`${order.id}:${user.id}:${tokenStorage.epoch()}`} order={order} user={user} onChanged={refresh} disabled={busy} onBusyChange={setDisputeBusy} />
    <OrderReturn key={`return:${order.id}:${user.id}`} order={order} user={user} onChanged={refresh} />
    <OrderRefundTransfer order={order} user={user} />
    <OrderDeliveryIssue key={`delivery:${order.id}:${user.id}`} order={order} user={user} onStatus={setDeliveryState} onChanged={refresh} />
    {actions.canCancel && <button disabled={busy} onClick={() => { if (window.confirm('Hủy đơn này và trả sản phẩm về trạng thái còn bán?')) mutate('cancel', {}); }} className="rounded-xl border border-red-300 bg-red-50 px-5 py-3 font-semibold text-red-700">{busy ? 'Đang xử lý…' : 'Hủy đơn hàng'}</button>}
    {String(order.buyerId) === String(user.id) && order.paymentMethod === 'PAYOS' && order.status === 'ESCROW_HOLDING' && <section className="space-y-3 rounded-xl border bg-white p-5"><h2 className="font-bold">Yêu cầu hủy trước khi gửi hàng</h2><p>Yêu cầu sẽ tạm dừng gửi hàng và chuyển Admin xem xét hoàn tiền. Gửi yêu cầu chưa đồng nghĩa tiền đã được hoàn vào ngân hàng.</p><button disabled={busy || disputeBusy} onClick={() => { const reason = window.prompt('Lý do yêu cầu hủy đơn (tối đa 975 ký tự):'); if (reason?.trim() && reason.trim().length <= 975) mutate('requestPaidCancellation', { reason: reason.trim() }); }} className="rounded-xl border border-red-300 px-5 py-3 text-red-700">Yêu cầu hủy và hoàn tiền</button></section>}
    {actions.canCollectCod && deliveryState.ready && !['FAILED', 'RETURNING'].includes(deliveryState.status) && <section className="space-y-3 rounded-xl border bg-white p-5"><h2 className="font-bold">Xác nhận giao hàng và thu tiền COD</h2><p>Chỉ xác nhận sau khi giao hàng thành công và {sellerLabel.toLowerCase()} đã nhận đủ tiền COD. Xác nhận này do người bán tự ghi nhận; DooSii chưa đối soát với đơn vị vận chuyển. Thao tác hoàn tất đơn và bắt đầu thời hạn yêu cầu trả hàng 48 giờ. Tiền COD không được cộng vào ví DooSii. Nếu đơn có khoản phí COD tạm giữ, xác nhận này sẽ chốt thu khoản phí đó.</p><button disabled={busy} onClick={() => { if (window.confirm('Bạn xác nhận hàng đã giao thành công và người bán đã nhận đủ tiền COD? Đơn sẽ hoàn tất, chốt thu phí COD đang giữ (nếu có) và bắt đầu thời hạn yêu cầu trả hàng 48 giờ.')) mutate('collectCod', {}); }} className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white">Xác nhận đã giao và thu đủ tiền COD</button></section>}
    {canReviewOrder(order, user.id) && <OrderShopReview orderId={order.id} user={user} />}
    {actions.canPay && <OrderPayment key={`${order.id}-${order.version}`} order={order} userId={user.id} onStatusChange={refresh} />}
    {actions.canShip && <OrderShippingForm key={`${order.id}:${order.version}`} order={order} busy={busy || disputeBusy} onSubmit={body => mutate('ship', body)} />}
    {actions.canConfirm && !order.deliveredAt && <section className="space-y-3 rounded-2xl border bg-white p-6"><h2 className="text-xl font-bold">Đã nhận hàng, đang kiểm tra</h2><p>Chỉ bấm khi đã nhận được kiện hàng. Khoản ký quỹ vẫn được giữ. Thời hạn khiếu nại là 24 giờ từ khi ghi nhận nhận hàng; đơn tự hoàn tất sau 72 giờ nếu không có khiếu nại.</p><button disabled={busy || disputeBusy} onClick={() => { if (window.confirm('Bạn đã thực sự nhận được hàng? Thao tác bắt đầu thời hạn khiếu nại 24 giờ và kiểm tra hàng 72 giờ.')) mutate('delivered', {}); }} className="rounded-xl border border-indigo-300 px-5 py-3 font-semibold text-indigo-700">Đã nhận kiện hàng, tiếp tục kiểm tra</button></section>}
    {actions.canConfirm && order.deliveredAt && <p className="rounded-xl bg-amber-50 p-4">Đã nhận hàng lúc {dateLabel(order.deliveredAt)}. Hạn khiếu nại: {dateLabel(order.disputeDeadline)}. Khoản ký quỹ đang được giữ; sau 72 giờ từ lúc nhận hàng, đơn có thể tự hoàn tất nếu không có khiếu nại.</p>}
    {actions.canConfirm && <section className="space-y-4 rounded-2xl border bg-white p-6"><h2 className="text-xl font-bold">Xác nhận nhận hàng</h2><p className="text-sm text-slate-600">Chỉ xác nhận sau khi đã nhận và kiểm tra món đồ. Xác nhận sẽ hoàn tất đơn và giải phóng khoản ký quỹ.</p>{confirming ? <div className="flex flex-wrap gap-3"><button disabled={busy || disputeBusy} onClick={() => mutate('confirmReceived', {})} className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white">{busy ? 'Đang xử lý…' : 'Đã kiểm tra hàng, xác nhận hoàn tất'}</button><button disabled={busy || disputeBusy} onClick={() => setConfirming(false)} className="rounded-xl border px-4 py-3">Quay lại</button></div> : <button disabled={disputeBusy} onClick={() => setConfirming(true)} className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white">Đã kiểm tra và chấp nhận hàng</button>}</section>}
  </div>;
}

