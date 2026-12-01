const coordinate = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);

export function hasShopLocation(shop) {
  return Number.isFinite(shop?.lat) && Number.isFinite(shop?.lng) &&
    shop.lat >= -90 && shop.lat <= 90 && shop.lng >= -180 && shop.lng <= 180;
}

export function adaptShop(item) {
  const location = item.locations?.[0];
  const mediaUrls = item.mediaUrls || [];
  return {
    id: item.id ?? item.storeId, ownerId: item.ownerId, applicationId: item.applicationId,
    name: item.name ?? item.storeName, description: item.description || '',
    phone: item.phone || '', email: item.contactEmail || '', openingHours: item.openingHours || '',
    address: item.address || location?.address || '',
    lat: coordinate(item.latitude ?? location?.latitude), lng: coordinate(item.longitude ?? location?.longitude),
    status: item.isActive === false ? 'inactive' : 'active', source: 'backend',
    logoAvatar: item.avatarUrl || '', coverImage: mediaUrls[0] || '', mediaUrls,
    establishedDate: item.establishedDate?.slice(0, 10) || '', taxCode: item.taxCode || '',
    rating: item.ratingAverage, ratingCount: item.ratingCount, distanceKm: item.distanceKm,
  };
}

export function adaptShopPage(page) {
  return { ...page, items: (page.items || []).map(adaptShop) };
}
