export const geocodingUrl = import.meta.env.VITE_GEOCODING_URL || '';
export const geocodingProvider = geocodingUrl ? 'custom' : import.meta.env.DEV ? 'photon' : null;

export function formatShopAddress(address) {
  if (typeof address === 'string') return address;
  if (!address) return '';
  if (!address.area && !address.province) return address.detail || '';
  return [address.detail, address.area, address.province || 'TP. Hồ Chí Minh', 'Việt Nam']
    .filter(Boolean).join(', ');
}

function validCoordinates(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

function photonLabel(properties) {
  const streetAddress = [properties.housenumber, properties.street].filter(Boolean).join(' ');
  return [properties.name, streetAddress, properties.district || properties.locality,
    properties.city || properties.county || properties.state]
    .filter((part, index, parts) => part && parts.indexOf(part) === index).join(', ');
}

export async function geocodeShopAddress(address) {
  const query = typeof address === 'string' ? address.trim() : formatShopAddress(address);
  if (!query) throw new Error('Vui lòng nhập địa chỉ cần tìm.');
  if (!geocodingProvider) {
    throw new Error('Chưa cấu hình dịch vụ xác định tọa độ. Admin có thể chọn vị trí trên bản đồ.');
  }

  const url = geocodingProvider === 'photon'
    ? new URL('/photon/api', window.location.origin)
    : new URL(geocodingUrl, window.location.origin);
  url.searchParams.set('q', query);
  url.searchParams.set('limit', '8');
  if (geocodingProvider === 'photon') {
    url.searchParams.set('bbox', '106.5,10.6,107.0,11.0');
  } else {
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('countrycodes', 'vn');
  }

  let response;
  try {
    response = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch {
    throw new Error('Không kết nối được dịch vụ tìm địa chỉ. Hãy thử lại hoặc chọn vị trí trên bản đồ.');
  }
  if (!response.ok) throw new Error('Dịch vụ tìm địa chỉ không phản hồi. Hãy thử lại hoặc chọn vị trí trên bản đồ.');
  const results = await response.json();
  const candidates = geocodingProvider === 'photon'
    ? (results.features || []).map(feature => ({
      lat: Number(feature.geometry?.coordinates?.[1]),
      lng: Number(feature.geometry?.coordinates?.[0]),
      label: photonLabel(feature.properties || {}) || query,
    }))
    : (Array.isArray(results) ? results : []).map(item => ({
      lat: Number(item.lat), lng: Number(item.lon), label: item.display_name || query,
    }));
  const valid = candidates.filter(item => validCoordinates(item.lat, item.lng));
  if (!valid.length) throw new Error('Không tìm được vị trí phù hợp. Hãy thử địa chỉ ngắn hơn hoặc chọn vị trí trên bản đồ.');
  return valid;
}
