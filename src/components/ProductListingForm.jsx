import SalePricePreview from '../components/SalePricePreview';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import useStore from '../store/useStore';
import { conditionLevels, garmentTypes, issueSeverities, issueTypes, styleTags } from '../data/productOptions';
import { imageTypes, validateProductListing } from '../lib/productListing';
import ProductMedia from './ProductMedia';
import { productEditorData } from '../lib/productEditor';
import ShopListingModeSwitch from './ShopListingModeSwitch';
import { productApi } from '../api/productApi';
import { prepareImageCleanup, queueImageCleanup } from '../lib/imageCleanup';
import { uploadImages, resolveImages } from '../api/uploadApi';
import { getApiError } from '../api/axiosClient';
import { tokenStorage } from '../api/tokenStorage';
import { adaptApiProduct } from '../lib/productAdapter';
import { buildProductRequest, validateApiImages, imageAccept, API_PRODUCT_IMAGE_LIMIT } from '../lib/productWrite';

const inputClass = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100';
const initialForm = { name: '', price: '', garmentType: '', description: '', brand: '', origin: '', material: '', colors: '', condition: '', hasDefects: null };
const newMeasurement = () => ({ id: crypto.randomUUID(), name: '', unit: 'cm', value: '' });
const newDefect = () => ({ id: crypto.randomUUID(), type: 'Vết bẩn', location: '', severity: 'Nhẹ', note: '', mediaIds: [], uploadedMedia: [] });

function LocalPreview({ file, label }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!(file instanceof Blob)) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  if (!(file instanceof Blob)) return <ProductMedia src={file.url} mediaId={file.id} type={file.type} alt={label} className="aspect-[4/3] w-full rounded-lg bg-slate-100 object-contain" />;
  if (!url) return <div className="aspect-[4/3] w-full rounded-lg bg-slate-100" />;
  return file.type.startsWith('video/')
    ? <video src={url} controls preload="metadata" aria-label={label} className="aspect-[4/3] w-full rounded-lg bg-slate-100 object-contain" />
    : <img src={url} alt={label} className="aspect-[4/3] w-full rounded-lg bg-slate-100 object-contain" />;
}

function Section({ title, children, hint }) {
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
    <div><h2 className="text-xl font-bold text-slate-900">{title}</h2>{hint && <p className="mt-1 text-sm text-slate-500">{hint}</p>}</div>
    {children}
  </section>;
}

