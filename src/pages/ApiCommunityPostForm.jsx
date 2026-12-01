import SalePricePreview from '../components/SalePricePreview';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ImagePlus, Video } from 'lucide-react';
import useStore from '../store/useStore';
import { communityApi } from '../api/communityApi.js';
import { shopApi } from '../api/shopApi.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { communityId } from '../lib/communityAdapter.js';
import { communityCanPost, communityDraft, communityDraftSignature, communityError, communityImageAccept, communityMediaType, communityPostForm, validateCommunityImages } from '../lib/communityWrite.js';
import { adaptShop } from '../lib/shopAdapter.js';
import { styleTags } from '../data/productOptions.js';
import { useApiResource } from '../lib/useApiResource.js';
import ApiResourceState from '../components/ApiResourceState';
import CommunityAttachmentPicker from '../components/CommunityAttachmentPicker';
import ProductMedia from '../components/ProductMedia';
import PassVerificationGate from '../components/PassVerificationGate';
import { shippingSettingsApi } from '../api/shippingSettingsApi';
import './community-post-editor.css';

const input = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2';
const button = 'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-40';
export default function ApiCommunityPostForm() {
  const user = useStore(state => state.currentUser), location = useLocation();
  const { id } = useParams();
  if (!user) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  if (!communityCanPost(user)) return <p role="alert">Tài khoản không có quyền đăng bài cộng đồng.</p>;
  return id ? <EditLoader key={`${user.id}:${id}:${tokenStorage.epoch()}`} id={id} user={user} /> : <Editor key={`${user.id}:${tokenStorage.epoch()}:${location.search}`} user={user} />;
}
function EditLoader({ id, user }) {
  const load = useCallback(signal => communityApi.detail(null, id, signal), [id]);
  const resource = useApiResource(load, !!communityId(id));
  if (!communityId(id)) return <p role="alert">ID bài viết không hợp lệ.</p>;
  if (!resource.data) return <ApiResourceState resource={resource} missing="Bài không tồn tại hoặc bạn không thể xem bài này." />;
  if (resource.data.author?.id !== user.id) return <p role="alert">Bạn chỉ được sửa bài của mình.</p>;
  if (resource.data.hiddenByAdmin) return <p role="alert">Bài đang bị quản trị viên ẩn, không thể chỉnh sửa.</p>;
  return <Editor key={resource.data.version} user={user} post={resource.data} />;
}
function videoDuration(file) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video'), url = URL.createObjectURL(file);
    const finish = error => { clearTimeout(timer); video.onloadedmetadata = null; video.onerror = null; video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); if (error) reject(error); else resolve(); };
    const timer = setTimeout(() => finish(new Error('Không đọc được thời lượng video. Chọn MP4 H.264 tối đa 60 giây.')), 10000);
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) && video.duration > 0 && video.duration <= 60 ? null : new Error('Video phải có thời lượng không quá 60 giây.'));
    video.onerror = () => finish(new Error('Không đọc được video. Hãy dùng MP4 H.264 và âm thanh AAC nếu có.'));
    video.preload = 'metadata'; video.src = url;
  });
}
function Preview({ item }) {
  const [url, setUrl] = useState(item.sourceUrl || '');
  useEffect(() => { if (!item.file) return; const next = URL.createObjectURL(item.file); setUrl(next); return () => URL.revokeObjectURL(next); }, [item.file]);
  return <ProductMedia src={url} type={item.mediaType === 'VIDEO' ? 'video/mp4' : 'image/jpeg'} alt="Tệp đã chọn" className="community-editor-preview" />;
}
function Editor({ user, post }) {
  const loadProvinces = useCallback(signal => shippingSettingsApi.provinces(signal), []);
  const provinces = useApiResource(loadProvinces);
  const navigate = useNavigate(); const [search] = useSearchParams();
  const type = post?.postType || (user.role === 'Shopper' || ['other', 'spot'].includes(search.get('type')) ? 'OTHER' : 'PASS');
  const uploadId = useId();
  const [values, setValues] = useState(() => communityDraft(post));
  const [media, setMedia] = useState(() => (post?.media || []).map(m => ({ ...m, key: `existing-${m.id}` })));
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [reading, setReading] = useState(false), [conflict, setConflict] = useState(false);
  const intent = useRef(null), lock = useRef(false), active = useRef(true), readLock = useRef(false), fileGeneration = useRef(0);
  const epoch = tokenStorage.epoch();
  const prefillId = communityId(search.get('storeId'));
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const ownLoad = useCallback(async signal => {
    try { const raw = await shopApi.me(signal); return adaptShop(await shopApi.detail(raw.id, signal)); }
    catch (caught) { if (caught.response?.status === 404) return null; throw caught; }
  }, []);
  const own = useApiResource(ownLoad, user.role === 'Shopper', `${user.id}:${epoch}`);
  const prefillLoad = useCallback(signal => shopApi.detail(prefillId, signal).then(adaptShop), [prefillId]);
  const prefill = useApiResource(prefillLoad, !!prefillId && type === 'OTHER');
  const valid = () => active.current && epoch === tokenStorage.epoch();
  const change = (key, value) => { setValues(previous => ({ ...previous, [key]: value })); setError(''); };
  const changeMedia = (key, patch) => setMedia(previous => previous.map(m => m.key === key ? { ...m, ...patch } : m));
  const ownedStoreIds = own.data ? [Number(own.data.id)] : [];
  async function chooseFiles(event) {
    const files = [...(event.target.files || [])]; event.target.value = '';
    if (!files.length || readLock.current || lock.current) return;
    const initial = files.map(file => ({ key: crypto.randomUUID(), file, mediaType: communityMediaType(file), caption: '' }));
    const invalid = validateCommunityImages([...media, ...initial]); if (invalid) { setError(invalid); return; }
    readLock.current = true; setReading(true); setError(''); const generation = ++fileGeneration.current;
    try {
      for (const file of files) if (file.type === 'video/mp4') await videoDuration(file);
      if (!valid() || generation !== fileGeneration.current) return;
      const shop = type === 'OTHER' && prefill.data && (user.role !== 'Shopper' || ownedStoreIds.includes(prefill.data.id)) ? prefill.data : null;
      setMedia(previous => [...previous, ...initial.map(m => ({ ...m, store: shop, product: null }))]);
    } catch (caught) { if (valid()) setError(caught.message); }
    finally { readLock.current = false; if (valid()) setReading(false); }
  }
  function move(index, delta) { setMedia(items => { const next = [...items]; [next[index], next[index + delta]] = [next[index + delta], next[index]]; return next; }); }
  async function submit(event) {
    event.preventDefault(); if (lock.current || readLock.current || conflict) return;
    setError(''); let body;
    try {
      const signature = communityDraftSignature(type, values, media);
      if (intent.current?.signature !== signature) intent.current = { signature, id: crypto.randomUUID() };
      body = communityPostForm(type, values, media, { role: user.role, ownedStoreIds, requestId: intent.current.id, version: post?.version });
    } catch (caught) { setError(caught.message); return; }
    lock.current = true; setBusy(true);
    try {
      const result = post ? await communityApi.update(post.id, body, { sessionEpoch: epoch }) : await communityApi.create(type, body, { sessionEpoch: epoch });
      if (valid()) navigate(result.path, { replace: true, state: { from: prefillId ? `/shop/${prefillId}?tab=spot` : '/community' } });
    } catch (caught) {
      if (valid()) { setError(communityError(caught)); if (post && caught.response?.status === 409) setConflict(true); }
    } finally { lock.current = false; if (valid()) setBusy(false); }
  }
  const uploadDisabled = busy || reading || conflict || media.length >= 10 || (type === 'OTHER' && !!prefillId && prefill.loading);
  const content = <main className="community-post-editor" data-post-type={type}>
    {(post || prefillId) && <Link to={post?.path || `/shop/${prefillId}?tab=spot`} className="community-editor-back"><ArrowLeft size={15} aria-hidden="true" />{post ? 'Về bài viết' : 'Về shop'}</Link>}
    <header className="community-editor-header"><p className="community-editor-eyebrow">{type === 'PASS' ? 'THÊM MỘT VÒNG ĐỜI' : 'CHIA SẺ CÙNG DOOSII'}</p><h1>{post ? 'Chỉnh sửa bài viết' : type === 'PASS' ? 'Đăng món PASS' : 'Đăng bài cộng đồng'}</h1><p>{type === 'PASS' ? 'Cho món đồ một cơ hội gặp người chủ mới.' : 'Kể một câu chuyện, chia sẻ phong cách hoặc góc shop cậu yêu thích.'}</p></header>
    {prefillId && type === 'OTHER' && <div className="rounded-xl bg-indigo-50 p-3 text-sm"><ApiResourceState resource={prefill} />{prefill.data && <p>Chia sẻ về <strong>{prefill.data.name}</strong>. Shop sẽ được gắn vào từng ảnh/video mới bạn chọn.{user.role === 'Shopper' && !ownedStoreIds.includes(prefillId) && ' Bạn chỉ được gắn shop của mình.'}</p>}</div>}
    {user.role === 'Shopper' && !own.notFound && own.error && <ApiResourceState resource={own} />}
    <form onSubmit={submit} className="community-editor-form" aria-label={post ? 'Chỉnh sửa bài viết' : type === 'PASS' ? 'Đăng món PASS' : 'Đăng bài cộng đồng'}>
      <fieldset disabled={busy || reading || conflict} className="community-editor-fields disabled:opacity-60">
        <div className="community-editor-copy"><label className="grid gap-2">Tiêu đề bài viết<input className={input} required maxLength={150} placeholder="Cậu muốn chia sẻ điều gì?" value={values.title} onChange={event => change('title', event.target.value)} /></label>
        <label className="grid gap-2">Nội dung bài viết<textarea className={`${input} community-editor-body`} required rows={6} maxLength={5000} placeholder="Viết câu chuyện của cậu tại đây…" value={values.postDescription} onChange={event => change('postDescription', event.target.value)} /></label></div>
        {type === 'PASS' && <section className="community-editor-pass-section space-y-4 rounded-xl border border-indigo-100 p-4"><h2 className="text-xl font-bold">Sản phẩm cần pass</h2>
          <h3 className="font-bold">Nơi gửi và phí vận chuyển</h3><ApiResourceState resource={provinces} />
          <label className="grid gap-1">Tỉnh/thành gửi hàng<select required className={input} value={values.senderProvinceCode} onChange={e => change('senderProvinceCode', e.target.value)}><option value="">Chọn tỉnh/thành</option>{provinces.data?.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
          <label className="grid gap-1">Địa chỉ gửi hàng<textarea required maxLength={500} className={input} value={values.senderAddress} onChange={e => change('senderAddress', e.target.value)} /></label>
          <div className="grid gap-3 sm:grid-cols-2">{[['sameProvinceFee','Phí ship cùng tỉnh/thành (₫)'],['otherProvinceFee','Phí ship khác tỉnh/thành (₫)']].map(([key,label]) => <label key={key}>{label}<input className={input} required type="number" min="0" max="100000000" step="1" value={values[key]} onChange={e => change(key,e.target.value)} /></label>)}</div>
          <p className="text-sm text-slate-500">Người bán tự gửi hàng và nhập hãng / mã vận đơn. Phí này sẽ được chốt với khách trước khi đặt; chỉnh bài không đổi đơn cũ. Địa chỉ gửi không hiển thị trên bảng tin công khai, nhưng được cung cấp trong báo giá cho người mua đã đăng nhập.</p>
          <label className="grid gap-1">Tên sản phẩm<input className={input} required maxLength={300} value={values.productName} onChange={event => change('productName', event.target.value)} /></label>
          <label className="grid gap-1">Mô tả sản phẩm (tùy chọn)<textarea className={input} rows={3} maxLength={2000} value={values.productDescription} onChange={event => change('productDescription', event.target.value)} /></label>
          <div className="grid gap-3 sm:grid-cols-3"><label>Giá người bán nhập (₫)<input className={input} required type="number" min="0.01" step="0.01" value={values.price} onChange={event => change('price', event.target.value)} /></label><SalePricePreview value={values.price} /><label>Size<input className={input} required maxLength={50} value={values.size} onChange={event => change('size', event.target.value)} /></label><label>Độ mới (%)<input className={input} required type="number" min="0" max="100" step="1" value={values.conditionPercent} onChange={event => change('conditionPercent', event.target.value)} /></label></div>
          <label className="grid gap-1">Khuyết điểm<select required className={input} value={values.defectsMode} onChange={event => change('defectsMode', event.target.value)}><option value="">Chọn tình trạng</option><option value="none">Không có</option><option value="has">Có khuyết điểm</option></select></label>
          {values.defectsMode === 'has' && <label className="grid gap-1">Mô tả khuyết điểm<textarea className={input} required maxLength={2000} value={values.defects} onChange={event => change('defects', event.target.value)} /></label>}
          <fieldset><legend className="mb-2 font-semibold">Phong cách (chọn ít nhất một)</legend><div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">{styleTags.map(tag => <label key={tag.id} className="rounded-lg border px-2 py-1 text-sm"><input type="checkbox" checked={values.tags.includes(tag.id)} onChange={event => change('tags', event.target.checked ? [...values.tags, tag.id] : values.tags.filter(id => id !== tag.id))} /> {tag.label}</label>)}</div></fieldset>
          <div className="space-y-2"><h3 className="font-semibold">Số đo (tùy chọn)</h3>{values.measurements.map((row, i) => <div key={i} className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]">{[['name', 'Tên số đo'], ['unit', 'Đơn vị'], ['value', 'Giá trị']].map(([key, label]) => <input key={key} aria-label={`${label} ${i + 1}`} className={input} required maxLength={key === 'name' ? 80 : 20} type={key === 'value' ? 'number' : 'text'} min={key === 'value' ? '0.000001' : undefined} step={key === 'value' ? 'any' : undefined} value={row[key]} onChange={event => change('measurements', values.measurements.map((m, index) => index === i ? { ...m, [key]: event.target.value } : m))} />)}<button type="button" className={button} onClick={() => change('measurements', values.measurements.filter((_, index) => i !== index))}>Bỏ số đo {i + 1}</button></div>)}<button type="button" className={button} disabled={values.measurements.length >= 30} onClick={() => change('measurements', [...values.measurements, { name: '', unit: 'cm', value: '' }])}>Thêm số đo</button></div>
          <p className="text-sm text-slate-500">Tối đa 10 bài PASS trong 24 giờ. Bài PASS dùng ảnh/video của món đồ, không gắn shop hay sản phẩm của shop.</p>
        </section>}
        <div className="community-editor-upload"><div className="community-editor-upload-heading"><strong>Ảnh và video</strong><span aria-live="polite">{media.length}/10 tệp</span></div>
          <label className="community-editor-dropzone" htmlFor={uploadId} aria-disabled={uploadDisabled}><input id={uploadId} className="sr-only" type="file" multiple accept={communityImageAccept} onChange={chooseFiles} disabled={uploadDisabled} aria-label="Chọn ảnh và video" aria-describedby={`${uploadId}-help`} /><span className="community-editor-upload-icons" aria-hidden="true"><ImagePlus size={30} strokeWidth={1.4} /><Video size={24} strokeWidth={1.4} /></span><strong>{media.length >= 10 ? 'Đã đủ 10 ảnh/video' : prefillId && prefill.loading ? 'Đang tải thông tin shop…' : media.length ? 'Thêm ảnh hoặc video' : 'Chọn ảnh hoặc video'}</strong><span>Có thể chọn nhiều tệp</span></label>
          <div id={`${uploadId}-help`} className="community-editor-upload-help"><p>Ảnh JPG/PNG/WebP tối đa 5 MB.</p><p>Tối đa 2 video MP4 H.264, mỗi video 50 MB và 60 giây.</p><p>{type === 'PASS' ? 'Cần ít nhất một ảnh.' : 'Có thể đăng chỉ có chữ.'}</p></div>
        </div>
        <div className="community-editor-media-grid">{media.map((item, index) => <article key={item.key} aria-label={`Media ${index + 1}`} className="community-editor-media-card space-y-3"><div className="community-editor-media-heading"><p className="text-sm font-semibold">{index + 1}. {item.mediaType === 'VIDEO' ? 'Video' : 'Ảnh'}{index === 0 ? ' · Hiển thị đầu tiên' : ''}</p>{item.file?.name && <p className="community-editor-file-name">{item.file.name}</p>}</div><Preview item={item} />
          <label className="grid gap-1 text-sm">Chú thích {index + 1}<textarea className={input} rows={2} maxLength={1000} value={item.caption || ''} onChange={event => changeMedia(item.key, { caption: event.target.value })} /></label>
          <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={index === 0} onClick={() => move(index, -1)}>Đưa lên</button><button type="button" className={button} disabled={index === media.length - 1} onClick={() => move(index, 1)}>Đưa xuống</button><button type="button" className={`${button} text-red-700`} onClick={() => setMedia(items => items.filter(m => m.key !== item.key))}>Bỏ tệp {index + 1}</button></div>
          {type === 'OTHER' && <><p className="text-sm">{item.attachmentUnavailable ? 'Liên kết không còn công khai. Hãy bỏ hoặc chọn lại.' : item.product ? `Sản phẩm: ${item.product.title} · ${item.store?.name}` : item.store ? `Shop: ${item.store.name}` : 'Chưa gắn shop/sản phẩm'}</p><button type="button" className={button} onClick={() => changeMedia(item.key, { expanded: !item.expanded })}>{item.expanded ? 'Đóng chọn liên kết' : 'Chọn shop / sản phẩm'}</button>{item.expanded && <CommunityAttachmentPicker item={item} user={user} ownShop={own.data} onChange={patch => changeMedia(item.key, patch)} />}</>}
        </article>)}</div>
      </fieldset>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
      {conflict && <div className="space-y-2"><p>Bài đã được sửa ở nơi khác. Nội dung đang nhập vẫn giữ trên trang này; hãy sao chép phần cần giữ trước khi tải lại.</p><button type="button" className={button} onClick={() => window.location.reload()}>Tải bản mới nhất</button></div>}
      {(busy || reading) && <p role="status">{reading ? 'Đang kiểm tra video…' : 'Đang lưu bài và tải media…'}</p>}
      <div className="community-editor-footer"><button type="submit" disabled={busy || reading || conflict} className="community-editor-submit">{busy ? 'Đang lưu…' : post ? 'Lưu thay đổi' : 'Đăng bài'}<ArrowRight size={16} aria-hidden="true" /></button></div>
    </form>
  </main>;
  return type === 'PASS' ? <PassVerificationGate>{content}</PassVerificationGate> : content;
}
