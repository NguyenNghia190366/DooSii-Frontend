import { useCallback, useState } from 'react';
import { shopApi } from '../api/shopApi';
import { adaptShop, hasShopLocation } from '../lib/shopAdapter';
import { useApiResource } from '../lib/useApiResource';
import ApiResourceState from '../components/ApiResourceState';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, MapPin, Store } from 'lucide-react';
import useStore from '../store/useStore';
import UserAvatar from '../components/UserAvatar';
import { formatShopAddress } from '../lib/shopApplicationLocation';
import ShopInformationEditor from '../components/ShopInformationEditor';
import ShopShippingSettings from '../components/ShopShippingSettings';
import ShopPickupSettings from '../components/ShopPickupSettings';

const missing = 'Chưa có trong dữ liệu hiện tại';

function formatDate(value) {
  if (!value) return missing;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('/') : value;
}

function Detail({ label, value }) {
  return <div className="space-y-1">
    <dt className="text-sm font-medium text-slate-500">{label}</dt>
    <dd className="break-words font-semibold text-slate-800">{value || missing}</dd>
  </div>;
}

export default function ShopManagement() {
  const currentUser = useStore(state => state.currentUser);
  const [savedFor, setSavedFor] = useState(null);
  const load = useCallback(signal => shopApi.me(signal).then(adaptShop), []);
  const resource = useApiResource(load, currentUser?.role === 'Shopper', currentUser?.id);
  const shop = resource.data;

  if (!currentUser) return <Navigate to="/login" replace />;
  if (currentUser.role !== 'Shopper') return <Navigate to="/dashboard" replace />;

  if (!shop) return <div className="mx-auto max-w-4xl space-y-5">
    <Link to="/dashboard" className="font-semibold text-indigo-600">Về trang quản lý</Link>
    <ApiResourceState resource={resource} missing="Chưa tìm thấy shop của tài khoản này. Thông tin shop sẽ xuất hiện sau khi hồ sơ được duyệt." />
  </div>;
  const currentShop = shop;
  const addressText = formatShopAddress(shop.address) || missing;
  const hasLocation = hasShopLocation(shop);

  return <div className="mx-auto max-w-5xl space-y-6">
    <Link to="/dashboard" className="inline-flex items-center gap-2 font-semibold text-indigo-600 hover:underline"><ArrowLeft className="h-4 w-4" /> Về trang quản lý</Link>

    <div>
      <p className="text-sm font-bold uppercase tracking-wide text-indigo-600">DooSii Shop</p>
      <h1 className="mt-2 text-3xl font-bold text-slate-900">Quản lý thông tin shop</h1>
      <p className="mt-2 text-slate-600">Cập nhật thông tin kinh doanh của shop. Địa chỉ và vị trí hiện tại chỉ để xem.</p>
      <Link to="/shop-management/events" className="mt-3 mr-5 inline-block font-semibold text-indigo-600">Đăng và quản lý sự kiện khui kiện →</Link>
      <Link to="/dashboard" className="mt-3 inline-block font-semibold text-indigo-600">Quản lý sản phẩm của shop →</Link>
    </div>

    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center gap-4">
        <UserAvatar src={shop.logoAvatar} name={shop.name} className="h-20 w-20 rounded-full border border-slate-200 text-xl" />
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-2xl font-bold text-slate-900">{shop.name}</h2>
          <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-bold ${shop.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
            {shop.status === 'active' ? 'Đang hoạt động' : shop.status || 'Chưa rõ trạng thái'}
          </span>
        </div>
        <Link to={`/shop/${encodeURIComponent(shop.id)}`} className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 px-4 py-2 font-semibold text-indigo-700 hover:bg-indigo-50">
          <ExternalLink className="h-4 w-4" /> Xem trang shop
        </Link>
      </div>
    </section>

    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="mb-5 flex items-center gap-2 text-xl font-bold text-slate-900"><Store className="h-5 w-5 text-indigo-600" /> Thông tin kinh doanh</h2>
      {savedFor === currentUser.id && <p role="status" className="mb-4 text-green-700">Đã lưu thông tin shop.</p>}
      <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        <Detail label="Tên shop" value={shop.name} />
        <Detail label="Mã shop" value={shop.id} />
        <Detail label="Chủ shop" value={currentUser.fullname} />
        <Detail label="Ngày thành lập" value={formatDate(shop.establishedDate)} />
        <Detail label="Mã số thuế" value={shop.taxCode} />
        <Detail label="Số điện thoại đăng ký" value={shop.phone} />
        <Detail label="Email đăng ký" value={shop.email} />
        <Detail label="Giờ mở cửa" value={shop.openingHours} />
      </dl>
      {shop.description && <div className="mt-6 border-t border-slate-100 pt-5">
        <p className="text-sm font-medium text-slate-500">Giới thiệu shop</p>
        <p className="mt-1 text-slate-800">{shop.description}</p>
      </div>}
      <ShopInformationEditor key={`${currentUser.id}:${shop.id}`} shop={shop} onSaved={() => { setSavedFor(currentUser.id); resource.reload(); }} />
    </section>

    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="mb-5 flex items-center gap-2 text-xl font-bold text-slate-900"><MapPin className="h-5 w-5 text-indigo-600" /> Địa chỉ kinh doanh</h2>
      <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        <div className="sm:col-span-2"><Detail label="Địa chỉ đã đăng ký" value={addressText} /></div>
        <Detail label="Vĩ độ" value={hasLocation ? String(currentShop.lat) : missing} />
        <Detail label="Kinh độ" value={hasLocation ? String(currentShop.lng) : missing} />
      </dl>
      <div className="mt-6 flex flex-wrap gap-4 border-t border-slate-100 pt-5">
        {hasLocation && <Link to="/map" state={{ shopId: shop.id }} className="font-semibold text-indigo-600">Xem vị trí trên bản đồ</Link>}
        <Link to="/shop-management/address-change" className="font-semibold text-indigo-600">Yêu cầu đổi vị trí shop</Link>
        <button type="button" onClick={resource.reload} className="font-semibold text-indigo-600">Tải lại thông tin</button>
      </div>
    </section>
    <ShopShippingSettings key={`${currentUser.id}:${shop.id}`} shopId={shop.id} />
    <ShopPickupSettings key={`pickup:${currentUser.id}:${shop.id}`} />
  </div>;
}
