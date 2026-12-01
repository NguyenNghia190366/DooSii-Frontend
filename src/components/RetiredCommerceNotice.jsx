import { Link } from 'react-router-dom';

export default function RetiredCommerceNotice({ title = 'Giữ hàng tại shop đã dừng', children }) {
  return <section className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm sm:p-8">
    <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
    <p className="text-slate-600">Hiện không hỗ trợ giữ hàng hoặc thanh toán cọc một phần. Để mua hàng, hãy chọn sản phẩm đang mở bán và đặt hàng qua DooSii.</p>
    {children}
    <div className="flex flex-wrap gap-3">
      <Link to="/" className="rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white">Xem sản phẩm đang bán</Link>
      <Link to="/orders" className="rounded-xl border px-4 py-3 font-semibold text-indigo-600">Đơn hàng của tôi</Link>
      <Link to="/chat" className="rounded-xl border px-4 py-3 font-semibold text-indigo-600">Tin nhắn</Link>
    </div>
  </section>;
}
