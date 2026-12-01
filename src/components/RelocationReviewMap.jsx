import { useEffect } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { relocationPoint } from '../lib/shopRelocationRequest';

const oldIcon = L.icon({ iconUrl: markerIcon, shadowUrl: markerShadow, iconSize: [25, 41], iconAnchor: [12, 41] });
const newIcon = L.divIcon({ className: '', html: '<span style="display:block;width:24px;height:24px;border:4px solid white;border-radius:50%;background:#16a34a;box-shadow:0 2px 9px #475569"></span>', iconSize: [24, 24], iconAnchor: [12, 12] });
function Fit({ oldPosition, newPosition }) {
  const map = useMap();
  const oldLat = oldPosition?.[0], oldLng = oldPosition?.[1], newLat = newPosition?.[0], newLng = newPosition?.[1];
  useEffect(() => {
    const points = [];
    if (oldLat != null && oldLng != null) points.push([oldLat, oldLng]);
    if (newLat != null && newLng != null) points.push([newLat, newLng]);
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [35, 35], maxZoom: 16 });
  }, [map, oldLat, oldLng, newLat, newLng]);
  return null;
}
export default function RelocationReviewMap({ request }) {
  const oldPosition = relocationPoint(request.currentLatitude, request.currentLongitude);
  const newPosition = relocationPoint(request.proposedLatitude, request.proposedLongitude);
  if (!oldPosition && !newPosition) return <p>Yêu cầu chưa có tọa độ hợp lệ để hiển thị bản đồ.</p>;
  return <div className="space-y-3">
    <p className="text-sm text-slate-600">Ghim xanh dương: vị trí lúc gửi đơn. Chấm xanh lá: vị trí đề xuất sẽ áp dụng khi duyệt.</p>
    {!oldPosition && <p className="text-amber-800">Hồ sơ cũ chưa có đủ tọa độ.</p>}
    <div className="relative z-0 overflow-hidden rounded-xl border"><MapContainer center={newPosition || oldPosition} zoom={14} style={{ height: 360 }}>
      <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Fit oldPosition={oldPosition} newPosition={newPosition} />
      {oldPosition && <Marker position={oldPosition} icon={oldIcon}><Popup>Vị trí lúc gửi đơn: {request.currentAddress || 'Chưa có địa chỉ'}</Popup></Marker>}
      {newPosition && <Marker position={newPosition} icon={newIcon}><Popup>Vị trí đề xuất: {request.proposedAddress}</Popup></Marker>}
    </MapContainer></div>
  </div>;
}
