import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { productApi } from '../api/productApi';
import { adaptApiProductPage, productStatusLabels } from '../lib/productAdapter';
import { useApiResource } from '../lib/useApiResource';
import useStore from '../store/useStore';
import ApiResourceState from './ApiResourceState';
import ProductMedia from './ProductMedia';
import { Plus, RotateCw } from 'lucide-react';

export default function OwnShopProducts() {
  const user = useStore(state => state.currentUser);
  const [page, setPage] = useState(1);
  const [state, setState] = useState('');
  const load = useCallback(signal => productApi.mine({ page, pageSize: 12, state: state || undefined }, signal).then(adaptApiProductPage), [page, state]);
  const resource = useApiResource(load, user?.role === 'Shopper', user?.id);
  useEffect(() => { if (resource.data && page > Math.max(1, resource.data.totalPages)) setPage(Math.max(1, resource.data.totalPages)); }, [page, resource.data]);
  return <section id="shop-products" className="space-y-5 denim-products">
    <div className="denim-section-heading flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-bold">Sản phẩm của shop</h2><Link className="denim-primary rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white" to="/shop-management/products/new"><Plus size={19} />Đăng sản phẩm mới</Link></div>
    <div className="denim-toolbar"><div className="denim-filters" role="group" aria-label="Lọc trạng thái sản phẩm">{[['', 'Tất cả'], ...Object.entries({ ...productStatusLabels, HIDDEN: 'Đã ẩn' })].map(([value, label]) => <button key={value} type="button" aria-pressed={state === value} onClick={() => { setState(value); setPage(1); }}>{label}</button>)}</div><button type="button" className="denim-reload" onClick={resource.reload}><RotateCw size={15} />Tải lại</button></div>
    {!resource.data ? <ApiResourceState resource={resource} /> : <>
      <p className="text-sm text-slate-500">{resource.data.totalCount} sản phẩm</p>
      {!resource.data.items.length && <p className="rounded-xl bg-white p-6 text-slate-500">Chưa có sản phẩm trong danh sách này.</p>}
      <div className="denim-product-grid grid grid-cols-2 gap-4 md:grid-cols-4">{resource.data.items.map(product => <Link key={product.id} className="denim-product-card overflow-hidden rounded-2xl border bg-white" to={`/shop-management/products/${product.id}`}><div className="denim-product-photo"><ProductMedia src={product.image} product={product} className="aspect-square w-full object-cover" /><span className="denim-status" data-status={product.status === 'AVAILABLE' && !product.isPublished ? 'HIDDEN' : product.status}>{product.status === 'AVAILABLE' && !product.isPublished ? 'Đã ẩn' : productStatusLabels[product.status]}</span></div><div className="space-y-2 p-4"><h3 className="line-clamp-2 font-semibold">{product.name}</h3>{product.productGroupId && <p className="text-xs font-semibold text-indigo-600">Thuộc bài nhiều món</p>}<p className="denim-price font-bold text-pink-600">{Number(product.price).toLocaleString('vi-VN')} ₫</p>{product.size && <p className="text-sm text-slate-500">Size {product.size}</p>}</div></Link>)}</div>
      {resource.data.totalPages > 1 && <div className="flex items-center justify-center gap-4"><button disabled={page === 1} onClick={() => setPage(p => p - 1)} className="rounded-xl border px-4 py-2 disabled:opacity-40">Trang trước</button><span>{page}/{resource.data.totalPages}</span><button disabled={page >= resource.data.totalPages} onClick={() => setPage(p => p + 1)} className="rounded-xl border px-4 py-2 disabled:opacity-40">Trang sau</button></div>}
    </>}
  </section>;
}
