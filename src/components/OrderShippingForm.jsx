import { useState } from 'react';
import { shippingRequest } from '../lib/orderShipping';
export default function OrderShippingForm({ order, busy, onSubmit }) {
  const [values, setValues] = useState({ shippingCarrier: '', trackingCode: '' });
  const [review, setReview] = useState(null), [error, setError] = useState('');
  const fixed = order.shippingOptionCode && order.shippingOptionCode !== 'SHOP';
  function submit(event) {
    event.preventDefault(); if (busy) return;
    try {
      if (review) onSubmit(review);
      else { setError(''); setReview(shippingRequest(order, values)); }
    } catch (failure) { setError(failure.message); }
  }
  return <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-white p-6"><h2 className="text-xl font-bold">Gửi hàng cho người mua</h2>
    <p>Shop tự đặt giao hàng và trả cước cho hãng. Chỉ xác nhận sau khi đã bàn giao kiện hàng. Ghi nhận gửi hàng chưa xác nhận khách đã nhận.</p>
    <fieldset disabled={busy || !!review} className="space-y-4">
      <label className="block font-semibold">Đơn vị vận chuyển *<input required maxLength={100} readOnly={!!fixed} value={fixed ? order.shippingOptionName || order.shippingOptionCode : values.shippingCarrier} onChange={e => setValues(v => ({ ...v, shippingCarrier: e.target.value }))} className="mt-2 w-full rounded-xl border px-4 py-3" /></label>
      {fixed && <p className="text-sm text-slate-500">Sử dụng hãng khách đã chọn khi đặt hàng.</p>}
      <label className="block font-semibold">Mã vận đơn *<input required maxLength={100} value={values.trackingCode} onChange={e => setValues(v => ({ ...v, trackingCode: e.target.value }))} className="mt-2 w-full rounded-xl border px-4 py-3" /></label>
    </fieldset>
    {review && <div className="rounded-xl bg-amber-50 p-4"><p>Kiểm tra hãng: {fixed ? order.shippingOptionName : review.shippingCarrier} · Mã vận đơn: <strong>{review.trackingCode}</strong></p><p>Sau xác nhận, thông tin này được chốt và khách được thông báo. Không gửi lại nếu chưa bàn giao hàng.</p></div>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button disabled={busy} className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white">{busy ? 'Đang lưu…' : review ? 'Đã bàn giao hàng, xác nhận gửi' : 'Kiểm tra thông tin vận đơn'}</button>
    {review && <button type="button" disabled={busy} onClick={() => setReview(null)} className="ml-4">Sửa thông tin</button>}
  </form>;
}
