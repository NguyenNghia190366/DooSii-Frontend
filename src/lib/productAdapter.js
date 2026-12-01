export const isApiProductId = id => /^\d+$/.test(String(id || ''));

export function parseStyleTags(value) {
  if (!value) return [];
  if (Array.isArray(value)) return [...new Set(value.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean))];
  if (typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parseStyleTags(parsed);
  } catch { /* The API also accepts comma-separated tags. */ }
  return [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))];
}

export function adaptApiProduct(item) {
  const images = [...(item.images || [])].sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id);
  const media = images.filter(image => image.imageUrl).map(image => ({
    id: `api-image-${image.id}`, url: image.imageUrl, type: 'image/jpeg', name: `Ảnh ${image.displayOrder + 1}`, size: 1,
  }));
  const details = item.details;
  return {
    id: item.productId ?? item.id, shopId: item.store?.storeId ?? item.storeId, sellerId: item.sellerId,
    productGroupId: item.productGroupId ?? null,
    name: item.title, description: item.description || '', price: item.price,
    size: item.size || '', conditionPercent: item.conditionPercent, status: item.status,
    tags: parseStyleTags(item.styleTags), categoryId: item.category?.id,
    category: item.category?.name || '', categorySlug: item.category?.slug || '',
    image: media[0]?.url || '', coverMediaId: media[0]?.id, media,
    sellType: 'shop', source: 'backend', createdAt: item.createdAt, updatedAt: item.updatedAt,
    version: item.version, isPublished: item.isPublished !== false,
    ...(details ? { brand: details.brand || '', origin: details.origin || '', material: details.material,
      garmentType: details.garmentType, condition: details.condition, colors: details.colors || [],
      ...(details.styleTagIds?.length ? { styleTagIds: details.styleTagIds } : {}),
      hasDefects: details.hasDefects, measurements: details.measurements || [],
      sizeGuide: details.sizeGuideUrl ? { id: 'api-size-guide', url: details.sizeGuideUrl, name: 'Bảng size', type: 'image/jpeg', size: 1 } : null,
      defects: (details.defects || []).map((row, index) => {
        const uploadedMedia = (row.imageUrls || []).map((url, i) => ({ id: `api-defect-${index}-${i}`, url, name: `Ảnh khuyết điểm ${i + 1}`, type: 'image/jpeg', size: 1 }));
        return { ...row, note: row.note || '', uploadedMedia, mediaIds: uploadedMedia.map(m => m.id) };
      }) } : {}),
    shop: item.store ? { id: item.store.storeId, name: item.store.storeName,
      address: item.store.storeAddress || '', phone: item.store.storePhone || '',
      location: item.store.storeLocation, rating: item.store.ratingAverage, ratingCount: item.store.ratingCount } : null,
  };
}

export function adaptApiProductPage(page) {
  return { ...page, items: (page.items || []).map(adaptApiProduct) };
}

export const productStatusLabels = { AVAILABLE: 'Đang bán', LOCKED: 'Đang được giữ', SOLD: 'Đã bán' };
