import { useEffect } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

const icon = L.icon({ iconUrl: markerIcon, shadowUrl: markerShadow, iconSize: [25, 41], iconAnchor: [12, 41] });
function Selection({ position, onPick, disabled }) {
  const map = useMap();
  const lat = position?.[0], lng = position?.[1];
  useEffect(() => { if (lat != null && lng != null) map.setView([lat, lng], map.getZoom()); }, [map, lat, lng]);
  useMapEvents({ click: event => { if (!disabled) onPick(event.latlng); } });
  return position ? <Marker position={position} icon={icon} draggable={!disabled} eventHandlers={{ dragend: event => { if (!disabled) onPick(event.target.getLatLng()); } }} /> : null;
}

export default function RelocationLocationPicker({ position, initialPosition, onPick, disabled }) {
  return <div className="relative z-0 overflow-hidden rounded-xl border">
    <MapContainer center={position || initialPosition || [10.7769, 106.7009]} zoom={14} style={{ height: 320 }}>
      <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Selection position={position} onPick={onPick} disabled={disabled} />
    </MapContainer>
  </div>;
}
