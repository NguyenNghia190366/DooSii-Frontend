import { Link } from 'react-router-dom';

export default function LegacyProductNotice() {
  return <section className="mx-auto max-w-3xl space-y-4 rounded-2xl border bg-white p-6">
    <h1 className="text-2xl font-bold">Sản phẩm local đã ngừng sử dụng</h1>
    <p className="text-slate-600">Liên kết này thuộc dữ liệu cũ trên trình duyệt. Hãy chọn sản phẩm đang được shop đăng để xem giá, tình trạng và mua hàng.</p>
    <p className="text-sm text-slate-500">Lịch sử local được giữ riêng trên thiết bị, không được tính vào đơn hàng hoặc đánh giá shop.</p>
    <div className="flex flex-wrap gap-4"><Link to="/map" className="font-semibold text-indigo-600">Khám phá shop</Link><Link to="/user-profile" className="font-semibold text-indigo-600">Dữ liệu cũ trên thiết bị</Link></div>
  </section>;
}
