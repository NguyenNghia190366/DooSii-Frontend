import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PackageSearch } from 'lucide-react';
import { productApi } from '../api/productApi';
import { adaptApiProductPage } from '../lib/productAdapter';
import { useApiResource } from '../lib/useApiResource';
import ProductMedia from './ProductMedia';
import ApiResourceState from './ApiResourceState';

const pageSize = 12;
const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

export default function ShopProducts({ shopId }) {
  const [query, setQuery] = useState({ page: 1, categoryId: '' });
  const loadCategories = useCallback(signal => productApi.categories(signal), []);
  const categories = useApiResource(loadCategories);
  const loadProducts = useCallback(signal => productApi.listForShop(shopId, {
    page: query.page, pageSize, categoryId: query.categoryId || undefined,
  }, signal).then(adaptApiProductPage), [shopId, query]);
  const products = useApiResource(loadProducts);
  const data = products.data;
  useEffect(() => {
    if (data && query.page > Math.max(1, data.totalPages)) {
      setQuery(value => ({ ...value, page: Math.max(1, data.totalPages) }));
    }
  }, [data, query.page]);

  return <div className="space-y-5 py-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h2 className="text-xl font-bold text-slate-900">Sản phẩm của shop</h2>
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm font-semibold text-slate-700">Danh mục <select disabled={categories.loading || !!categories.error} value={query.categoryId} onChange={event => setQuery({ page: 1, categoryId: event.target.value })} className="ml-2 rounded-xl border border-slate-300 bg-white px-3 py-2 disabled:opacity-50">
          <option value="">Tất cả danh mục</option>
          {(categories.data || []).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select></label>
        <button type="button" disabled={products.loading} onClick={products.reload} className="text-sm font-semibold text-indigo-600 disabled:opacity-50">Tải lại sản phẩm</button>
      </div>
    </div>
    <ApiResourceState resource={categories} />
    <ApiResourceState resource={products} missing="Shop không còn hoạt động hoặc không tồn tại." />
    {data && <>
      <p className="text-sm text-slate-500">{data.totalCount} sản phẩm{query.categoryId ? ' trong danh mục đã chọn' : ''}</p>
      {data.items.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {data.items.map(product => <Link key={product.id} to={`/product/${product.id}`} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-lg">
          <ProductMedia product={product} src={product.image} alt={product.name} className="aspect-square w-full bg-slate-100 object-cover" loading="lazy" />
          <div className="space-y-2 p-4">
            <p className="text-xs font-semibold text-slate-500">{product.category}</p>
            <h3 className="line-clamp-2 min-h-11 font-bold text-slate-800">{product.name}</h3>
            <p className="text-lg font-extrabold text-pink-600">{money(product.price)}</p>
            {product.size && <p className="text-sm text-slate-600">Size: {product.size}</p>}
            <p className="text-sm text-slate-600">Tình trạng: {product.conditionPercent}%</p>
            {product.productGroupId && <p className="text-xs font-semibold text-indigo-600">Thuộc bài nhiều món</p>}
          </div>
        </Link>)}
      </div> : <div className="rounded-2xl bg-slate-50 py-14 text-center text-slate-600"><PackageSearch className="mx-auto mb-3 h-9 w-9 text-slate-400" />{query.categoryId ? 'Chưa có sản phẩm đang bán trong danh mục này.' : 'Shop chưa có sản phẩm đang bán.'}</div>}
      {data.totalCount > 0 && <nav aria-label="Phân trang sản phẩm" className="flex items-center justify-center gap-4">
        <button type="button" disabled={query.page <= 1} onClick={() => setQuery(value => ({ ...value, page: value.page - 1 }))} className="rounded-xl border px-4 py-2 text-sm font-semibold text-indigo-600 disabled:opacity-40">Trang trước</button>
        <span className="text-sm text-slate-600">Trang {query.page} / {Math.max(1, data.totalPages)}</span>
        <button type="button" disabled={query.page >= data.totalPages} onClick={() => setQuery(value => ({ ...value, page: value.page + 1 }))} className="rounded-xl border px-4 py-2 text-sm font-semibold text-indigo-600 disabled:opacity-40">Trang sau</button>
      </nav>}
    </>}
  </div>;
}