export default function ProductListingForm({ existingProduct = null, onSaved, onCancel, apiShop = null, categories = [], groupEditor = null }) {
  const currentUser = useStore(state => state.currentUser);
  const maxMedia = API_PRODUCT_IMAGE_LIMIT;
  const maxDefectMedia = API_PRODUCT_IMAGE_LIMIT;
  const fileAccept = imageAccept;
  const uploads = useRef(new Map());
  const requestId = useRef(crypto.randomUUID());
  const mounted = useRef(true);
  const [progress, setProgress] = useState('');
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [initial] = useState(() => groupEditor?.draft?.editor || (existingProduct ? productEditorData(existingProduct) : null));
  const [form, setForm] = useState({ ...(initial?.form || initialForm), categoryId: initial?.categoryId || '', size: initial?.size || '', conditionPercent: initial?.conditionPercent ?? '' });
  const [media, setMedia] = useState(initial?.media || []);
  const [coverId, setCoverId] = useState(initial?.coverId || '');
  const [sizeGuide, setSizeGuide] = useState(initial?.sizeGuide || null);
  const [measurements, setMeasurements] = useState(initial?.measurements || []);
  const [defects, setDefects] = useState(initial?.defects || []);
  const [selectedTags, setSelectedTags] = useState(initial?.selectedTags || []);
  const [tagSearch, setTagSearch] = useState('');
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const errorRef = useRef(null);
  const shop = apiShop;

  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  if (!currentUser) return <Navigate to="/login" replace />;
  if (currentUser.role !== 'Shopper') return <Navigate to="/dashboard" replace />;
  if (currentUser.status !== 'active') return <p>Tài khoản hiện không được đăng sản phẩm.</p>;
  if (!shop || shop.status !== 'active') return <div className="mx-auto max-w-3xl rounded-2xl bg-white p-8 text-center">
    <h1 className="text-2xl font-bold">Shop chưa thể đăng sản phẩm</h1>
    <p className="my-4 text-slate-600">Bạn cần có shop đã được duyệt và đang hoạt động.</p>
    <Link to="/shop-management" className="font-semibold text-indigo-600">Xem thông tin shop</Link>
  </div>;

  function update(field, value) { setForm(previous => ({ ...previous, [field]: value })); }
  function addMedia(files) {
    const message = media.length + files.length > maxMedia ? `Chỉ được chọn tối đa ${maxMedia} tệp.` : validateApiImages(files.map(file => ({ file })));
    if (message) { setError(message); return; }
    const additions = files.map(file => ({ id: `PRODUCT_MEDIA_${crypto.randomUUID()}`, file }));
    setMedia(previous => [...previous, ...additions]);
    if (!coverId) setCoverId(additions.find(item => imageTypes.includes(item.file.type))?.id || '');
    setError('');
  }
  function removeMedia(id) {
    const remaining = media.filter(item => item.id !== id);
    setMedia(remaining);
    if (coverId === id) setCoverId(remaining.find(item => imageTypes.includes(item.file.type))?.id || '');
    setDefects(previous => previous.map(item => ({ ...item, mediaIds: item.mediaIds.filter(mediaId => mediaId !== id) })));
  }
  function moveMedia(index, direction) {
    setMedia(previous => {
      const next = [...previous];
      [next[index], next[index + direction]] = [next[index + direction], next[index]];
      return next;
    });
  }
  function updateRow(setRows, id, field, value) {
    setRows(previous => previous.map(row => row.id === id ? { ...row, [field]: value } : row));
  }
  function addDefectMedia(rowId, mediaId) {
    if (!mediaId) return;
    const row = defects.find(item => item.id === rowId);
    if (row.mediaIds.includes(mediaId)) return;
    if (row.mediaIds.length >= maxDefectMedia) { setError(`Mỗi khuyết điểm chỉ được chọn tối đa ${maxDefectMedia} tệp.`); return; }
    setDefects(previous => previous.map(item => item.id === rowId ? { ...item, mediaIds: [...item.mediaIds, mediaId] } : item));
    setError('');
  }
  function removeDefectMedia(rowId, mediaId) {
    setDefects(previous => previous.map(row => row.id === rowId ? { ...row,
      mediaIds: row.mediaIds.filter(id => id !== mediaId), uploadedMedia: row.uploadedMedia.filter(item => item.id !== mediaId) } : row));
  }
  function uploadDefectMedia(rowId, files) {
    if (!files.length) return;
    const row = defects.find(item => item.id === rowId);
    const message = row.mediaIds.length + files.length > maxDefectMedia ? `Mỗi khuyết điểm chỉ được chọn tối đa ${maxDefectMedia} tệp.` : validateApiImages(files.map(file => ({ file })));
    if (message) { setError(message); return; }
    const additions = files.map(file => ({ id: `DEFECT_MEDIA_${crypto.randomUUID()}`, file }));
    setDefects(previous => previous.map(item => item.id === rowId ? { ...item,
      mediaIds: [...item.mediaIds, ...additions.map(entry => entry.id)], uploadedMedia: [...item.uploadedMedia, ...additions] } : item));
    setError('');
  }
  const metadata = item => ({ id: item.id, name: item.file.name, type: item.file.type, size: item.file.size });

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const activeDefects = form.hasDefects ? defects : [];
    const details = { ...form, colors: form.colors.split(',').map(value => value.trim()).filter(Boolean),
      styleTagIds: selectedTags, measurements, defects: activeDefects.map(({ uploadedMedia, ...row }) => ({ ...row, uploadedMedia: uploadedMedia.map(metadata) })),
      media: media.map(metadata), coverMediaId: coverId, sizeGuide: sizeGuide ? metadata(sizeGuide) : null };
    if (!categories.some(item => item.id === Number(form.categoryId))) { setError('Chọn danh mục sản phẩm.'); return; }
    if (form.conditionPercent === '' || !Number.isInteger(Number(form.conditionPercent)) || Number(form.conditionPercent) < 0 || Number(form.conditionPercent) > 100) { setError('Nhập tình trạng theo phần trăm từ 0 đến 100.'); return; }
    if (media.length > maxMedia || activeDefects.some(row => row.mediaIds.length > maxDefectMedia)) { setError('Tối đa 5 ảnh sản phẩm và 5 ảnh cho mỗi khuyết điểm.'); return; }
    const fileError = validateApiImages([...media, ...(sizeGuide ? [sizeGuide] : []), ...activeDefects.flatMap(row => row.uploadedMedia)]);
    if (fileError) { setError(fileError); return; }
    const message = validateProductListing(details);
    if (message) { setError(message); return; }
    const tags = [...new Set([...(existingProduct?.tags || []).filter(tag => !styleTags.some(option => option.label === tag)), ...styleTags.filter(tag => selectedTags.includes(tag.id)).map(tag => tag.label)])];
    if (JSON.stringify(tags).length > 500) { setError('Danh sách tag quá dài. Vui lòng giảm số tag.'); return; }
    if (groupEditor) {
      groupEditor.onPrepare({ details: { ...details, tags },
        files: [...media, ...(sizeGuide ? [sizeGuide] : []), ...activeDefects.flatMap(row => row.uploadedMedia)],
        editor: { form, media, coverId, sizeGuide, measurements, defects, selectedTags,
          categoryId: form.categoryId, size: form.size, conditionPercent: form.conditionPercent } });
      return;
    }
    submitting.current = true;
    setSaving(true);
    setError('');
    try {
      const epoch = tokenStorage.epoch();
      const checkSession = () => {
        if (!mounted.current || tokenStorage.epoch() !== epoch || useStore.getState().currentUser?.id !== currentUser.id) throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng mở lại trang.');
      };
      const files = [...media, ...(sizeGuide ? [sizeGuide] : []), ...activeDefects.flatMap(row => row.uploadedMedia)];
      const body = await buildProductRequest({ ...details, tags }, files, {
        cache: uploads.current, checkSession,
        uploadMany: files => uploadImages(files, 'products', { sessionEpoch: epoch }),
        onProgress: (done, total) => { if (mounted.current) setProgress('Đang chuẩn bị ảnh ' + done + '/' + total); },
      });
      const cleanup = await prepareImageCleanup(existingProduct, body, uploads.current.values(), { checkSession, resolve: urls => resolveImages(urls, { sessionEpoch: epoch }) });
      checkSession(); setProgress('Đang lưu sản phẩm…');
      const result = existingProduct
        ? await productApi.update(existingProduct.id, { ...body, version: existingProduct.version }, { sessionEpoch: epoch })
        : await productApi.create(shop.id, { ...body, clientRequestId: requestId.current }, { sessionEpoch: epoch });
      checkSession();
      queueImageCleanup(currentUser.id, cleanup);
      const product = adaptApiProduct(result);
      if (existingProduct) { onSaved?.(product); return; }
      setCreated(product); requestId.current = crypto.randomUUID(); uploads.current.clear();
      setForm({ ...initialForm, categoryId: '', size: '', conditionPercent: '' }); setMedia([]); setCoverId(''); setSizeGuide(null);
      setMeasurements([]); setDefects([]); setSelectedTags([]); setTagSearch('');
      window.scrollTo({ top: 0, behavior: 'smooth' }); return;
    } catch (failure) {
      if (mounted.current) setError(failure.response?.data?.errors?.includes('CLOUDINARY_NOT_CONFIGURED')
        ? 'Dịch vụ tải ảnh chưa được cấu hình. Vui lòng liên hệ quản trị viên; thông tin bạn nhập vẫn được giữ để thử lại.'
        : getApiError(failure));
    } finally { submitting.current = false; if (mounted.current) { setSaving(false); setProgress(''); } }
  }

  const filteredTags = styleTags.filter(tag => `${tag.label} ${tag.description}`.toLocaleLowerCase('vi').includes(tagSearch.toLocaleLowerCase('vi')));

  return <div className="mx-auto max-w-5xl space-y-6 pb-10">
    {!groupEditor && <Link to="/dashboard" className="inline-flex items-center gap-2 font-semibold text-indigo-600"><ArrowLeft className="h-4 w-4" /> Về trang quản lý</Link>}
    <div><p className="text-sm font-bold text-indigo-600">{shop.name}</p><h1 className="mt-2 text-3xl font-bold text-slate-900">{existingProduct ? 'Chỉnh sửa sản phẩm' : 'Đăng sản phẩm mới'}</h1><p className="mt-2 text-slate-600">Giới thiệu món đồ, số đo thực tế và tình trạng để người mua dễ lựa chọn.</p></div>
    {!existingProduct && !groupEditor && <ShopListingModeSwitch activeMode="single" />}
    {created && <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">Đã đăng “{created.name}”. <Link className="font-bold underline" to={`/product/${created.id}`}>Xem sản phẩm</Link> · <Link className="font-bold underline" to={`/shop/${shop.id}`}>Xem trang shop</Link></div>}
    {error && <div ref={errorRef} tabIndex={-1} role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">{error}</div>}
    <p className="rounded-xl bg-indigo-50 p-4 text-sm text-indigo-700">{groupEditor ? 'Lưu thông tin món vào bản soạn, sau đó lưu toàn bộ bài ở phía trên. Mỗi món được bán riêng.' : 'Mỗi sản phẩm tương ứng một món đồ. Bạn có thể ẩn sản phẩm trong trang quản lý.'}</p>
    {progress && <p role="status" aria-live="polite" className="text-sm font-semibold text-indigo-600">{progress}</p>}
    <form onSubmit={submit}>
      <fieldset disabled={saving} className="min-w-0 space-y-6 disabled:opacity-60">
        <Section title="Ảnh sản phẩm" hint={"Từ 1 đến 5 ảnh JPG, PNG hoặc WebP, mỗi ảnh tối đa 5 MB. Chọn ảnh bìa và sắp xếp thứ tự hiển thị. Việc bỏ ảnh đã lưu có hiệu lực sau khi lưu thay đổi."}>
          <label className="inline-block cursor-pointer rounded-xl border border-dashed border-indigo-300 bg-indigo-50 px-5 py-3 font-semibold text-indigo-700">+ Thêm ảnh ({media.length}/{maxMedia})
            <input disabled={saving || media.length >= maxMedia} type="file" multiple accept={fileAccept} className="sr-only" onChange={event => { addMedia(Array.from(event.target.files || [])); event.target.value = ''; }} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {media.map((item, index) => <div key={item.id} className="space-y-2 rounded-xl border border-slate-200 p-2">
              <LocalPreview file={item.file} label={`Tệp sản phẩm ${index + 1}`} />
              <p className="truncate text-xs text-slate-500" title={item.file.name}>{index + 1}. {item.file.name}</p>
              {imageTypes.includes(item.file.type) && <label className="flex items-center gap-2 text-sm font-semibold"><input type="radio" name="cover" checked={coverId === item.id} onChange={() => setCoverId(item.id)} />Ảnh bìa</label>}
              <div className="flex gap-2">
                <button type="button" disabled={index === 0} onClick={() => moveMedia(index, -1)} aria-label={`Đưa tệp ${index + 1} lên trước`} className="rounded-lg border p-2 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                <button type="button" disabled={index === media.length - 1} onClick={() => moveMedia(index, 1)} aria-label={`Đưa tệp ${index + 1} về sau`} className="rounded-lg border p-2 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                <button type="button" onClick={() => removeMedia(item.id)} aria-label={`Xóa tệp ${index + 1}`} className="ml-auto rounded-lg border p-2 text-red-600"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>)}
          </div>
        </Section>

        <Section title="Thông tin sản phẩm" hint="Các mục có dấu * là bắt buộc.">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold sm:col-span-2">Tên sản phẩm *<input required maxLength={300} value={form.name} onChange={event => update('name', event.target.value)} className={inputClass} /></label>
            <label className="text-sm font-semibold">Giá người bán nhập (₫) *<input required type="number" min="0.01" step="0.01" value={form.price} onChange={event => update('price', event.target.value)} className={inputClass} /></label>
            <SalePricePreview value={form.price} /><label className="text-sm font-semibold">Danh mục *<select required className={inputClass} value={form.categoryId} onChange={event => update('categoryId', event.target.value)}><option value="">Chọn danh mục</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="text-sm font-semibold">Size<input maxLength={50} value={form.size} onChange={event => update('size', event.target.value)} className={inputClass} /></label>
            <label className="text-sm font-semibold">Tình trạng theo phần trăm *<input required type="number" min="0" max="100" step="1" value={form.conditionPercent} onChange={event => update('conditionPercent', event.target.value)} className={inputClass} /></label>
            <label className="text-sm font-semibold sm:col-span-2">Loại trang phục chính *<select required value={form.garmentType} onChange={event => update('garmentType', event.target.value)} className={inputClass}><option value="">Chọn một loại trang phục</option>{garmentTypes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
            <label className="text-sm font-semibold">Thương hiệu<input maxLength={100} placeholder="Không rõ nếu không có thông tin" value={form.brand} onChange={event => update('brand', event.target.value)} className={inputClass} /></label>
            <label className="text-sm font-semibold">Xuất xứ<input maxLength={100} placeholder="Không rõ nếu không có thông tin" value={form.origin} onChange={event => update('origin', event.target.value)} className={inputClass} /></label>
            <label className="text-sm font-semibold">Chất liệu *<input required maxLength={100} placeholder="Ví dụ: Cotton, denim" value={form.material} onChange={event => update('material', event.target.value)} className={inputClass} /></label>
            <label className="text-sm font-semibold">Màu sắc *<input required maxLength={1000} placeholder="Phân cách bằng dấu phẩy: Đen, trắng" value={form.colors} onChange={event => update('colors', event.target.value)} className={inputClass} /></label>
            <label className="text-sm font-semibold sm:col-span-2">Mô tả *<textarea required maxLength={2000} rows={4} value={form.description} onChange={event => update('description', event.target.value)} className={inputClass} placeholder="Phom dáng, họa tiết, cách phối…" /></label>
          </div>
        </Section>

        <Section title="Số đo thực tế" hint="Tùy chọn. Tự đặt tên thông số và đơn vị; khi hiển thị, số đo được làm tròn đến tối đa một chữ số thập phân.">
          {measurements.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="pb-2">Tên thông số</th><th className="pb-2">Đơn vị</th><th className="pb-2">Số đo</th><th><span className="sr-only">Xóa</span></th></tr></thead><tbody>
            {measurements.map((row, index) => <tr key={row.id}>
              <td className="min-w-40 pr-2 pb-2"><input aria-label={`Tên thông số ${index + 1}`} required maxLength={80} className={inputClass} value={row.name} onChange={event => updateRow(setMeasurements, row.id, 'name', event.target.value)} placeholder="Dài áo, vòng eo…" /></td>
              <td className="min-w-20 pr-2 pb-2"><input aria-label={`Đơn vị ${index + 1}`} required maxLength={20} className={inputClass} value={row.unit} onChange={event => updateRow(setMeasurements, row.id, 'unit', event.target.value)} /></td>
              <td className="min-w-28 pr-2 pb-2"><input aria-label={`Số đo ${index + 1}`} required type="number" min="0" step="any" className={inputClass} value={row.value} onChange={event => updateRow(setMeasurements, row.id, 'value', event.target.value)} /></td>
              <td><button type="button" aria-label={`Xóa thông số ${index + 1}`} onClick={() => setMeasurements(previous => previous.filter(item => item.id !== row.id))} className="p-2 text-red-600"><Trash2 className="h-4 w-4" /></button></td>
            </tr>)}
          </tbody></table></div>}
          <button type="button" disabled={measurements.length >= 30} onClick={() => setMeasurements(previous => [...previous, newMeasurement()])} className="inline-flex items-center gap-2 font-semibold text-indigo-600 disabled:opacity-40"><Plus className="h-4 w-4" /> Thêm thông số</button>
          <div className="border-t border-slate-100 pt-4">
            <label className="block text-sm font-semibold">Ảnh hướng dẫn đo / bảng size (tùy chọn)<input type="file" accept={imageAccept} className={inputClass} onChange={event => {
              const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
              const message = validateApiImages([{ file }]); if (message) { setError(message); return; }
              setSizeGuide({ id: `SIZE_GUIDE_${crypto.randomUUID()}`, file }); setError('');
            }} /></label>
            {sizeGuide && <div className="mt-3 max-w-xs space-y-2"><LocalPreview file={sizeGuide.file} label="Ảnh hướng dẫn đo" /><button type="button" onClick={() => setSizeGuide(null)} className="text-sm font-semibold text-red-600">Xóa ảnh hướng dẫn đo</button></div>}
          </div>
        </Section>

        <Section title="Tình trạng và khuyết điểm" hint="Mỗi khuyết điểm được ghi riêng để người mua dễ kiểm tra.">
          <label className="block text-sm font-semibold">Tình trạng tổng thể *<select required className={inputClass} value={form.condition} onChange={event => update('condition', event.target.value)}><option value="">Chọn tình trạng</option>{conditionLevels.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          <fieldset className="space-y-2"><legend className="mb-2 text-sm font-semibold">Sản phẩm có khuyết điểm không? *</legend>
            <label className="mr-5 inline-flex items-center gap-2"><input required type="radio" name="defect-status" checked={form.hasDefects === false} onChange={() => update('hasDefects', false)} />Không ghi nhận khuyết điểm</label>
            <label className="inline-flex items-center gap-2"><input required type="radio" name="defect-status" checked={form.hasDefects === true} onChange={() => { update('hasDefects', true); if (!defects.length) setDefects([newDefect()]); }} />Có khuyết điểm</label>
          </fieldset>
          {form.hasDefects && <div className="space-y-4">
            {defects.map((row, index) => <div key={row.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
              <div className="mb-3 flex items-center justify-between"><h3 className="font-bold">Khuyết điểm {index + 1}</h3><button type="button" aria-label={`Xóa khuyết điểm ${index + 1}`} onClick={() => setDefects(previous => previous.filter(item => item.id !== row.id))} className="p-2 text-red-600"><Trash2 className="h-4 w-4" /></button></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">Loại khuyết điểm *<select className={inputClass} value={row.type} onChange={event => updateRow(setDefects, row.id, 'type', event.target.value)}>{issueTypes.map(value => <option key={value}>{value}</option>)}</select></label>
                <label className="text-sm font-semibold">Vị trí *<input required maxLength={80} className={inputClass} value={row.location} placeholder="Ví dụ: Cổ áo, gấu quần trái" onChange={event => updateRow(setDefects, row.id, 'location', event.target.value)} /></label>
                <label className="text-sm font-semibold">Mức độ *<select className={inputClass} value={row.severity} onChange={event => updateRow(setDefects, row.id, 'severity', event.target.value)}>{issueSeverities.map(value => <option key={value}>{value}</option>)}</select></label>
                <div className="space-y-2 sm:col-span-2">
                  <label className="block text-sm font-semibold">Ảnh minh họa ({row.mediaIds.length}/{maxDefectMedia})<select aria-label={`Thêm tệp có sẵn cho khuyết điểm ${index + 1}`} disabled={row.mediaIds.length >= maxDefectMedia} className={inputClass} value="" onChange={event => addDefectMedia(row.id, event.target.value)}><option value="">Chọn thêm ảnh sản phẩm có sẵn</option>{media.filter(item => !row.mediaIds.includes(item.id)).map(item => <option key={item.id} value={item.id}>{item.file.type.startsWith('video/') ? 'Video' : 'Ảnh'}: {item.file.name}</option>)}</select></label>
                  <label className="inline-block cursor-pointer rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">
                    + Tải ảnh mới lên
                    <input type="file" multiple disabled={row.mediaIds.length >= maxDefectMedia} aria-label={`Tải ảnh mới cho khuyết điểm ${index + 1}`} accept={fileAccept} className="sr-only" onChange={event => { uploadDefectMedia(row.id, Array.from(event.target.files || [])); event.target.value = ''; }} />
                  </label>
                  <p className="text-xs text-slate-500">{"Tối đa 5 ảnh mỗi khuyết điểm. JPG, PNG, WebP tối đa 5 MB mỗi ảnh."}</p>
                  {!row.mediaIds.length && <p className="text-sm text-slate-500">Không chọn ảnh minh họa.</p>}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{row.mediaIds.map((mediaId, fileIndex) => {
                    const item = row.uploadedMedia.find(entry => entry.id === mediaId) || media.find(entry => entry.id === mediaId);
                    return item && <div key={mediaId} className="space-y-2 rounded-xl border border-slate-200 bg-white p-2">
                      <LocalPreview file={item.file} label={`Tệp ${fileIndex + 1} minh họa khuyết điểm ${index + 1}`} />
                      <p className="truncate text-xs text-slate-500" title={item.file.name}>{item.file.name}</p>
                      <button type="button" onClick={() => removeDefectMedia(row.id, mediaId)} className="text-sm font-semibold text-red-600" aria-label={`Xóa tệp ${fileIndex + 1} của khuyết điểm ${index + 1}`}>Xóa tệp</button>
                    </div>;
                  })}</div>
                </div>
                <label className="text-sm font-semibold sm:col-span-2">Ghi chú ngắn (tùy chọn)<input maxLength={200} className={inputClass} value={row.note} placeholder="Ví dụ: Vết nhỏ khoảng 1 cm, đã giặt" onChange={event => updateRow(setDefects, row.id, 'note', event.target.value)} /></label>
              </div>
            </div>)}
            <button type="button" disabled={defects.length >= 30} onClick={() => setDefects(previous => [...previous, newDefect()])} className="inline-flex items-center gap-2 font-semibold text-indigo-600 disabled:opacity-40"><Plus className="h-4 w-4" /> Thêm khuyết điểm</button>
          </div>}
        </Section>

        <Section title="Style-tag" hint="Chọn ít nhất một tag. Có thể kết hợp nhiều phong cách, phom dáng và chất liệu.">
          <label className="block text-sm font-semibold">Tìm tag<input type="search" className={inputClass} value={tagSearch} onChange={event => setTagSearch(event.target.value)} placeholder="Y2K, denim, tối giản…" /></label>
          <p className="text-sm font-semibold text-indigo-600">Đã chọn {selectedTags.length} / 50 tag</p>
          {!!selectedTags.length && <div className="flex flex-wrap gap-2">{styleTags.filter(tag => selectedTags.includes(tag.id)).map(tag => <button key={tag.id} type="button" onClick={() => setSelectedTags(previous => previous.filter(id => id !== tag.id))} aria-label={`Bỏ chọn ${tag.label}`} className="rounded-full bg-indigo-100 px-3 py-1.5 text-sm font-semibold text-indigo-700">{tag.label} ×</button>)}</div>}
          <div className="grid max-h-96 gap-3 overflow-y-auto p-1 sm:grid-cols-2">
            {filteredTags.map(tag => <label key={tag.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${selectedTags.includes(tag.id) ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200'}`}>
              <input type="checkbox" className="mt-1" checked={selectedTags.includes(tag.id)} onChange={event => setSelectedTags(previous => event.target.checked ? [...previous, tag.id] : previous.filter(id => id !== tag.id))} />
              <span><span className="block text-sm font-bold">{tag.label}</span><span className="mt-1 block text-xs text-slate-500">{tag.description}</span></span>
            </label>)}
            {!filteredTags.length && <p className="p-3 text-sm text-slate-500">Không tìm thấy tag phù hợp.</p>}
          </div>
        </Section>
        <div className="flex flex-wrap items-center justify-end gap-4">{(existingProduct || groupEditor) && <button type="button" onClick={onCancel} className="rounded-xl border px-5 py-3">Hủy chỉnh sửa</button>}{!groupEditor && <Link to={`/shop/${shop.id}`} className="font-semibold text-slate-600">Xem trang shop</Link>}<button type="submit" className="rounded-xl bg-indigo-600 px-7 py-3.5 font-bold text-white hover:bg-indigo-700 disabled:opacity-50">{groupEditor ? 'Lưu thông tin món vào bài' : saving ? 'Đang lưu…' : existingProduct ? 'Lưu thay đổi' : 'Đăng sản phẩm'}</button></div>
      </fieldset>
    </form>
  </div>;
}
