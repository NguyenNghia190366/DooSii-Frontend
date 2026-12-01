import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { CheckCircle2, Store, UploadCloud } from 'lucide-react';
import useStore from '../store/useStore';
import { oldDistricts, newWards } from '../data/hoChiMinhLocations';
import { prepareImageCleanup, queueImageCleanup } from '../lib/imageCleanup';
import { uploadImages, resolveImages, validateUploadImage } from '../api/uploadApi';
import { uploadPendingImages } from '../lib/imageBatchUpload';
import { getApiError } from '../api/axiosClient';
import { tokenStorage } from '../api/tokenStorage';
import ShopMediaPicker from '../components/ShopMediaPicker';

const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';
const labelClass = 'block space-y-2 text-sm font-semibold text-slate-700';

export default function ShopApplicationForm() {
  const currentUser = useStore(state => state.currentUser);
  const applications = useStore(state => state.shopApplications);
  const submitShopApplication = useStore(state => state.submitShopApplication);
  const loadShopApplication = useStore(state => state.loadShopApplication);
  const deleteShopApplication = useStore(state => state.deleteShopApplication);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(false);
  const [retainedMedia, setRetainedMedia] = useState([]);
  const [retainedFront, setRetainedFront] = useState(null);
  const [retainedBack, setRetainedBack] = useState(null);
  const [addressText, setAddressText] = useState(null);
  const uploaded = useRef({ epoch: null, stores: new Map(), kyc: new Map() });
  const sending = useRef(false);
  const mounted = useRef(true);
  const [progress, setProgress] = useState('');
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [form, setForm] = useState({
    fullname: currentUser?.fullname || '',
    phone: currentUser?.phone || '',
    email: currentUser?.email || '',
    shopName: '',
    addressType: 'old',
    area: '',
    detail: '',
    lat: '',
    lng: '',
    establishedDate: '',
    taxCode: '',
    agreed: false,
  });
  const [shopFiles, setShopFiles] = useState([]);
  const [frontFile, setFrontFile] = useState(null);
  const [backFile, setBackFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadShopApplication().then(result => {
      if (!cancelled) { setLoadError(result.success ? '' : result.error); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [loadShopApplication, currentUser?.id]);

  if (!currentUser) return <Navigate to="/login" replace />;
  if (!['CasualUser', 'Shopper'].includes(currentUser.role)) return <Navigate to="/dashboard" replace />;

  const latest = [...applications].reverse().find(item => item.userId === currentUser.id);
  const blocked = latest?.status === 'approved' || currentUser.role === 'Shopper' || (latest?.status === 'pending' && !editing);
  const areas = form.addressType === 'old' ? oldDistricts : newWards;
  const update = (name, value) => setForm(previous => ({ ...previous, [name]: value }));

  const handleSubmit = async event => {
    event.preventDefault();
    setError('');
    if (busy || sending.current) return;
    if (![form.fullname, form.phone, form.email, form.shopName, form.establishedDate, form.taxCode, ...(addressText !== null ? [addressText] : [form.area, form.detail])].every(value => value.trim())) {
      return setError('Vui lòng điền đầy đủ các thông tin bắt buộc.');
    }
    if (!form.agreed) return setError('Vui lòng xác nhận Chính sách Bảo mật trước khi gửi.');
    if (shopFiles.length + retainedMedia.length < 1 || shopFiles.length + retainedMedia.length > 8) return setError('Chọn từ 1 đến 8 ảnh shop.');
    if ((!frontFile && !retainedFront?.url) || (!backFile && !retainedBack?.url)) return setError('Cần ảnh hai mặt CCCD.');
    try { [...shopFiles, frontFile, backFile].filter(Boolean).forEach(validateUploadImage); }
    catch (caught) { return setError(caught.message); }
    if (addressText === null && !areas.includes(form.area.trim())) return setError('Vui lòng chọn địa bàn trong danh sách gợi ý.');
    const phone = form.phone.trim();
    if (!/^(?:0|\+84)\d{9}$/.test(phone)) return setError('Số điện thoại Việt Nam không hợp lệ.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError('Email không hợp lệ.');
    if (form.establishedDate > new Date().toISOString().slice(0, 10)) return setError('Ngày thành lập không thể ở tương lai.');
    if (form.lat.trim() !== '' || form.lng.trim() !== '') {
      const lat = Number(form.lat);
      const lng = Number(form.lng);
      if (!form.lat.trim() || !form.lng.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) ||
          lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return setError('Hãy nhập cả kinh độ và vĩ độ hợp lệ, hoặc để trống cả hai.');
      }
    }

    sending.current = true;
    setBusy(true);
    const epoch = tokenStorage.epoch();
    const checkSession = () => {
      if (!mounted.current || tokenStorage.epoch() !== epoch || useStore.getState().currentUser?.id !== currentUser.id) throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng mở lại trang.');
    };
    if (uploaded.current.epoch !== epoch) uploaded.current = { epoch, stores: new Map(), kyc: new Map() };
    try {
      const prepare = async (files, folder) => uploadPendingImages(files, {
        cache: uploaded.current[folder], checkSession,
        uploadMany: batch => uploadImages(batch, folder, { sessionEpoch: epoch }),
        onProgress: (done, total) => setProgress(`Đang tải ${folder === 'stores' ? 'ảnh shop' : 'ảnh CCCD'} ${done}/${total}…`),
      });
      const shopResults = await prepare(shopFiles, 'stores');
      const identityFiles = [frontFile, backFile].filter(Boolean);
      const identityResults = await prepare(identityFiles, 'kyc');
      const identity = new Map(identityFiles.map((file, index) => [file, identityResults[index]]));
      const metadata = (file, result) => {
        return { id: result.publicId || result.url, url: result.url, name: file.name, type: file.type, size: file.size };
      };
      const media = [...retainedMedia, ...shopFiles.map((file, index) => metadata(file, shopResults[index]))];
      const cccdFront = frontFile ? metadata(frontFile, identity.get(frontFile)) : retainedFront;
      const cccdBack = backFile ? metadata(backFile, identity.get(backFile)) : retainedBack;
      checkSession();
      const cleanup = await prepareImageCleanup(latest, { media, cccdFront, cccdBack }, [...uploaded.current.stores.values(), ...uploaded.current.kyc.values()], { checkSession, resolve: urls => resolveImages(urls, { sessionEpoch: epoch }) });
      checkSession(); setProgress('Đang lưu hồ sơ…');
      const result = await submitShopApplication({
        fullname: form.fullname.trim(),
        phone,
        email: form.email.trim(),
        shopName: form.shopName.trim(),
        address: {
          type: form.addressType,
          province: addressText !== null ? '' : 'TP. Hồ Chí Minh',
          area: addressText !== null ? '' : form.area.trim(),
          detail: addressText !== null ? addressText.trim() : form.detail.trim(),
        },
        location: form.lat.trim() ? { lat: Number(form.lat), lng: Number(form.lng) } : null,
        establishedDate: form.establishedDate,
        taxCode: form.taxCode.trim(),
        media,
        cccdFront,
        cccdBack,
        acceptedPrivacyPolicyAt: new Date().toISOString(),
      }, !!latest);
      checkSession();
      if (!result.success) throw new Error(result.error);
      queueImageCleanup(currentUser.id, cleanup);
      setCreated(true);
      setEditing(false);
    } catch (caught) {
      if (mounted.current) setError(getApiError(caught));
    } finally {
      sending.current = false;
      if (mounted.current) { setBusy(false); setProgress(''); }
    }
  };

  const startEdit = () => {
    setForm(previous => ({ ...previous, fullname: latest.fullname, phone: latest.phone, email: latest.email,
      shopName: latest.shopName, addressType: latest.address.type, establishedDate: latest.establishedDate,
      taxCode: latest.taxCode, lat: latest.location?.lat?.toString() || '', lng: latest.location?.lng?.toString() || '', agreed: false }));
    setAddressText(latest.address.detail);
    setRetainedMedia(latest.media);
    setRetainedFront(latest.cccdFront);
    setRetainedBack(latest.cccdBack);
    setShopFiles([]); setFrontFile(null); setBackFile(null);
    setEditing(true); setCreated(false); setError('');
  };
  const handleDelete = async () => {
    if (busy || sending.current || !window.confirm('Hủy hồ sơ đăng ký mở shop này?')) return;
    sending.current = true; setBusy(true); setError('');
    const epoch = tokenStorage.epoch();
    const checkSession = () => {
      if (!mounted.current || tokenStorage.epoch() !== epoch || useStore.getState().currentUser?.id !== currentUser.id) throw new Error('Phiên đăng nhập đã thay đổi.');
    };
    try {
      const cleanup = await prepareImageCleanup(latest, null, [...uploaded.current.stores.values(), ...uploaded.current.kyc.values()], { checkSession, resolve: urls => resolveImages(urls, { sessionEpoch: epoch }) });
      checkSession();
      const result = await deleteShopApplication(); checkSession();
      if (!result.success) throw new Error(result.error);
      queueImageCleanup(currentUser.id, cleanup);
      setCreated(false); setEditing(false); setRetainedMedia([]); setRetainedFront(null); setRetainedBack(null); setAddressText(null);
    } catch (caught) { if (mounted.current) setError(getApiError(caught)); }
    finally { sending.current = false; if (mounted.current) setBusy(false); }
  };


  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">DooSii Shop</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">Đăng ký mở shop</h1>
        <p className="mt-2 text-slate-600">Gửi thông tin để admin xét duyệt trước khi shop xuất hiện trên DooSii.</p>
      </div>

      {loading && <p role="status">Đang tải hồ sơ...</p>}
      {loadError && <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{loadError}<button type="button" className="ml-3 underline" onClick={async () => { setLoading(true); const result = await loadShopApplication(); setLoadError(result.success ? '' : result.error); setLoading(false); }}>Thử lại</button></div>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {progress && <p role="status" aria-live="polite" className="text-sm text-indigo-700">{progress}</p>}
      {created && <div role="status" className="rounded-2xl border border-green-200 bg-green-50 p-5 text-green-800">
        <CheckCircle2 className="mb-2 h-7 w-7" />Đã lưu hồ sơ. Cậu có thể theo dõi kết quả xét duyệt tại đây.
      </div>}

      {latest && <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="font-bold text-slate-800">Đơn gần nhất: {latest.shopName}</p>
        <p className="mt-1 text-sm text-slate-600">Trạng thái: {latest.status === 'pending' ? 'Đang chờ duyệt' : latest.status === 'approved' ? 'Đã duyệt' : 'Đã từ chối'}</p>
        <button type="button" disabled={loading || busy} onClick={async () => { setLoading(true); const result = await loadShopApplication(); setLoadError(result.success ? '' : result.error); setLoading(false); }} className="mt-3 font-semibold text-indigo-600 disabled:opacity-50">Kiểm tra trạng thái mới nhất</button>
        {latest.status === 'approved' && currentUser.role === 'Shopper' && <Link to="/shop-management" className="ml-4 font-semibold text-indigo-600 underline">Quản lý shop của tôi</Link>}
        {latest.status !== 'approved' && <div className="mt-3 flex gap-4">
          <button type="button" disabled={busy || loading || !!loadError} onClick={startEdit} className="font-semibold text-indigo-600">{latest.status === 'rejected' ? 'Sửa và nộp lại' : 'Chỉnh sửa hồ sơ'}</button>
          {latest.status === 'pending' && <button type="button" disabled={busy || loading || !!loadError} onClick={() => void handleDelete()} className="font-semibold text-red-600">Hủy hồ sơ</button>}
        </div>}
        {latest.rejectionReason && <p className="mt-2 text-sm text-red-700">Lý do: {latest.rejectionReason}</p>}
      </div>}

      {!loading && !loadError && !blocked && !created && (!latest || editing) && <form onSubmit={handleSubmit} className="space-y-6">
        <fieldset disabled={busy} className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-5 flex items-center gap-2 text-xl font-bold text-slate-900"><Store className="h-5 w-5 text-indigo-600" /> Thông tin shop</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className={labelClass}>Tên người dùng<input className={inputClass} value={form.fullname} onChange={event => update('fullname', event.target.value)} maxLength={100} required /></label>
            <label className={labelClass}>Số điện thoại<input className={inputClass} type="tel" value={form.phone} onChange={event => update('phone', event.target.value)} required /></label>
            <label className={labelClass}>Email<input className={inputClass} type="email" value={form.email} onChange={event => update('email', event.target.value)} required /></label>
            <label className={labelClass}>Tên shop<input className={inputClass} value={form.shopName} onChange={event => update('shopName', event.target.value)} maxLength={100} required /></label>
            <label className={labelClass}>Ngày thành lập<input className={inputClass} type="date" value={form.establishedDate} onChange={event => update('establishedDate', event.target.value)} onInput={event => update('establishedDate', event.target.value)} max={new Date().toISOString().slice(0, 10)} required /></label>
            <label className={labelClass}>Mã số thuế<input className={inputClass} value={form.taxCode} onChange={event => update('taxCode', event.target.value)} maxLength={30} required /></label>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-bold text-slate-900">Địa chỉ shop</h2>
          {addressText !== null ? <label className={labelClass}>Địa chỉ kinh doanh đầy đủ<input className={inputClass} value={addressText} onChange={event => setAddressText(event.target.value)} maxLength={500} required /></label> : <>
          <div className="mb-4 flex flex-wrap gap-5 text-sm font-semibold text-slate-700">
            <label className="flex items-center gap-2"><input type="radio" name="addressType" checked={form.addressType === 'old'} onChange={() => setForm(previous => ({ ...previous, addressType: 'old', area: '' }))} /> Địa chỉ cũ</label>
            <label className="flex items-center gap-2"><input type="radio" name="addressType" checked={form.addressType === 'new'} onChange={() => setForm(previous => ({ ...previous, addressType: 'new', area: '' }))} /> Địa chỉ mới</label>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <label className={labelClass}>Tỉnh / Thành phố<input className={`${inputClass} bg-slate-100`} value="TP. Hồ Chí Minh" readOnly /></label>
            <label className={labelClass}>{form.addressType === 'old' ? 'Quận / Huyện' : 'Phường / Xã'}
              <input className={inputClass} list="doosii-areas" value={form.area} onChange={event => update('area', event.target.value)} placeholder="Nhập để lọc danh sách" autoComplete="off" required />
              <datalist id="doosii-areas">{areas.map(area => <option key={area} value={area} />)}</datalist>
            </label>
            <label className={`${labelClass} md:col-span-2`}>Địa chỉ cụ thể<input className={inputClass} value={form.detail} onChange={event => update('detail', event.target.value)} placeholder="Số nhà, đường, phường/xã..." maxLength={250} required /></label>
            <label className={labelClass}>Vĩ độ (không bắt buộc)<input className={inputClass} type="number" step="any" value={form.lat} onChange={event => update('lat', event.target.value)} placeholder="Ví dụ: 10.7769" /></label>
            <label className={labelClass}>Kinh độ (không bắt buộc)<input className={inputClass} type="number" step="any" value={form.lng} onChange={event => update('lng', event.target.value)} placeholder="Ví dụ: 106.7009" /></label>
          </div></>}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-2 flex items-center gap-2 text-xl font-bold text-slate-900"><UploadCloud className="h-5 w-5 text-indigo-600" /> Hình ảnh và giấy tờ</h2>
          <p className="mb-5 text-sm text-slate-600">Ảnh JPG, PNG hoặc WebP, tối đa 5 MB mỗi ảnh.</p>
          <p className="mb-3 text-sm text-slate-500">Việc bỏ hoặc thay ảnh đã lưu có hiệu lực sau khi lưu hồ sơ thành công.</p>
          {retainedMedia.length > 0 && <div className="mb-4 grid grid-cols-3 gap-3">{retainedMedia.map(item => <div key={item.id}><img src={item.url} alt="Ảnh shop đã lưu" className="h-28 w-full rounded-xl object-cover" /><button type="button" onClick={() => setRetainedMedia(items => items.filter(media => media.id !== item.id))} className="text-sm text-red-600">Bỏ ảnh</button></div>)}</div>}
          <div className="mb-4 grid grid-cols-2 gap-3">{[[retainedFront, 'CCCD mặt trước đã lưu'], [retainedBack, 'CCCD mặt sau đã lưu']].map(([item, label]) => item?.url && <img key={label} src={item.url} alt={label} className="h-28 rounded-xl object-contain" />)}</div>
          <ShopMediaPicker imagesOnly shopFiles={shopFiles} setShopFiles={setShopFiles} frontFile={frontFile} setFrontFile={setFrontFile} backFile={backFile} setBackFile={setBackFile} />
        </section>

        <label className="flex items-start gap-3 text-sm text-slate-700">
          <input className="mt-1" type="checkbox" checked={form.agreed} onChange={event => update('agreed', event.target.checked)} required />
          <span>Tôi đã đọc và đồng ý với Chính sách Bảo mật của DooSii.</span>
        </label>
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={busy} className="rounded-xl bg-indigo-600 px-7 py-3 font-bold text-white hover:bg-indigo-700 disabled:opacity-60">{busy ? 'Đang gửi hồ sơ...' : latest ? 'Lưu hồ sơ' : 'Đăng ký shop'}</button>
          <Link to="/dashboard" className="font-semibold text-slate-600 hover:text-indigo-600">Quay lại dashboard</Link>
        </div>
        </fieldset>
      </form>}
    </div>
  );
}
