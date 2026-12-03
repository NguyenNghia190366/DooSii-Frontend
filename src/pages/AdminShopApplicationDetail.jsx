import { useCallback, useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { CheckCircle2, XCircle } from 'lucide-react';
import useStore from '../store/useStore';
import { adminApi } from '../api/adminApi';
import { getApiError } from '../api/axiosClient';
import { adaptApplication } from '../lib/userAdapter';
import { useApiResource } from '../lib/useApiResource';
import { isPositiveIntId } from '../lib/safeUrl';
import { AdminPageHeader, AdminPanel, AdminButton, AdminDataList, AdminStatusBadge, AdminNotice, AdminResourceState } from '../components/admin/AdminUI';
import { formatShopAddress, geocodeShopAddress, geocodingProvider } from '../lib/shopApplicationLocation';

const icon = L.icon({ iconUrl: markerIcon, shadowUrl: markerShadow, iconSize: [25, 41], iconAnchor: [12, 41] });
const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

function MapFocus({ position }) {
  const map = useMap();
  useEffect(() => { map.setView(position, 15); }, [map, position]);
  return null;
}

function MapClickPicker({ onPick }) {
  useMapEvents({ click: event => onPick(event.latlng) });
  return null;
}

function MediaPreview({ media, label }) {
  const [error, setError] = useState('');
  const url = media?.url;

  return <div className="admin-media-preview">
    {url && !error && (media.type?.startsWith('video/')
      ? <video src={url} controls onError={() => setError('Không tải được video.')} className="h-48 w-full bg-black object-contain" />
      : <img src={url} alt={label} onError={() => setError('Không tải được ảnh.')} className="h-48 w-full object-contain" />)}
    {(!url || error) && <div className="flex h-48 items-center justify-center p-4 text-center text-sm text-slate-500">{error || 'Chưa có tệp.'}</div>}
    <p className="border-t border-slate-200 px-3 py-2 text-xs text-slate-600">{label}</p>
  </div>;
}

export default function AdminShopApplicationDetail() {
  const { id } = useParams();
  const currentUser = useStore(state => state.currentUser);
  const validId = isPositiveIntId(id);
  const load = useCallback(signal => adminApi.application(id, signal).then(adaptApplication), [id]);
  const resource = useApiResource(load, currentUser?.role === 'Admin' && validId, currentUser?.id);
  if (!currentUser) return <Navigate to="/login" replace />;
  if (currentUser.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  if (!validId) return <div className="admin-page"><AdminPageHeader title="Chi tiết hồ sơ mở shop" back={{ to: '/admin/shop-applications', label: 'Danh sách hồ sơ mở shop' }} /><AdminNotice role="alert" tone="danger">Mã hồ sơ không hợp lệ.</AdminNotice></div>;
  if (!resource.data) return <div className="admin-page"><AdminPageHeader title="Chi tiết hồ sơ mở shop" back={{ to: '/admin/shop-applications', label: 'Danh sách hồ sơ mở shop' }} /><AdminResourceState resource={resource} missing="Không tìm thấy đơn đăng ký." /></div>;
  return <ApplicationReview key={`${id}-${resource.data.updatedAt || resource.data.createdAt}`} initialApplication={resource.data} onReload={resource.reload} />;
}

function ApplicationReview({ initialApplication, onReload }) {
  const [application, setApplication] = useState(initialApplication);
  const id = application.id;
  const [busy, setBusy] = useState(false);
  const [lat, setLat] = useState(application?.location?.lat?.toString() || '');
  const [lng, setLng] = useState(application?.location?.lng?.toString() || '');
  const [geocodeLabel, setGeocodeLabel] = useState('');
  const [geocodeError, setGeocodeError] = useState('');
  const [geocoding, setGeocoding] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [searchAddress, setSearchAddress] = useState(application ? formatShopAddress(application.address) : '');
  const [reason, setReason] = useState('');
  const [showReason, setShowReason] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');


  const resolved = application.resolvedLocation || application.location;
  const mapLat = lat.trim() === '' ? resolved?.lat : Number(lat);
  const mapLng = lng.trim() === '' ? resolved?.lng : Number(lng);
  const validPosition = Number.isFinite(mapLat) && Number.isFinite(mapLng) &&
    mapLat >= -90 && mapLat <= 90 && mapLng >= -180 && mapLng <= 180;
  const mapPosition = validPosition ? [mapLat, mapLng] : null;

  const locate = async () => {
    setGeocodeError('');
    setGeocodeLabel('');
    setCandidates([]);
    setGeocoding(true);
    try {
      setCandidates(await geocodeShopAddress(searchAddress));
    } catch (caught) {
      setGeocodeError(caught.message);
    } finally {
      setGeocoding(false);
    }
  };

  const pickLocation = point => {
    setLat(String(point.lat));
    setLng(String(point.lng));
    setGeocodeLabel(point.label || '');
    setCandidates([]);
    setLocationConfirmed(false);
  };

  const review = async decision => {
    if (busy) return;
    setError('');
    setSuccess('');
    if (decision === 'approved' && (!lat.trim() || !lng.trim() || !validPosition)) {
      return setError('Hãy kiểm tra và nhập tọa độ hợp lệ trước khi xác nhận.');
    }
    if (decision === 'approved' && !locationConfirmed) {
      return setError('Hãy kiểm tra điểm ghim và xác nhận vị trí trước khi duyệt.');
    }
    if (decision === 'rejected' && !reason.trim()) return setError('Vui lòng nhập lý do từ chối.');
    setBusy(true);
    try {
      const response = decision === 'approved'
        ? await adminApi.approve(id, { latitude: Number(lat), longitude: Number(lng), locationConfirmed })
        : await adminApi.reject(id, reason.trim());
      setApplication(adaptApplication(response));
      setSuccess(decision === 'approved' ? 'Đã duyệt đơn và tạo shop trên bản đồ.' : 'Đã từ chối đơn.');
      setShowReason(false);
    } catch (caught) { setError(getApiError(caught)); }
    finally { setBusy(false); }
  };

  return <div className="admin-page">
    <AdminPageHeader title={application.shopName} eyebrow={`Hồ sơ mở shop #${application.id}`} back={{ to: '/admin/shop-applications', label: 'Danh sách hồ sơ mở shop' }} actions={<AdminButton disabled={busy} onClick={onReload}>Tải lại hồ sơ</AdminButton>} description={<><AdminStatusBadge tone={{ pending: 'warning', approved: 'success', rejected: 'danger' }[application.status]}>{application.status === 'pending' ? 'Đang chờ duyệt' : application.status === 'approved' ? 'Đã duyệt' : 'Đã từ chối'}</AdminStatusBadge> · Gửi lúc {new Date(application.createdAt).toLocaleString('vi-VN')}</>} />

    <AdminPanel title="Thông tin đăng ký"><AdminDataList items={[
        ['Tên người dùng', application.fullname], ['Số điện thoại', application.phone],
        ['Email', application.email], ['Tên shop', application.shopName],
        ['Kiểu địa chỉ', application.address.type === 'old' ? 'Địa chỉ cũ' : 'Địa chỉ mới'],
        ['Địa chỉ', formatShopAddress(application.address)],
        ['Ngày thành lập', application.establishedDate ? application.establishedDate.split('-').reverse().join('/') : 'Chưa cung cấp'],
        ['Mã số thuế', application.taxCode],
      ]} /></AdminPanel>

    <AdminPanel title="Vị trí shop" className="admin-form">
      <p className="text-sm text-slate-600">{application.location
        ? 'Tọa độ do người đăng ký cung cấp.'
        : application.resolvedLocation
          ? 'Tọa độ đã được admin xác nhận khi duyệt đơn.'
          : 'Không có tọa độ từ người đăng ký. Kiểm tra kết quả tìm địa chỉ hoặc nhập tọa độ chính xác.'}</p>
      {application.status === 'pending' && <div className="grid gap-4 md:grid-cols-2">
        <label className="space-y-2 text-sm font-semibold text-slate-700">Vĩ độ<input className={inputClass} type="number" step="any" value={lat} onChange={event => { setLat(event.target.value); setLocationConfirmed(false); setGeocodeLabel(''); }} /></label>
        <label className="space-y-2 text-sm font-semibold text-slate-700">Kinh độ<input className={inputClass} type="number" step="any" value={lng} onChange={event => { setLng(event.target.value); setLocationConfirmed(false); setGeocodeLabel(''); }} /></label>
      </div>}
      {application.status === 'pending' && <label className="block space-y-2 text-sm font-semibold text-slate-700">Địa chỉ cần tìm<input className={inputClass} type="text" value={searchAddress} onChange={event => { setSearchAddress(event.target.value); setCandidates([]); }} placeholder="Số nhà, đường, phường/xã, thành phố" /></label>}
      {application.status === 'pending' && <div className="admin-actions"><AdminButton onClick={locate} disabled={geocoding || busy}>{geocoding ? 'Đang tìm địa chỉ...' : 'Tìm tọa độ từ địa chỉ'}</AdminButton></div>}
      {application.status === 'pending' && geocodingProvider === 'photon' && <p className="text-xs text-slate-500">Khi nhấn tìm, địa chỉ được gửi tới dịch vụ Photon công cộng. Kết quả có thể chỉ đúng đến đoạn đường.</p>}
      {candidates.length > 0 && <div className="space-y-2">
        <p className="text-sm font-semibold text-slate-700">Chọn một vị trí gợi ý, rồi kiểm tra ghim trên bản đồ:</p>
        <div className="max-h-64 space-y-2 overflow-y-auto">{candidates.map((candidate, index) =>
          <button key={`${candidate.lat}-${candidate.lng}-${index}`} type="button" onClick={() => pickLocation(candidate)} className="block w-full rounded-xl border border-slate-200 p-3 text-left text-sm text-slate-700 hover:border-indigo-400 hover:bg-indigo-50">
            {candidate.label} <span className="block text-xs text-slate-500">{candidate.lat.toFixed(6)}, {candidate.lng.toFixed(6)}</span>
          </button>)}</div>
      </div>}
      {application.status !== 'pending' && resolved && <p className="text-sm font-semibold text-slate-700">Vĩ độ: {resolved.lat} · Kinh độ: {resolved.lng}</p>}
      {geocodeLabel && <p className="text-sm text-amber-800">Kết quả gợi ý: {geocodeLabel}. Vị trí có thể không đúng số nhà; hãy kiểm tra và chỉnh ghim nếu cần.</p>}
      {application.status === 'pending' && <label className="admin-checkbox"><input type="checkbox" checked={locationConfirmed} disabled={busy} onChange={event => setLocationConfirmed(event.target.checked)} />Tôi đã kiểm tra vị trí ghim trên bản đồ.</label>}
      {geocodeError && <p role="alert" className="text-sm text-amber-800">{geocodeError}</p>}
      {application.status === 'pending' && <p className="text-sm text-slate-600">Có thể nhấp lên bản đồ để đặt ghim, rồi kéo ghim để chỉnh vị trí chính xác trước khi duyệt.</p>}
      <div className="admin-map-frame">
        <MapContainer center={mapPosition || [10.8231, 106.6297]} zoom={mapPosition ? 15 : 11} className="h-full w-full">
          {mapPosition && <MapFocus position={mapPosition} />}
          {application.status === 'pending' && <MapClickPicker onPick={point => pickLocation({ lat: point.lat.toFixed(6), lng: point.lng.toFixed(6) })} />}
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {mapPosition && <Marker position={mapPosition} icon={icon} draggable={application.status === 'pending'} eventHandlers={{ dragend: event => {
            const point = event.target.getLatLng();
            pickLocation({ lat: point.lat.toFixed(6), lng: point.lng.toFixed(6) });
          } }} />}
        </MapContainer>
      </div>
    </AdminPanel>

    <AdminPanel title="Ảnh và video shop" className="space-y-5">
      {application.media.length ? <div className="admin-media-grid">{application.media.map((media, index) => <MediaPreview key={media.id} media={media} label={`Tệp shop ${index + 1}`} />)}</div> : <p className="admin-muted">Chưa có tệp shop.</p>}
    </AdminPanel>
    <AdminPanel title="Giấy tờ xác minh"><div className="admin-media-grid">
        <MediaPreview media={application.cccdFront} label="Mặt trước CCCD" />
        <MediaPreview media={application.cccdBack} label="Mặt sau CCCD" />
      </div>
    </AdminPanel>

    {application.rejectionReason && <AdminNotice tone="danger">Lý do từ chối: {application.rejectionReason}</AdminNotice>}
    {success && <AdminNotice tone="success" role="status">{success}</AdminNotice>}
    {busy && <p role="status">Đang lưu kết quả xét duyệt...</p>}
    {error && <AdminNotice tone="danger" role="alert">{error}</AdminNotice>}
    {application.status === 'pending' && <AdminPanel title="Quyết định xét duyệt" className="admin-form">
      {showReason && <label className="block space-y-2 text-sm font-semibold text-slate-700">Lý do từ chối<textarea className={inputClass} rows={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} placeholder="Nêu rõ lý do để người đăng ký biết cần sửa gì" /></label>}
      <div className="flex flex-wrap gap-3">
        <AdminButton variant="primary" onClick={() => review('approved')} disabled={busy || geocoding}><CheckCircle2 size={17} aria-hidden="true" />Xác nhận</AdminButton>
        <AdminButton variant="danger" onClick={() => showReason ? review('rejected') : setShowReason(true)} disabled={busy}><XCircle size={17} aria-hidden="true" />{showReason ? 'Gửi lý do từ chối' : 'Từ chối'}</AdminButton>
      </div>
    </AdminPanel>}
  </div>;
}
