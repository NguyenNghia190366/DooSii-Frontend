
import { useState, useRef, useEffect, useCallback } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Link, useLocation } from 'react-router-dom';



import { shopApi } from '../api/shopApi';
import useStore from '../store/useStore';
import { adaptShop, adaptShopPage, hasShopLocation } from '../lib/shopAdapter';
import { useApiResource } from '../lib/useApiResource';
import ApiResourceState from '../components/ApiResourceState';
import UserAvatar from '../components/UserAvatar';
import { formatShopAddress } from '../lib/shopApplicationLocation';

// Fix for default Leaflet icon in React
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

const userIcon = L.divIcon({
  className: 'custom-user-icon',
  html: `<div style="background-color: #ef4444; width: 16px; height: 16px; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 5px rgba(0,0,0,0.5);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8]
});


const center = [10.7769, 106.7009];
const routingBaseUrl = import.meta.env.VITE_OSRM_URL ||
  (import.meta.env.DEV ? 'https://router.project-osrm.org' : '');

const MapPage = () => {

  const location = useLocation();
  const user = useStore(state => state.currentUser);
  const ownShopOnly = user?.role === 'Shopper';
  const targetShopId = ownShopOnly ? null : location.state?.shopId;
  const [page, setPage] = useState(1);
  const loadShops = useCallback(signal => ownShopOnly
    ? shopApi.me(signal).then(shop => ({ items: [adaptShop(shop)], totalItems: 1 }))
    : shopApi.list({ page, pageSize: 20 }, signal).then(adaptShopPage), [page, ownShopOnly]);
  const shopsResource = useApiResource(loadShops, true, user?.id);
  const loadTarget = useCallback(signal => shopApi.detail(targetShopId, signal).then(adaptShop), [targetShopId]);
  const targetResource = useApiResource(loadTarget, Boolean(targetShopId));
  const shopsData = shopsResource.data?.items || [];
  const markerRefs = useRef({});

  const mapRef = useRef(null);
  const hasAutoFittedRef = useRef(false);
  const watchIdRef = useRef(null);
  const watchVersionRef = useRef(0);
  const focusOnNextLocationRef = useRef(!targetShopId && !ownShopOnly);
  const routeRequestRef = useRef(null);
  const lastRouteRequestAtRef = useRef(0);
  const [userLocation, setUserLocation] = useState(null);
  const [locationAccuracy, setLocationAccuracy] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [selectedShopId, setSelectedShopId] = useState(null);
  const [pendingDestination, setPendingDestination] = useState(null);
  const [route, setRoute] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState('');


  const targetShop = ownShopOnly ? shopsData[0] : targetResource.data;
  const mapShops = targetShop && !shopsData.some(shop => String(shop.id) === String(targetShop.id)) ? [...shopsData, targetShop] : shopsData;
  const displayedShops = mapShops.filter(hasShopLocation);


  const startLocationWatch = useCallback(() => {
    if (watchIdRef.current !== null) return;
    if (window.isSecureContext === false) {
      setLocationError('Định vị cần HTTPS hoặc localhost.');
      return;
    }
    if (!navigator.geolocation) {
      setLocationError('Trình duyệt này không hỗ trợ định vị.');
      return;
    }

    setLocationError('');
    setLocating(true);
    const watchVersion = ++watchVersionRef.current;
    watchIdRef.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (watchVersion !== watchVersionRef.current) return;
        setUserLocation([coords.latitude, coords.longitude]);
        setLocationAccuracy(coords.accuracy);
        setLocating(false);
        setLocationError('');
      },
      (error) => {
        if (watchVersion !== watchVersionRef.current) return;
        watchVersionRef.current += 1;
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
        setUserLocation(null);
        setLocationAccuracy(null);
        setLocating(false);
        routeRequestRef.current?.abort();
        routeRequestRef.current = null;
        setRoute(null);
        setRouteLoading(false);
        setLocationError(error.code === 1
          ? 'Bạn chưa cấp quyền vị trí. Hãy cho phép trong trình duyệt rồi thử lại.'
          : error.code === 3
            ? 'Định vị quá thời gian chờ. Hãy thử lại.'
            : 'Không thể xác định vị trí hiện tại. Hãy thử lại.');
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
  }, []);

  const requestRoute = useCallback(async (shop, origin) => {
    routeRequestRef.current?.abort();
    routeRequestRef.current = null;
    setRoute(null);
    setRouteLoading(false);

    if (!routingBaseUrl) {
      setRouteError('Chưa cấu hình dịch vụ định tuyến.');
      return;
    }
    if (Date.now() - lastRouteRequestAtRef.current < 1100) {
      setRouteError('Vui lòng đợi một giây rồi thử lại.');
      return;
    }

    const controller = new AbortController();
    routeRequestRef.current = controller;
    lastRouteRequestAtRef.current = Date.now();
    setRouteError('');
    setRouteLoading(true);

    try {
      const baseUrl = routingBaseUrl.replace(/\/+$/, '');
      const url = new URL(`${baseUrl}/route/v1/driving/${origin[1]},${origin[0]};${shop.lng},${shop.lat}`);
      url.searchParams.set('overview', 'full');
      url.searchParams.set('geometries', 'geojson');
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error('Dịch vụ định tuyến đang không phản hồi.');

      const data = await response.json();
      const result = data.routes?.[0];
      const coordinates = result?.geometry?.coordinates;
      if (data.code !== 'Ok' || !result || !Number.isFinite(result.distance) ||
          !Number.isFinite(result.duration) || !Array.isArray(coordinates) ||
          coordinates.length < 2 || coordinates.some(point =>
            !Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1]))) {
        throw new Error('Không tìm được đường đi đến shop này.');
      }

      const path = coordinates.map(([lng, lat]) => [lat, lng]);
      setRoute({
        path,
        distance: (result.distance / 1000).toFixed(1),
        time: Math.max(1, Math.round(result.duration / 60)),
      });
      mapRef.current?.closePopup();
      mapRef.current?.fitBounds(L.latLngBounds(path), { padding: [40, 40], maxZoom: 15 });
    } catch (error) {
      if (!controller.signal.aborted) {
        setRouteError(error instanceof TypeError
          ? 'Không kết nối được dịch vụ định tuyến. Hãy thử lại sau.'
          : error.message);
      }
    } finally {
      if (routeRequestRef.current === controller) {
        routeRequestRef.current = null;
        setRouteLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!pendingDestination || !userLocation) return;
    requestRoute(pendingDestination, userLocation);
    setPendingDestination(null);
  }, [pendingDestination, userLocation, requestRoute]);

  useEffect(() => () => {
    routeRequestRef.current?.abort();
    routeRequestRef.current = null;
  }, []);

  useEffect(() => {
    startLocationWatch();
    return () => {
      watchVersionRef.current += 1;
      if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    };
  }, [startLocationWatch]);

  useEffect(() => {
    if (userLocation && focusOnNextLocationRef.current && mapRef.current) {
      mapRef.current.flyTo(userLocation, Math.max(mapRef.current.getZoom(), 15));
      focusOnNextLocationRef.current = false;
    }
  }, [userLocation]);

  const focusOnUser = () => {
    if (userLocation && mapRef.current) {
      mapRef.current.flyTo(userLocation, Math.max(mapRef.current.getZoom(), 15));
    } else {
      focusOnNextLocationRef.current = true;
      startLocationWatch();
    }
  };

  const showRouteToShop = (shop) => {
    setSelectedShopId(shop.id);
    setRouteError('');
    if (!userLocation) {
      setRoute(null);
      setPendingDestination(shop);
      focusOnNextLocationRef.current = true;
      startLocationWatch();
      return;
    }
    setPendingDestination(null);
    requestRoute(shop, userLocation);
  };


  useEffect(() => {
    if (targetShop && hasShopLocation(targetShop)) {
      hasAutoFittedRef.current = true;
      mapRef.current?.flyTo([targetShop.lat, targetShop.lng], 15);
      markerRefs.current[targetShop.id]?.openPopup();
    }
  }, [targetShop]);

  useEffect(() => {
    if (hasAutoFittedRef.current || targetShop || userLocation || route || displayedShops.length === 0 || !mapRef.current) return;
    hasAutoFittedRef.current = true;
    if (displayedShops.length === 1) {
      mapRef.current.flyTo([displayedShops[0].lat, displayedShops[0].lng], 15);
    } else {
      const bounds = L.latLngBounds(displayedShops.map(shop => [shop.lat, shop.lng]));
      mapRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    }
  }, [displayedShops, targetShop, userLocation, route]);

  const focusOnShop = (shop) => {
    if (!hasShopLocation(shop)) return;
    hasAutoFittedRef.current = true;
    setSelectedShopId(shop.id);
    mapRef.current?.flyTo([shop.lat, shop.lng], 16);
    markerRefs.current[shop.id]?.openPopup();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div>
        <h1 className="text-3xl font-bold text-slate-800">Bản đồ</h1>
        <p className="text-slate-500 mt-2">{ownShopOnly ? 'Vị trí shop của bạn trên bản đồ.' : 'Khám phá các cửa hàng đồ si đã được xác minh.'}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-4">
        <span className="font-semibold">{ownShopOnly ? 'Shop của tôi' : 'Tất cả shop'}</span>
        <button type="button" onClick={shopsResource.reload} disabled={shopsResource.loading} className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50">Tải lại</button>
      </div>
      <ApiResourceState resource={shopsResource} />
      {targetShopId && targetResource.error && <ApiResourceState resource={targetResource} missing="Shop được chọn không còn hoạt động hoặc không tồn tại." />}
      {!shopsResource.loading && !shopsResource.error && <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
        <p>Danh sách shop: {shopsResource.data.totalItems} · {displayedShops.length} vị trí trên bản đồ.
          {mapShops.length > displayedShops.length && ' Một số shop chưa có tọa độ hợp lệ.'}
          {shopsData.length === 0 && ' Chưa có shop phù hợp.'}</p>
        <div className="flex items-center gap-3">
          <button type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)} className="text-indigo-600 disabled:opacity-40">Trang trước</button>
          <span>Trang {page} / {Math.max(1, Math.ceil(shopsResource.data.totalItems / 20))}</span>
          <button type="button" disabled={page * 20 >= shopsResource.data.totalItems} onClick={() => setPage(value => value + 1)} className="text-indigo-600 disabled:opacity-40">Trang sau</button>
        </div>
      </div>}

      <div className="denim-map-frame glass-card overflow-hidden border-2 border-white/60 relative h-[600px] w-full shadow-2xl rounded-2xl z-0">
        <MapContainer ref={mapRef} center={center} zoom={13} scrollWheelZoom={true} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          
          {userLocation && (
            <Marker position={userLocation} icon={userIcon}>
              <Popup>
                <div className="text-center p-1">
                  <strong className="text-red-500 font-bold">Vị trí hiện tại của bạn</strong>
                  {locationAccuracy != null && (
                    <p className="text-xs text-slate-600 mt-1">Độ chính xác khoảng {Math.round(locationAccuracy)} m</p>
                  )}
                </div>
              </Popup>
            </Marker>
          )}

          {route && (
            <Polyline 
              positions={route.path}
              color="#4F46E5" 
              weight={4} 
              opacity={0.8} 
            />
          )}
          
          {displayedShops.map((shop) => {
            return <Marker key={shop.id}
              position={[shop.lat, shop.lng]}
              ref={(ref) => {
                if (ref) markerRefs.current[shop.id] = ref;
                else delete markerRefs.current[shop.id];
              }}
            >
              <Popup className="rounded-xl overflow-hidden shadow-lg">
                <div className="p-1 min-w-[200px]">
                  <div className="flex items-center gap-3 mb-3">
                    <UserAvatar src={shop.logoAvatar} name={shop.name} className="w-12 h-12 rounded-full shadow-md object-cover" />
                    <div>
                      <h3 className="font-bold text-lg text-slate-800">{shop.name}</h3>
                      <span className="inline-block px-2 py-0.5 bg-green-100 text-green-700 text-xs font-semibold rounded-full">
                        Đang hoạt động
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600 mb-3">{formatShopAddress(shop.address)}</p>
                  {shop.distanceKm != null && <p className="text-sm text-slate-600 mb-3">Cách bạn khoảng {shop.distanceKm} km</p>}
                  
                  <button 
                    onClick={() => showRouteToShop(shop)}
                    disabled={routeLoading}
                    className="block w-full text-center bg-white border-2 border-indigo-500 text-indigo-600 py-1.5 mb-2 rounded-lg font-bold hover:bg-indigo-50 disabled:opacity-60 transition"
                  >
                    {routeLoading && selectedShopId === shop.id ? 'Đang tìm đường...' : 'Xem đường đi'}
                  </button>

                  <Link 
                    to={`/shop/${encodeURIComponent(shop.id)}`}
                    className="map-product-link block w-full text-center bg-doosii-primary text-white py-2 rounded-lg font-medium hover:bg-doosii-primary/90 transition"
                  >
                    Xem sản phẩm
                  </Link>
                </div>
              </Popup>
            </Marker>;
          })}
        </MapContainer>
        <button
          type="button"
          onClick={focusOnUser}
          disabled={locating}
          className="absolute top-4 right-4 z-[1000] bg-white text-slate-800 px-4 py-2 rounded-lg shadow-lg font-semibold hover:bg-slate-50 disabled:opacity-60"
        >
          {locating ? 'Đang định vị...' : 'Vị trí của tôi'}
        </button>
        {(locating || locationError) && (
          <div role="status" className="absolute bottom-4 left-4 z-[1000] max-w-sm rounded-lg bg-white/95 px-4 py-2 text-sm text-slate-700 shadow-lg">
            {locationError || 'Đang lấy vị trí từ thiết bị...'}
          </div>
        )}
      </div>

      {(routeLoading || routeError) && (
        <div role="status" className="glass-card p-4 text-sm text-slate-700">
          {routeError || 'Đang tìm đường đi trên bản đồ...'}
        </div>
      )}

      {route && (
        <div className="glass-card p-6 border-l-4 border-indigo-500 flex flex-col md:flex-row items-start md:items-center justify-between shadow-lg gap-4">
          <div>
            <h3 className="font-bold text-lg text-slate-800">Thông tin đường đi</h3>
            <p className="text-slate-600">Theo mạng đường ô tô; thời gian chỉ mang tính tham khảo. Nếu di chuyển, hãy bấm “Xem đường đi” lại.</p>
            <p className="text-xs text-slate-500 mt-1">Nguồn: <a href="https://project-osrm.org/" target="_blank" rel="noreferrer" className="underline">OSRM</a> / <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">OpenStreetMap</a></p>
          </div>
          <div className="flex gap-8 text-left md:text-right w-full md:w-auto">
            <div>
              <p className="text-sm text-slate-500 font-bold uppercase">Khoảng cách</p>
              <p className="text-3xl font-black text-indigo-600">{route.distance} km</p>
            </div>
            <div>
              <p className="text-sm text-slate-500 font-bold uppercase">Thời gian dự kiến</p>
              <p className="text-3xl font-black text-indigo-600">
                {route.time > 60
                  ? `${Math.floor(route.time / 60)} giờ ${route.time % 60} phút`
                  : `${route.time} phút`}
              </p>
            </div>
          </div>
        </div>
      )}


      {displayedShops.length > 0 && (
        <section aria-label="Danh sách shop trên bản đồ" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayedShops.map((shop) => (
            <article key={shop.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <UserAvatar src={shop.logoAvatar} name={shop.name} className="h-12 w-12 rounded-full" />
                <div className="min-w-0">
                  <h3 className="truncate font-bold text-slate-900">{shop.name}</h3>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{formatShopAddress(shop.address) || 'Chưa cập nhật địa chỉ'}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => focusOnShop(shop)}
                  className="flex-1 rounded-xl border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                >
                  Xem trên bản đồ
                </button>
                <Link
                  to={`/shop/${encodeURIComponent(shop.id)}`}
                  className="flex-1 rounded-xl bg-doosii-primary px-3 py-2 text-center text-xs font-semibold text-white hover:bg-doosii-primary/90"
                >
                  Xem shop
                </Link>
              </div>
            </article>
          ))}
        </section>
      )}

    </div>
  );
};

export default MapPage;
