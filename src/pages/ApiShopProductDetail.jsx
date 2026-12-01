import { useCallback, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import useStore from '../store/useStore';
import { productApi } from '../api/productApi';
import { shopApi } from '../api/shopApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { adaptApiProduct, productStatusLabels } from '../lib/productAdapter';
import { adaptShop } from '../lib/shopAdapter';
import { useApiResource } from '../lib/useApiResource';
import ApiResourceState from '../components/ApiResourceState';
import ProductListingForm from '../components/ProductListingForm';
import { ProductGallery } from '../components/ProductMedia';
import ApiProductInformation from '../components/ApiProductInformation';
import ProductGroupLink from '../components/ProductGroupLink';

export default function ApiShopProductDetail({ id }) {
  const user = useStore(state => state.currentUser);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const load = useCallback(async signal => {
    const [product, shop, categories] = await Promise.all([productApi.managed(id, signal), shopApi.me(signal), productApi.categories(signal)]);
    return { product: adaptApiProduct(product), shop: adaptShop(shop), categories };
  }, [id]);
  const resource = useApiResource(load, user?.role === 'Shopper', user?.id);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Shopper') return <Navigate to="/dashboard" replace />;
  if (!resource.data) return <div className="space-y-4"><Link to="/dashboard" className="text-indigo-600">Về trang quản lý</Link><ApiResourceState resource={resource} missing="Không tìm thấy sản phẩm." /></div>;
  const { product, shop, categories } = resource.data;
  const editable = shop.status === 'active' && user.status === 'active' && product.status === 'AVAILABLE';
  if (editing) return <ProductListingForm key={`${user.id}-${product.id}-${product.version}`} existingProduct={product} apiShop={shop} categories={categories} onCancel={() => { setEditing(false); resource.reload(); }} onSaved={() => { setEditing(false); setMessage('Đã lưu thay đổi.'); resource.reload(); }} />;
  async function publish() {
    if (pending.current) return;
    const epoch = tokenStorage.epoch();
    pending.current = true; setBusy(true); setError('');
    try {
      await productApi.publish(id, { isPublished: !product.isPublished, version: product.version }, { sessionEpoch: epoch });
      if (tokenStorage.epoch() !== epoch) return;
      setMessage(product.isPublished ? 'Đã ẩn sản phẩm.' : 'Đã đăng lại sản phẩm.'); resource.reload();
    } catch (failure) { if (tokenStorage.epoch() === epoch) setError(getApiError(failure)); }
    finally { pending.current = false; setBusy(false); }
  }
  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <p className="text-slate-500">{product.status === 'AVAILABLE' && !product.isPublished ? 'Đã ẩn' : productStatusLabels[product.status]}</p>
      <div className="ml-auto flex flex-wrap justify-end gap-3">
        <button disabled={!editable || busy} onClick={() => setEditing(true)} className="rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-40">Chỉnh sửa sản phẩm</button>
        <button disabled={!editable || busy} onClick={publish} className="rounded-xl border px-4 py-3 disabled:opacity-40">{busy ? 'Đang lưu…' : product.isPublished ? 'Ẩn sản phẩm' : 'Đăng lại sản phẩm'}</button>
        <button disabled={busy} onClick={() => { setError(''); resource.reload(); }} className="rounded-xl border px-4 py-3 font-semibold text-indigo-600 disabled:opacity-40">Tải lại dữ liệu</button>
      </div>
    </header>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}{message && <p role="status" className="rounded-xl bg-green-50 p-4 text-green-800">{message}</p>}
    <ProductGroupLink product={product} owner />
    {!editable && <p className="rounded-xl bg-amber-50 p-4 text-amber-800">Chỉ sửa hoặc đổi hiển thị khi shop đang hoạt động và sản phẩm chưa được giữ hay bán.</p>}
    <div className="grid gap-6 md:grid-cols-2"><ProductGallery product={product} /><div className="min-w-0 space-y-5"><h1 className="break-words text-3xl font-bold">{product.name}</h1><p className="text-3xl font-bold text-pink-600">{Number(product.price).toLocaleString('vi-VN')} ₫</p><p>{product.category} · Size {product.size || 'chưa ghi nhận'} · Độ mới: {product.conditionPercent}%</p><p className="whitespace-pre-wrap">{product.description}</p><ApiProductInformation product={product} />{product.isPublished && <Link to={`/product/${product.id}`} className="block font-semibold text-indigo-600">Xem trang sản phẩm dưới góc nhìn người mua →</Link>}</div></div>
  </div>;
}
