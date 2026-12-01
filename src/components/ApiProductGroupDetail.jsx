import { useCallback } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { productGroupApi } from '../api/productGroupApi';
import { shopApi } from '../api/shopApi';
import { adaptProductGroup, manageGroupPath, money } from '../lib/productGroup';
import { productStatusLabels } from '../lib/productAdapter';
import { useApiResource } from '../lib/useApiResource';
import ApiResourceState from './ApiResourceState';
import { ProductGallery } from './ProductMedia';
import ApiProductInformation from './ApiProductInformation';

export default function ApiProductGroupDetail({ id }) {
  const user = useStore(s => s.currentUser);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const load = useCallback(signal => productGroupApi.detail(id, signal).then(dto => adaptProductGroup(dto)), [id]);
  const resource = useApiResource(load);
  const loadOwn = useCallback(signal => shopApi.me(signal), []);
  const own = useApiResource(loadOwn, user?.role === 'Shopper', user?.id);
  const group = resource.data;
  if (!group) return <div className="space-y-4"><Link to="/map" className="text-indigo-600">Khám phá shop</Link><ApiResourceState resource={resource} missing="Bài không tồn tại, đã ẩn hoặc không còn món công khai." /></div>;
  const selected = group.products.find(p => String(p.id) === params.get('product'));
  const owner = own.data && String(own.data.id ?? own.data.storeId) === String(group.storeId);
  return <div className="mx-auto max-w-6xl space-y-7 pb-10">
    <Link to={`/shop/${group.storeId}`} className="font-semibold text-indigo-600">← {group.store.storeName}</Link>
    {location.state?.groupSaved && <p role="status" className="rounded-xl bg-green-50 p-4 text-green-800">Đã đăng bài và các sản phẩm trên máy chủ.</p>}
    <header className="space-y-3"><h1 className="text-3xl font-bold">{group.title}</h1><p className="text-slate-500">{group.visibleProductCount} món hiển thị · {group.availableCount} món đang bán</p>{owner && <Link to={manageGroupPath(group.id)} className="block font-semibold text-indigo-600">Quản lý / chỉnh sửa bài</Link>}</header>
    <div className="flex flex-wrap gap-2" aria-label="Chọn món trong bài"><button onClick={() => setParams({})} aria-pressed={!selected} className="rounded-full border px-4 py-2">Ảnh chung</button>{group.products.map((p, i) => <button key={p.id} onClick={() => setParams({ product: String(p.id) })} aria-pressed={selected?.id === p.id} className={`rounded-full border px-4 py-2 ${selected?.id === p.id ? 'bg-indigo-600 text-white' : ''}`}>Món {i + 1} · {productStatusLabels[p.status] || p.status}</button>)}</div>
    {params.has('product') && !selected && <p role="status" className="text-amber-700">Món đã chọn không còn hiển thị trong bài.</p>}
    <section className="grid items-start gap-8 md:grid-cols-2"><ProductGallery key={selected?.id || group.id} product={selected || { id: group.id, name: group.title, media: group.media, coverMediaId: group.media[0]?.id }} thumbnailLayout={selected ? 'grid' : 'scroll'} /><div className="space-y-5"><p className="whitespace-pre-wrap break-words text-slate-700">{group.description}</p>{selected ? <>
      <h2 className="text-2xl font-bold">{selected.name}</h2><p className="text-2xl font-bold text-pink-600">{money(selected.price)}</p><p>{productStatusLabels[selected.status] || selected.status} · Size {selected.size || 'chưa ghi nhận'} · {selected.conditionPercent}%</p><p className="whitespace-pre-wrap">{selected.description}</p><ApiProductInformation product={selected} />
      <Link to={`/product/${selected.id}`} className="block rounded-xl bg-indigo-600 px-5 py-3 text-center font-semibold text-white">{selected.status === 'AVAILABLE' ? 'Xem và mua món này' : 'Xem chi tiết món'}</Link>
    </> : <p className="rounded-xl bg-indigo-50 p-4 text-indigo-700">Chọn một món để xem ảnh, giá và thông tin riêng. Bạn mua từng món qua trang sản phẩm.</p>}<Link to={`/shop/${group.storeId}?tab=reviews`} className="block font-semibold text-indigo-600">Xem đánh giá shop</Link></div></section>
    <section className="space-y-4"><h2 className="text-2xl font-bold">Các món trong bài</h2><div className="grid grid-cols-2 gap-4 md:grid-cols-4">{group.products.map(p => <Link to={`/product/${p.id}`} key={p.id} className="overflow-hidden rounded-xl border bg-white">{p.image && <img src={p.image} alt={p.name} loading="lazy" className="aspect-square w-full object-cover" />}<div className="space-y-2 p-4"><h3 className="font-bold">{p.name}</h3><p className="font-bold text-pink-600">{money(p.price)}</p><p className="text-sm text-slate-500">{productStatusLabels[p.status] || p.status}</p></div></Link>)}</div></section>
    <button onClick={resource.reload} className="font-semibold text-indigo-600">Tải lại bài</button>
  </div>;
}
