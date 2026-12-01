import { useCallback, useEffect, useRef, useState } from 'react';
import { shopApi } from '../api/shopApi.js';
import { productApi } from '../api/productApi.js';
import { adaptApiProduct } from '../lib/productAdapter.js';
import { adaptShop } from '../lib/shopAdapter.js';
import { communityError } from '../lib/communityWrite.js';
import { useApiResource } from '../lib/useApiResource.js';
import ApiResourceState from './ApiResourceState';

const button = 'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-40';
const input = 'w-full rounded-xl border border-slate-300 bg-white p-2';
export default function CommunityAttachmentPicker({ item, user, ownShop, onChange }) {
  const lookup = useRef(0);
  useEffect(() => () => { lookup.current++; }, []);
  const choose = change => { lookup.current++; setBusy(false); setError(''); onChange(change); };
  const [page, setPage] = useState(1), [productPage, setProductPage] = useState(1);
  const [productCode, setProductCode] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const loadShops = useCallback(async signal => {
    if (user.role === 'Shopper') return { items: ownShop ? [ownShop] : [], totalItems: ownShop ? 1 : 0 };
    const result = await shopApi.list({ page, pageSize: 8 }, signal);
    return { ...result, items: result.items.map(adaptShop) };
  }, [user.role, ownShop, page]);
  const shops = useApiResource(loadShops);
  const shopId = item.store?.id;
  const loadProducts = useCallback(signal => productApi.listForShop(shopId, { page: productPage, pageSize: 8 }, signal), [shopId, productPage]);
  const products = useApiResource(loadProducts, !!shopId);
  const selectShop = shop => { setProductPage(1); choose({ store: shop, product: null, attachmentUnavailable: false, clearAttachment: false }); };
  async function findProduct() {
    if (busy) return;
    let id;
    const raw = productCode.trim();
    if (/^[1-9]\d*$/.test(raw)) id = Number(raw);
    else {
      try { const link = new URL(raw, window.location.origin); if (link.origin === window.location.origin) id = Number(link.pathname.match(/^\/product\/([1-9]\d*)\/?$/)?.[1]); } catch { /* Show validation below. */ }
    }
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) { setError('Nhập mã sản phẩm hoặc liên kết sản phẩm trên DooSii.'); return; }
    const attempt = ++lookup.current;
    setBusy(true); setError('');
    try {
      const detail = adaptApiProduct(await productApi.detail(id));
      const product = { id: detail.id, title: detail.name, price: detail.price, status: detail.status };
      const shop = adaptShop(await shopApi.detail(detail.shopId));
      if (attempt !== lookup.current) return;
      if (user.role === 'Shopper' && shop.id !== ownShop?.id) throw new Error('Chỉ được gắn sản phẩm thuộc shop của bạn.');
      choose({ store: shop, product, attachmentUnavailable: false, clearAttachment: false });
    } catch (caught) { if (attempt === lookup.current) setError(communityError(caught)); }
    finally { if (attempt === lookup.current) setBusy(false); }
  }
  return <div className="space-y-3 rounded-xl bg-slate-50 p-3">
    <p className="text-sm font-semibold">Gắn shop hoặc sản phẩm vào ảnh/video này</p>
    {user.role === 'Shopper' && <p className="text-xs text-slate-600">Chỉ chọn shop và sản phẩm của bạn.</p>}
    <ApiResourceState resource={shops} />
    {shops.data && <><div className="grid gap-2 sm:grid-cols-2">{shops.data.items.map(shop => <button key={shop.id} type="button" className={`${button} text-left ${shop.id === shopId ? 'border-indigo-600 bg-indigo-50' : ''}`} onClick={() => selectShop(shop)}>{shop.name}</button>)}</div>{!shops.data.items.length && <p className="text-sm">Chưa có shop phù hợp. Bạn vẫn có thể đăng bài không gắn liên kết.</p>}{user.role !== 'Shopper' && <div className="flex gap-3"><button className={button} type="button" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Shop trước</button><button className={button} type="button" disabled={page * 8 >= shops.data.totalItems} onClick={() => setPage(p => p + 1)}>Shop tiếp</button></div>}</>}
    {item.store && <p className="text-sm">Shop đã chọn: <strong>{item.store.name}</strong>{item.product && <> · Sản phẩm: <strong>{item.product.title}</strong></>}</p>}
    {shopId && <><ApiResourceState resource={products} />{products.data && <><p className="text-xs text-slate-500">Sản phẩm đang bán của shop (chọn một sản phẩm hoặc chỉ gắn shop):</p><div className="grid gap-2 sm:grid-cols-2">{products.data.items.map(product => <button key={product.id} type="button" className={`${button} text-left ${item.product?.id === product.id ? 'border-indigo-600' : ''}`} onClick={() => choose({ product, attachmentUnavailable: false })}>{product.title}</button>)}</div>{!products.data.items.length && <p className="text-sm">Không có sản phẩm đang bán trên trang này.</p>}<div className="flex gap-3"><button className={button} type="button" disabled={productPage <= 1} onClick={() => setProductPage(p => p - 1)}>Sản phẩm trước</button><button className={button} type="button" disabled={productPage * 8 >= (products.data.totalCount ?? products.data.totalItems)} onClick={() => setProductPage(p => p + 1)}>Sản phẩm tiếp</button></div></>}{item.product && <button type="button" className={button} onClick={() => choose({ product: null })}>Chỉ gắn shop này</button>}</>}
    <label className="grid gap-1 text-sm">Mã hoặc liên kết sản phẩm<input className={input} value={productCode} onChange={event => setProductCode(event.target.value)} placeholder="Dán liên kết sản phẩm trên DooSii" /></label>
    <p className="text-xs text-slate-500">Có thể chọn sản phẩm đã bán nếu shop vẫn để công khai.</p>
    <button type="button" disabled={busy} onClick={findProduct} className={button}>{busy ? 'Đang tìm…' : 'Tìm sản phẩm'}</button>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <button type="button" className={`${button} ml-2`} onClick={() => choose({ store: null, product: null, attachmentUnavailable: false, clearAttachment: true })}>Bỏ liên kết</button>
  </div>;
}
