import { Link } from 'react-router-dom';

const modes = [
  { id: 'single', label: 'Đăng một sản phẩm', detail: 'Thêm ảnh và thông tin cho một món đồ.', href: '/shop-management/products/new' },
  { id: 'batch', label: 'Đăng nhiều sản phẩm', detail: 'Từ 2–30 món, mỗi món có ảnh và thông tin riêng.', href: '/shop-management/products/batch' },
];

export default function ShopListingModeSwitch({ activeMode }) {
  return <nav aria-label="Cách đăng sản phẩm" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <p className="mb-3 text-sm font-bold text-slate-700">Chọn cách đăng sản phẩm</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {modes.map(mode => <Link key={mode.id} to={mode.href} aria-current={activeMode === mode.id ? 'page' : undefined}
        className={`rounded-xl border-2 px-4 py-3 transition ${activeMode === mode.id
          ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
          : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-400 hover:bg-indigo-50'}`}>
        <span className="block font-bold">{mode.label}</span>
        <span className={`mt-1 block text-sm ${activeMode === mode.id ? 'text-indigo-100' : 'text-slate-500'}`}>{mode.detail}</span>
      </Link>)}
    </div>
  </nav>;
}
