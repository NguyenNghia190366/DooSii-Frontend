import ShopSpotPosts from '../components/ShopSpotPosts';
import ProductGroups from '../components/ProductGroups';
import UpcomingEvents from '../components/UpcomingEvents';
import { useCallback } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MapPin } from 'lucide-react';
import { shopApi } from '../api/shopApi';
import { adaptShop, hasShopLocation } from '../lib/shopAdapter';
import { useApiResource } from '../lib/useApiResource';
import { isPositiveIntId } from '../lib/safeUrl';
import { formatShopAddress } from '../lib/shopApplicationLocation';
import ApiResourceState from '../components/ApiResourceState';
import UserAvatar from '../components/UserAvatar';
import ShopProducts from '../components/ShopProducts';
import ShopReviews from '../components/ShopReviews';
import ChatShopLink from '../components/ChatShopLink';

export default function ShopDetail() {
  const { shopId } = useParams();
  const validId = isPositiveIntId(shopId);
  const load = useCallback(signal => shopApi.detail(shopId, signal).then(adaptShop), [shopId]);
  const resource = useApiResource(load, validId);
  const shop = resource.data;
  const [params, setParams] = useSearchParams();
  const tab = ['info', 'reviews', 'events', 'groups', 'spot'].includes(params.get('tab')) ? params.get('tab') : 'products';
  const setTab = value => setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', value); return next; });
  if (!validId) return <div className="mx-auto max-w-5xl space-y-4 py-8">
    <Link to="/map" className="font-semibold text-indigo-600">Quay lại bản đồ</Link>
    <p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-900">Mã shop không hợp lệ.</p>
  </div>;
  if (!shop) return <div className="mx-auto max-w-5xl space-y-4 py-8">
    <Link to="/map" className="font-semibold text-indigo-600">Quay lại bản đồ</Link>
    <ApiResourceState resource={resource} missing="Không tìm thấy shop hoặc shop đã ngừng hoạt động." />
  </div>;

  return <div className="mx-auto max-w-6xl space-y-6 pb-10">
    <Link to="/map" className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:underline"><ArrowLeft className="h-4 w-4" /> Quay lại bản đồ</Link>
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="denim-shop-cover relative h-48 bg-gradient-to-r from-indigo-700 via-violet-600 to-fuchsia-500 sm:h-64">
        {shop.coverImage && <img src={shop.coverImage} alt={`Ảnh bìa ${shop.name}`} className="h-full w-full object-cover opacity-65" />}
      </div>
      <div className="relative px-5 pb-6 sm:px-8">
        <UserAvatar src={shop.logoAvatar} name={shop.name} className="relative -mt-11 h-22 w-22 rounded-full border-4 border-white bg-white text-2xl shadow-md sm:h-28 sm:w-28" />
        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div><h1 className="text-3xl font-extrabold text-slate-900">{shop.name}</h1>
            <span className="mt-2 inline-block rounded-full bg-green-50 px-3 py-1 text-xs font-bold text-green-700">Đang hoạt động</span>
            {shop.description && <p className="mt-2 max-w-2xl text-slate-600">{shop.description}</p>}
          </div>
          <ChatShopLink shopId={shop.id} sellerId={shop.ownerId} />
          {hasShopLocation(shop) && <Link to="/map" state={{ shopId: shop.id }} className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 px-4 py-2.5 font-semibold text-indigo-700 hover:bg-indigo-50"><MapPin className="h-4 w-4" /> Xem vị trí shop</Link>}
        </div>
      </div>
    </section>

    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-4">
        {[['info', 'Thông tin shop'], ['products', 'Sản phẩm'], ['groups', 'Bài nhiều món'], ['reviews', 'Đánh giá'], ['spot', 'Cộng đồng'], ['events', 'Sự kiện khui kiện']].map(([value, label]) => <button key={value} type="button" onClick={() => setTab(value)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === value ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{label}</button>)}
      </div>
      {tab === 'info' ? <div className="space-y-4 py-6">
        <h2 className="text-xl font-bold text-slate-900">Thông tin kinh doanh</h2>
        <p className="text-slate-600">{formatShopAddress(shop.address) || 'Chưa có địa chỉ.'}</p>
        {shop.phone && <p className="text-slate-600">Điện thoại: {shop.phone}</p>}
        {shop.openingHours && <p className="text-slate-600">Giờ mở cửa: {shop.openingHours}</p>}
        {shop.establishedDate && <p className="text-slate-600">Ngày thành lập: {shop.establishedDate.split('-').reverse().join('/')}</p>}
        {shop.mediaUrls.length > 0 && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shop.mediaUrls.map((url, index) => <img key={url} src={url} alt={`Ảnh shop ${index + 1}`} className="h-48 w-full rounded-xl bg-slate-100 object-cover" loading="lazy" />)}</div>}
      </div> : tab === 'spot' ? <ShopSpotPosts key={shop.id} shopId={shop.id} ownerId={shop.ownerId} /> : tab === 'groups' ? <ProductGroups key={shop.id} shopId={shop.id} ownerId={shop.ownerId} /> : tab === 'events' ? <div className="py-6"><UpcomingEvents storeId={Number(shop.id)} /></div> : tab === 'reviews' ? <ShopReviews key={shop.id} storeId={shop.id} /> : <ShopProducts key={shop.id} shopId={shop.id} />}
      <button type="button" onClick={resource.reload} className="font-semibold text-indigo-600">Tải lại thông tin</button>
    </section>
  </div>;
}
