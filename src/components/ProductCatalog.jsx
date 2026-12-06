import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PackageSearch, Search } from 'lucide-react';
import { productApi } from '../api/productApi';
import { adaptApiProductPage } from '../lib/productAdapter';
import { catalogParams, readCatalogQuery, updateCatalogParams, validateCatalogPrices } from '../lib/catalogQuery';
import { useApiResource } from '../lib/useApiResource';
import ProductMedia from './ProductMedia';
import ApiResourceState from './ApiResourceState';

const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

export default function ProductCatalog() {
  const [params, setParams] = useSearchParams();
  const query = readCatalogQuery(params);
  const queryKey = JSON.stringify(query);
  const [search, setSearch] = useState(query.q);
  const [min, setMin] = useState(query.minPrice);
  const [max, setMax] = useState(query.maxPrice);
  const [priceError, setPriceError] = useState('');
  const timer = useRef(null);
  const url = params.toString();
  useEffect(() => { setSearch(query.q); }, [query.q]);
  useEffect(() => { setMin(query.minPrice); setMax(query.maxPrice); setPriceError(''); }, [query.minPrice, query.maxPrice]);
  useEffect(() => { clearTimeout(timer.current); return () => clearTimeout(timer.current); }, [url]);

  const update = (patch, replace = false) => {
    clearTimeout(timer.current);
    setParams(previous => updateCatalogParams(previous, { q: search.trim(), ...patch }), { replace });
  };
  const searchChanged = event => {
    const value = event.target.value;
    setSearch(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setParams(previous => updateCatalogParams(previous, { q: value.trim() }), { replace: true });
    }, 350);
  };
  const loadCategories = useCallback(signal => productApi.categories(signal), []);
  const categories = useApiResource(loadCategories);
  // Depend on serialized values so equivalent URL updates do not refetch.
  const loadProducts = useCallback(signal => productApi.catalog(catalogParams(JSON.parse(queryKey)), signal).then(adaptApiProductPage), [queryKey]);
  const queryError = validateCatalogPrices(query.minPrice, query.maxPrice);
  const products = useApiResource(loadProducts, !queryError);
  const data = products.data;
  useEffect(() => {
    if (data && data.page > Math.max(1, data.totalPages)) {
      setParams(previous => updateCatalogParams(previous, { page: Math.max(1, data.totalPages) }), { replace: true });
    }
  }, [data, setParams]);

  return <section aria-label="Khám phá sản phẩm" className="space-y-5">
    <h2 className="text-xl font-bold text-slate-900">Khám phá sản phẩm</h2>
    <form onSubmit={event => { event.preventDefault(); update({ q: search.trim() }); }} className="flex gap-2">
      <label className="sr-only" htmlFor="catalog-search">Tìm theo tên sản phẩm</label>
      <input id="catalog-search" type="search" maxLength={100} value={search} onChange={searchChanged} placeholder="Tìm theo tên sản phẩm..." className="min-w-0 flex-1 rounded-xl border bg-white px-4 py-3" />
      <button className="flex items-center gap-2 rounded-xl bg-doosii-primary px-4 py-3 font-semibold text-white"><Search className="h-5 w-5" /><span className="hidden sm:inline">Tìm kiếm</span></button>
    </form>
    <div className="flex flex-wrap gap-4 rounded-2xl border bg-white p-4">
      <label className="text-sm font-semibold text-slate-700">Danh mục
        <select value={query.categoryId} disabled={categories.loading || !!categories.error} onChange={event => update({ categoryId: event.target.value })} className="mt-1 block min-w-[180px] rounded-lg border bg-white py-2 pl-3 pr-8 disabled:opacity-50">
          <option value="">Tất cả danh mục</option>
          {(categories.data || []).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold text-slate-700">Sắp xếp
        <select value={query.sort} onChange={event => update({ sort: event.target.value })} className="mt-1 block min-w-[160px] rounded-lg border bg-white py-2 pl-3 pr-8">
          <option value="newest">Mới nhất</option><option value="price-asc">Giá tăng dần</option><option value="price-desc">Giá giảm dần</option>
        </select>
      </label>
      <form onSubmit={event => { event.preventDefault(); const error = validateCatalogPrices(min, max); setPriceError(error); if (!error) update({ minPrice: min, maxPrice: max }); }} className="flex flex-wrap items-end gap-2">
        <label className="text-sm font-semibold text-slate-700">Giá từ (đ)<input type="number" min="0" max="1000000000000" step="0.01" value={min} onChange={event => { setMin(event.target.value); setPriceError(''); }} className="mt-1 block w-36 rounded-lg border px-3 py-2" /></label>
        <label className="text-sm font-semibold text-slate-700">Đến (đ)<input type="number" min="0" max="1000000000000" step="0.01" value={max} onChange={event => { setMax(event.target.value); setPriceError(''); }} className="mt-1 block w-36 rounded-lg border px-3 py-2" /></label>
        <button className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold">Áp dụng giá</button>
      </form>
      <button type="button" onClick={() => { setSearch(''); setMin(''); setMax(''); setPriceError(''); update({ q: '', categoryId: '', minPrice: '', maxPrice: '', sort: 'newest' }); }} className="self-end py-2 text-sm font-semibold text-indigo-600">Xóa bộ lọc</button>
    </div>
    {(priceError || queryError) && <p role="alert" className="text-sm text-red-700">{priceError || queryError}</p>}
    <ApiResourceState resource={categories} />
    {!queryError && <ApiResourceState resource={products} />}
    {data && !queryError && <>
      <div className="flex items-center justify-between gap-3"><p aria-live="polite" className="text-sm text-slate-500">{data.totalCount} sản phẩm đang bán</p><button type="button" onClick={products.reload} className="text-sm font-semibold text-indigo-600">Tải lại</button></div>
      {data.items.length ? <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {data.items.map(product => <article key={product.id} className="group overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:shadow-lg">
          <Link to={`/product/${product.id}`}>
            <ProductMedia product={product} alt={product.name} loading="lazy" className="aspect-square w-full bg-slate-100 object-cover" />
            <div className="space-y-2 p-4">
              <p className="text-xs text-slate-500">{product.category}</p>
              <h3 className="line-clamp-2 min-h-10 font-semibold text-slate-800">{product.name}</h3>
              <p className="font-extrabold text-doosii-secondary">{money(product.price)}</p>
              {product.size && <p className="text-sm text-slate-600">Size: {product.size}</p>}
              <p className="text-sm text-slate-600">Tình trạng: {product.conditionPercent}%</p>
              <span className="block text-sm font-semibold text-indigo-600">Xem chi tiết</span>
            </div>
          </Link>
          {product.productGroupId && <Link to={`/shop-batches/${product.productGroupId}?product=${product.id}`} className="block border-t px-4 py-3 text-xs font-semibold text-indigo-600">Xem bài nhiều món</Link>}
          <Link to={`/shop/${product.shopId}`} className="block border-t px-4 py-3 text-xs font-semibold text-slate-600 hover:text-indigo-600">{product.shop?.name}</Link>
        </article>)}
      </div> : <div className="rounded-2xl bg-slate-50 py-12 text-center text-slate-600"><PackageSearch className="mx-auto mb-3 h-9 w-9 text-slate-400" />Không tìm thấy sản phẩm đang bán phù hợp. Hãy thử đổi bộ lọc.</div>}
      {data.totalCount > 0 && <nav aria-label="Phân trang sản phẩm" className="flex items-center justify-center gap-4">
        <button disabled={data.page <= 1} onClick={() => update({ page: data.page - 1 })} className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-40">Trang trước</button>
        <span className="text-sm">Trang {data.page} / {Math.max(1, data.totalPages)}</span>
        <button disabled={data.page >= data.totalPages} onClick={() => update({ page: data.page + 1 })} className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-40">Trang sau</button>
      </nav>}
    </>}
  </section>;
}
