import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { paymentApi } from '../api/orderApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { money, remainingPaymentMs } from '../lib/orderAdapter';

export default function OrderPayment({ order, userId, onStatusChange }) {
  const [payment, setPayment] = useState(null);
  const [image, setImage] = useState({ data: '', url: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reviewRequired, setReviewRequired] = useState(false);
  const [now, setNow] = useState(() => performance.now());
  const receivedAt = useRef(performance.now());
  const pending = useRef(false);
  const mounted = useRef(true);
  const remaining = remainingPaymentMs(order.paymentExpiresAt, order.serverTime, receivedAt.current, now);
  useEffect(() => { mounted.current = true; const timer = setInterval(() => setNow(performance.now()), 1000); return () => { mounted.current = false; clearInterval(timer); }; }, []);
  useEffect(() => {
    let active = true;
    if (payment?.qrCodeData) QRCode.toDataURL(payment.qrCodeData, { width: 280, margin: 4 }).then(url => { if (active) setImage({ data: payment.qrCodeData, url }); }).catch(() => { if (active) setError('Không tạo được ảnh QR.'); });
    return () => { active = false; };
  }, [payment?.qrCodeData]);
  // One request at a time; cleanup cancels polling on logout, route change or terminal status.
  useEffect(() => {
    const epoch = tokenStorage.epoch();
    const controller = new AbortController();
    let timer;
    async function poll() {
      try {
        const status = await paymentApi.status(order.id, controller.signal);
        if (!controller.signal.aborted && tokenStorage.epoch() === epoch && status.reviewRequired) { setReviewRequired(true); setPayment(null); onStatusChange(); return; }
        if (!controller.signal.aborted && tokenStorage.epoch() === epoch && status.orderStatus !== 'PENDING_PAYMENT') { onStatusChange(); return; }
      } catch (failure) { if (!controller.signal.aborted && tokenStorage.epoch() === epoch) setError(getApiError(failure)); }
      if (!controller.signal.aborted && tokenStorage.epoch() === epoch) timer = setTimeout(poll, 5000);
    }
    timer = setTimeout(poll, 5000);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [order.id, userId, onStatusChange]);
  async function createQr() {
    if (pending.current || reviewRequired) return;
    const epoch = tokenStorage.epoch(); pending.current = true; setBusy(true); setError('');
    try {
      const data = await paymentApi.qr(order.id, { sessionEpoch: epoch, timeout: 30000 });
      if (mounted.current && tokenStorage.epoch() === epoch) setPayment(data);
    } catch (failure) { if (mounted.current && tokenStorage.epoch() === epoch) setError(failure.response?.data?.message || getApiError(failure)); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  return <section className="space-y-4 rounded-2xl border bg-white p-6">
    <h2 className="text-xl font-bold">Thanh toán đơn hàng</h2>
    <p>Thời gian còn lại: <strong>{Math.floor(remaining / 60000)}:{String(Math.floor(remaining / 1000) % 60).padStart(2, '0')}</strong></p>
    <p className="text-sm text-slate-500">Máy chủ xác nhận thanh toán trước khi shop được gửi hàng.</p>
    {!remaining && <p role="status" className="text-amber-700">Đã hết thời gian thanh toán. Đang kiểm tra trạng thái trên máy chủ…</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
    {reviewRequired && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-900">Đã ghi nhận giao dịch cần đối soát. Không chuyển thêm tiền; hãy liên hệ DooSii và cung cấp mã đơn.</p>}
    <button disabled={busy || !remaining || reviewRequired} onClick={createQr} className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white disabled:opacity-40">{busy ? 'Đang tạo mã…' : payment ? 'Tải lại thông tin thanh toán' : 'Tạo mã thanh toán'}</button>
    {payment && !reviewRequired && remaining > 0 && <div className="space-y-3">
      {payment.isSandbox && <p role="status" className="rounded-xl bg-amber-50 p-4 font-semibold text-amber-800">Mã minh họa — không dùng để chuyển khoản. Máy chủ chưa cấu hình PayOS.</p>}
      {image.data === payment.qrCodeData && image.url && <img src={image.url} alt={payment.isSandbox ? 'QR minh họa, không thanh toán' : 'QR thanh toán đơn hàng'} className="mx-auto w-64 rounded-xl" />}
      <p className="text-center font-bold">{money(payment.amount)}</p>
      {!payment.isSandbox && <><dl className="space-y-2 text-sm">{[['Tên tài khoản', payment.accountName], ['Số tài khoản', payment.accountNumber], ['Nội dung', payment.transferContent]].map(([label, value]) => value && <div key={label}><dt className="text-slate-500">{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>{/^https:\/\/pay\.payos\.vn\//.test(payment.checkoutUrl) && <a href={payment.checkoutUrl} target="_blank" rel="noopener noreferrer" className="inline-block font-semibold text-indigo-600 underline">Mở trang thanh toán PayOS</a>}</>}
    </div>}
  </section>;
}
