import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MapPin, Store } from 'lucide-react';
import { productApi } from '../api/productApi';
import { adaptApiProduct, productStatusLabels } from '../lib/productAdapter';
import { useApiResource } from '../lib/useApiResource';
import { ProductGallery } from '../components/ProductMedia';
import ApiResourceState from '../components/ApiResourceState';
import ApiProductInformation from '../components/ApiProductInformation';
import ChatShopLink from '../components/ChatShopLink';
import ProductGroupLink from '../components/ProductGroupLink';
import useStore from '../store/useStore';
import { pickupCanUse } from '../lib/pickup.js';

const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
const statusStyles = { AVAILABLE: 'bg-green-50 text-green-700', LOCKED: 'bg-amber-50 text-amber-800', SOLD: 'bg-slate-100 text-slate-600' };

export default function ApiProductDetail({ id }) {
  const user = useStore(state => state.currentUser);
  const load = useCallback(signal => productApi.detail(id, signal).then(adaptApiProduct), [id]);
  const resource = useApiResource(load);
  const product = resource.data;
  if (!product) return <div className="mx-auto max-w-5xl space-y-4 py-8">
    <Link to="/map" className="font-semibold text-indigo-600">Khám phá shop trên bản đồ</Link>
    <ApiResourceState resource={resource} missing="Sản phẩm không tồn tại hoặc shop không còn hoạt động." />
  </div>;

  return <div className="mx-auto max-w-6xl space-y-6 pb-10">
    <Link to={`/shop/${product.shopId}`} className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:underline"><ArrowLeft className="h-4 w-4" /> Sản phẩm của {product.shop?.name || 'shop'}</Link>
    <div className="grid items-start gap-8 md:grid-cols-2">
      <ProductGallery key={product.id} product={product} />
      <div className="space-y-6">
        <div className="space-y-3">
          <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${statusStyles[product.status] || 'bg-slate-100 text-slate-600'}`}>{productStatusLabels[product.status] || product.status}</span>
          <h1 className="break-words text-3xl font-extrabold text-slate-900 sm:text-4xl">{product.name}</h1>
          <p className="text-3xl font-black text-pink-600">{money(product.price)}</p>
          {!!product.tags.length && <div aria-label="Style-tag của sản phẩm" className="flex flex-wrap gap-2">{product.tags.map(tag => <span key={tag} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{tag}</span>)}</div>}
        </div>
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-bold text-slate-800">Chi tiết sản phẩm</h2>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-slate-500">Danh mục</dt><dd className="mt-1 font-semibold text-slate-800">{product.category || 'Chưa có thông tin'}</dd></div>
            <div><dt className="text-slate-500">Size</dt><dd className="mt-1 font-semibold text-slate-800">{product.size || 'Chưa có thông tin'}</dd></div>
            <div><dt className="text-slate-500">Tình trạng theo người bán</dt><dd className="mt-1 font-semibold text-slate-800">{product.conditionPercent}%</dd></div>
            <div><dt className="text-slate-500">Mã sản phẩm</dt><dd className="mt-1 font-semibold text-slate-800">{product.id}</dd></div>
          </dl>
          <p className="whitespace-pre-wrap break-words text-slate-700">{product.description || 'Chưa có mô tả sản phẩm.'}</p>
        </section>
        {product.shop && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800"><Store className="h-5 w-5" /> Shop bán sản phẩm</h2>
          <Link to={`/shop/${product.shopId}`} className="text-xl font-bold text-indigo-600 hover:underline">{product.shop.name}</Link>
          {product.shop.address && <p className="text-sm text-slate-600">{product.shop.address}</p>}
          {product.shop.phone && <p className="text-sm text-slate-600">Điện thoại: {product.shop.phone}</p>}
          <Link to="/map" state={{ shopId: product.shopId }} className="inline-flex items-center gap-2 rounded-xl bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-600"><MapPin className="h-4 w-4" /> Xem vị trí shop</Link>
        </section>}
        <ApiProductInformation product={product} />
        <ProductGroupLink product={product} />
        <Link to={`/shop/${product.shopId}?tab=reviews`} className="block font-semibold text-indigo-600">Xem đánh giá shop</Link>
        <ChatShopLink shopId={product.shopId} sellerId={product.sellerId} productId={product.id} />
        {String(product.sellerId) === String(user?.id) && user
          ? <Link to={`/shop-management/products/${product.id}`} className="block rounded-xl bg-indigo-50 px-5 py-3 font-semibold text-indigo-600">Quản lý sản phẩm của bạn</Link>
          : product.status === 'AVAILABLE' && product.isPublished && <Link to={user ? `/checkout/${product.id}` : '/login'} className="block rounded-xl bg-indigo-600 px-5 py-3 text-center font-bold text-white">{user ? 'Mua ngay' : 'Đăng nhập để mua'}</Link>}
        <button type="button" onClick={resource.reload} className="text-sm font-semibold text-indigo-600">Tải lại sản phẩm</button>
        {product.status === 'AVAILABLE' && product.isPublished && Number(product.sellerId) !== Number(user?.id) && (!user || pickupCanUse(user)) && <Link to={`/holds/new/${product.id}`} className="block rounded-xl border border-indigo-300 bg-white px-5 py-3 text-center font-bold text-indigo-700">{user ? 'Giữ để ghé shop' : 'Đăng nhập để giữ tại shop'}</Link>}
      </div>
    </div>
  </div>;
}
