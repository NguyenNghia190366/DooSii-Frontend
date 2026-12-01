import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { shopApi } from '../api/shopApi';
import { productApi } from '../api/productApi';
import { productGroupApi } from '../api/productGroupApi';
import { prepareImageCleanup, queueImageCleanup } from '../lib/imageCleanup';
import { uploadImages, resolveImages, imageAccept } from '../api/uploadApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { adaptShop } from '../lib/shopAdapter';
import { useApiResource } from '../lib/useApiResource';
import { validateApiImages } from '../lib/productWrite';
import { adaptProductGroup, buildProductGroupRequest, clearGroupIntent, groupEditorItems, groupPath, isProductGroupId, newGroupItem, readGroupIntent, saveGroupIntent } from '../lib/productGroup';
import { productStatusLabels } from '../lib/productAdapter';
import ProductListingForm from './ProductListingForm';
import ApiResourceState from './ApiResourceState';
import ShopListingModeSwitch from './ShopListingModeSwitch';

const input = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5';
const button = 'rounded-xl border px-4 py-2 font-semibold text-indigo-600 disabled:opacity-40';
export function GroupImage({ item, alt }) {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!(item.file instanceof Blob)) return;
    const url = URL.createObjectURL(item.file); setPreview({ file: item.file, url });
    return () => URL.revokeObjectURL(url);
  }, [item.file]);
  const url = item.file.url || (preview?.file === item.file ? preview.url : '');
  return url ? <img src={url} alt={alt} className="aspect-square w-full rounded-xl bg-slate-100 object-contain" /> : <div className="aspect-square rounded-xl bg-slate-100" />;
}
export function LegacyGroupNotice() {
  return <div className="space-y-3 rounded-2xl border bg-white p-8"><h1 className="text-2xl font-bold">Bài gộp cũ trên trình duyệt</h1><p>Bài này chưa được đăng lên máy chủ. Các bài mới dùng form đăng nhiều món; dữ liệu cũ không được tự chuyển thành sản phẩm đang bán.</p><Link to="/dashboard" className="font-semibold text-indigo-600">Về trang quản lý</Link></div>;
}
export default function ApiProductGroupEditor({ groupId }) {
  const user = useStore(s => s.currentUser);
  const location = useLocation();
  const validId = !groupId || isProductGroupId(groupId);
  const load = useCallback(async signal => {
    const [shop, categories, group] = await Promise.all([shopApi.me(signal), productApi.categories(signal), groupId ? productGroupApi.managed(groupId, signal) : null]);
    const adapted = adaptShop(shop);
    if (group && String(group.storeId) !== String(adapted.id)) throw new Error('Bài đăng không thuộc shop của bạn.');
    return { shop: adapted, categories, group: group ? adaptProductGroup(group, true) : null };
  }, [groupId]);
  const resource = useApiResource(load, validId && user?.role === 'Shopper', user?.id);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Shopper') return <Navigate to="/dashboard" replace />;
  if (!validId) return <LegacyGroupNotice />;
  if (!resource.data) return <ApiResourceState resource={resource} missing="Không tìm thấy bài hoặc shop đã được duyệt." />;
  const { shop, categories, group } = resource.data;
  if (shop.status !== 'active' || user.status !== 'active') return <p className="rounded-xl bg-amber-50 p-6">Shop cần đang hoạt động để đăng hoặc sửa bài. <Link to="/dashboard" className="underline">Về trang quản lý</Link></p>;
  if (!categories.length) return <p className="rounded-xl bg-amber-50 p-6">Chưa có danh mục để đăng sản phẩm.</p>;
  return <GroupEditor key={`${user.id}:${shop.id}:${group?.version || 'new'}`} user={user} shop={shop} categories={categories} group={group} reload={resource.reload} saved={location.state?.groupSaved} />;
}
function GroupEditor({ user, shop, categories, group, reload, saved }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [title, setTitle] = useState(group?.title || '');
  const [description, setDescription] = useState(group?.description || '');
  const [isPublished, setPublished] = useState(group?.isPublished ?? true);
  const [sharedMedia, setShared] = useState(() => (group?.media || []).map(file => ({ id: file.id, file })));
  const [items, setItems] = useState(() => group ? groupEditorItems(group) : []);
  const [removedItems, setRemoved] = useState([]);
  const [editorKey, setEditor] = useState(() => group?.products.some(i => String(i.productId) === params.get('product') && i.canEdit) ? `product-${params.get('product')}` : null);
  const scope = { userId: user.id, storeId: shop.id, groupId: group?.id || null };
  const [intent, setIntent] = useState(() => readGroupIntent(scope));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [definitiveError, setDefinitive] = useState(false);
  const uploads = useRef(new Map());
  const sending = useRef(false);
  const mounted = useRef(true);
  const epoch = useRef(tokenStorage.epoch());
  const errorRef = useRef(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const current = items.find(i => i.key === editorKey);
  const checkSession = () => {
    if (!mounted.current || epoch.current !== tokenStorage.epoch() || String(useStore.getState().currentUser?.id) !== String(user.id)) throw new Error('Phiên đăng nhập đã thay đổi. Mở lại trang trước khi gửi bài.');
  };
  function addShared(files) {
    const message = sharedMedia.length + files.length > 30 ? 'Tối đa 30 ảnh chung.' : validateApiImages(files.map(file => ({ file })));
    if (message) { setError(message); return; }
    setShared(previous => [...previous, ...files.map(file => ({ id: crypto.randomUUID(), file }))]); setError('');
  }
  const move = (setter, index, direction) => setter(previous => { const next = [...previous]; [next[index], next[index + direction]] = [next[index + direction], next[index]]; return next; });
  function detach(item) {
    if (item.productId && (!item.canDetach || items.length <= 2)) return;
    if (item.productId) setRemoved(previous => [...previous, { productId: item.productId, version: item.version }]);
    setItems(previous => previous.filter(i => i.key !== item.key));
  }
  async function send() {
    if (sending.current || (editorKey && !intent)) return;
    sending.current = true; setBusy(true); setError(''); setDefinitive(false);
    navigate(location.pathname + location.search, { replace: true, state: null });
    try {
      checkSession(); let pending = intent;
      if (!pending) {
        setStatus('Đang chuẩn bị ảnh…');
        const body = await buildProductGroupRequest({ title, description, sharedMedia, items, groupId: group?.id, version: group?.version, isPublished, removedItems },
          { cache: uploads.current, checkSession, uploadMany: files => uploadImages(files, 'products', { sessionEpoch: epoch.current }), onProgress: setStatus });
        const kept = items.filter(item => item.operation === 'KEEP').map(item => item.product);
        const cleanup = await prepareImageCleanup(group, [body, kept], uploads.current.values(), { checkSession, resolve: urls => resolveImages(urls, { sessionEpoch: epoch.current }) });
        checkSession(); pending = saveGroupIntent({ ...scope, cleanup }, body); setIntent(pending);
      }
      checkSession(); setStatus('Đang lưu toàn bộ bài…');
      const result = group ? await productGroupApi.update(group.id, pending.body, { sessionEpoch: epoch.current }) : await productGroupApi.create(shop.id, pending.body, { sessionEpoch: epoch.current });
      checkSession(); queueImageCleanup(user.id, pending.cleanup || []); clearGroupIntent(scope); setIntent(null);
      navigate(`${groupPath(result.group.id)}${group ? '/edit' : ''}`, { replace: true, state: { groupSaved: true } });
      if (group) reload();
    } catch (failure) {
      if (mounted.current && epoch.current === tokenStorage.epoch()) {
        setError(failure.response?.data?.message || getApiError(failure)); setDefinitive([400, 403, 404, 409, 422].includes(failure.response?.status));
      }
    } finally { sending.current = false; if (mounted.current) { setBusy(false); setStatus(''); } }
  }
  function resumeEditing() {
    clearGroupIntent(scope); setIntent(null); setDefinitive(false); setError(''); if (group) reload();
  }
  return <div className="mx-auto max-w-6xl space-y-6 pb-10">
    <Link to="/dashboard" className="font-semibold text-indigo-600">← Về trang quản lý</Link>
    <header><p className="font-semibold text-indigo-600">{shop.name}</p><h1 className="mt-2 text-3xl font-bold">{group ? 'Sửa bài nhiều món' : 'Đăng nhiều sản phẩm'}</h1><p className="mt-2 text-slate-600">Một bài gồm 2–30 món, mỗi món có giá và trạng thái bán riêng.</p></header>
    {group?.isPublished && group.visibleProductCount > 0 && <Link to={groupPath(group.id)} className="block font-semibold text-indigo-600">Xem bài công khai →</Link>}
    {!group && <ShopListingModeSwitch activeMode="batch" />}
    {saved && !intent && !busy && !error && <p role="status" className="rounded-xl bg-green-50 p-4 text-green-800">Đã lưu bài trên máy chủ.</p>}
    {error && <p ref={errorRef} tabIndex={-1} role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
    {status && <p role="status" className="font-semibold text-indigo-600">{status}</p>}
    {intent ? <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-6"><h2 className="text-xl font-bold">Kiểm tra yêu cầu “{intent.body.title}”</h2><p>Yêu cầu đã chuẩn bị {intent.body.items.length} món. Gửi lại cùng yêu cầu để kiểm tra kết quả sau mất kết nối, tránh đăng trùng và không tải lại ảnh.</p><button disabled={busy} onClick={send} className={button}>{busy ? 'Đang kiểm tra…' : 'Kiểm tra và gửi lại yêu cầu'}</button>{definitiveError && <button disabled={busy} onClick={resumeEditing} className={button}>{group ? 'Tải lại bài để chỉnh sửa' : 'Quay lại chỉnh sửa'}</button>}</section> : <>
      <fieldset disabled={busy} className="space-y-5 rounded-2xl border bg-white p-6 disabled:opacity-60"><legend className="text-xl font-bold">Thông tin chung</legend>
        <label className="block font-semibold">Tiêu đề chung *<input maxLength={120} value={title} onChange={e => setTitle(e.target.value)} className={input} /></label>
        <label className="block font-semibold">Mô tả chung *<textarea maxLength={2000} rows={3} value={description} onChange={e => setDescription(e.target.value)} className={input} /></label>
        {group && <label className="flex items-start gap-3"><input type="checkbox" checked={isPublished} onChange={e => setPublished(e.target.checked)} /><span>Hiển thị bài gộp<span className="block text-sm text-slate-500">Ẩn bài không ẩn các sản phẩm. Món thêm mới vẫn được đăng bán riêng.</span></span></label>}
        <p className="text-sm text-slate-500">Ảnh chung: 1–30 ảnh JPG, PNG, WebP, tối đa 5 MB/ảnh. Ảnh đầu là bìa bài.</p>
        <input aria-label="Thêm ảnh chung" type="file" multiple accept={imageAccept} onChange={e => { addShared(Array.from(e.target.files || [])); e.target.value = ''; }} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">{sharedMedia.map((item, index) => <div key={item.id} className="space-y-2 rounded-xl border p-2"><GroupImage item={item} alt={`Ảnh chung ${index + 1}`} /><p className="text-xs">{index === 0 ? 'Ảnh bìa' : `Ảnh ${index + 1}`}</p><div className="flex gap-2 text-sm"><button disabled={index === 0} aria-label={`Đưa ảnh chung ${index + 1} lên`} onClick={() => move(setShared, index, -1)}>↑</button><button disabled={index === sharedMedia.length - 1} aria-label={`Đưa ảnh chung ${index + 1} xuống`} onClick={() => move(setShared, index, 1)}>↓</button><button className="text-red-600" onClick={() => setShared(previous => previous.filter(i => i.id !== item.id))}>Xóa ảnh</button></div></div>)}</div>
      </fieldset>
      <fieldset disabled={busy || !!editorKey} className="space-y-4 rounded-2xl border bg-white p-6 disabled:opacity-60"><legend className="text-xl font-bold">Các món trong bài ({items.length}/30)</legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map((item, index) => <article key={item.key} className="space-y-3 rounded-xl border p-4"><h3 className="font-bold">{index + 1}. {item.draft?.details.name || item.product?.name || 'Món mới chưa nhập thông tin'}</h3><p className="text-sm text-slate-500">{item.product ? productStatusLabels[item.product.status] : 'Món mới'}{item.product?.isPublished === false ? ' · Đã ẩn riêng' : ''}</p>
          <div className="flex flex-wrap gap-3 text-sm font-semibold"><button disabled={!item.canEdit} onClick={() => setEditor(item.key)} className="text-indigo-600">Nhập / sửa thông tin món</button><button disabled={!item.canDetach || (item.productId && items.length <= 2)} onClick={() => detach(item)} className="text-red-600">{item.productId ? 'Gỡ khỏi bài' : 'Bỏ món mới'}</button><button disabled={index === 0} aria-label={`Đưa món ${index + 1} lên`} onClick={() => move(setItems, index, -1)}>↑</button><button disabled={index === items.length - 1} aria-label={`Đưa món ${index + 1} xuống`} onClick={() => move(setItems, index, 1)}>↓</button></div>
          {!item.canEdit && <p className="text-xs text-slate-500">Món đang giữ/đã bán được giữ nguyên; vẫn có thể đổi thứ tự.</p>}
        </article>)}</div>
        <button disabled={items.length >= 30} onClick={() => { const item = newGroupItem(); setItems(previous => [...previous, item]); setEditor(item.key); }} className={button}>+ Thêm món mới</button>
        {!!removedItems.length && <p className="text-sm text-amber-700">{removedItems.length} món sẽ được gỡ khỏi bài khi lưu. Sản phẩm và lịch sử đơn vẫn được giữ.</p>}
      </fieldset>
      {current && <ProductListingForm key={current.key} apiShop={shop} categories={categories} existingProduct={current.product || null} groupEditor={{ draft: current.draft, onPrepare: draft => { setItems(previous => previous.map(i => i.key === current.key ? { ...i, draft, operation: i.productId ? 'UPDATE' : 'NEW' } : i)); setEditor(null); } }} onCancel={() => { if (!current.productId && !current.draft) setItems(previous => previous.filter(i => i.key !== current.key)); setEditor(null); }} />}
      {editorKey && <p className="font-semibold text-amber-700">Lưu thông tin món đang sửa hoặc hủy chỉnh sửa món trước khi lưu toàn bộ bài.</p>}
      <div className="flex justify-end"><button disabled={busy || !!editorKey} onClick={send} className="rounded-xl bg-indigo-600 px-6 py-3 font-bold text-white disabled:opacity-50">{busy ? 'Đang lưu…' : group ? 'Lưu toàn bộ bài' : 'Đăng bài nhiều món'}</button></div>
    </>}
  </div>;
}
