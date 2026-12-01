export function communityId(value) {
  const id = Number(value);
  return /^\d+$/.test(String(value)) && Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}
export function communityIdentity(type, id) {
  const postId = communityId(id), requested = String(type || '').toUpperCase();
  const postType = requested === 'SPOT' ? 'OTHER' : requested;
  if (!postId || postType && !['PASS', 'OTHER'].includes(postType)) return null;
  return { postType: postType || null, postId, key: `post:${postId}`, path: `/community/posts/${postId}` };
}
export function adaptCommunityPost(item) {
  const identity = communityIdentity(item.type, item.id);
  if (!identity || !['PASS', 'OTHER'].includes(item.type)) throw new Error('Dữ liệu bài viết không hợp lệ.');
  const media = [...(item.media || [])].sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id);
  return {
    ...identity, id: identity.postId, title: item.title, content: item.postDescription, postDescription: item.postDescription,
    sellerPrice: item.sellerPrice, passInfo: item.passInfo, price: item.passInfo?.price, size: item.passInfo?.size, conditionPercent: item.passInfo?.conditionPercent,
    tags: item.passInfo?.styleTagIds || [], status: item.visibilityStatus, saleStatus: item.saleStatus, isPassReserved: item.isPassReserved === true, hiddenByAdmin: !!item.hiddenByAdmin,
    version: item.version, createdAt: item.createdAt, updatedAt: item.updatedAt, author: item.author,
    summary: item.summary, distanceKm: item.distanceKm, media,
    images: media.filter(m => m.mediaType === 'IMAGE').map(m => ({ id: m.id, imageUrl: m.sourceUrl, displayOrder: m.displayOrder })),
  };
}
export function communityPage(result, map = item => item) {
  if (!Array.isArray(result?.items) || !Number.isInteger(result.totalItems) || result.totalItems < 0 || !Number.isInteger(result.page) || result.page < 1 || !Number.isInteger(result.pageSize) || result.pageSize < 1) throw new Error('Dữ liệu phân trang cộng đồng không hợp lệ.');
  return { ...result, totalCount: result.totalItems, totalPages: Math.ceil(result.totalItems / result.pageSize), items: result.items.map(map) };
}
export function readCommunityQuery(params) {
  const tab = ['newest', 'by-style', 'near-you'].includes(params.get('tab')) ? params.get('tab') : 'newest';
  const rawPage = params.get('page') || '1';
  const page = /^\d+$/.test(rawPage) && Number(rawPage) >= 1 && Number(rawPage) <= 1000000 ? Number(rawPage) : 1;
  const radiusKm = [1, 3, 5, 10].includes(Number(params.get('radius'))) ? Number(params.get('radius')) : 5;
  return { tab, page, pageSize: 12, style: (params.get('style') || '').trim().slice(0, 100), radiusKm };
}
export function parseCommunityLocation(latitude, longitude) {
  if (latitude == null || longitude == null || String(latitude).trim() === '' || String(longitude).trim() === '') return null;
  const lat = Number(latitude), lng = Number(longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
