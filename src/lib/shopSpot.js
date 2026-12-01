import { adaptCommunityPost, communityId, communityPage } from './communityAdapter.js';
export const spotShopId = communityId;
export function spotPage(value) { return /^\d+$/.test(String(value)) && Number(value) >= 1 && Number(value) <= 1000000 ? Number(value) : 1; }
export function adaptShopSpotPage(result, storeId) {
  return communityPage(result, item => {
    const post = adaptCommunityPost(item);
    if (post.postType !== 'OTHER' || !post.media.some(m => Number(m.store?.id) === Number(storeId) && !m.attachmentUnavailable)) throw new Error('Bài chia sẻ không thuộc shop này.');
    return post;
  });
}
export function shopSpotReturnPath(value) {
  if (typeof value !== 'string' || /[\s\\#]/.test(value) || !/^\/shop\/[1-9]\d*\?tab=spot(?:&spotPage=[1-9]\d*)?$/.test(value)) return null;
  const url = new URL(value, 'https://local.invalid');
  return spotShopId(url.pathname.split('/').at(-1)) && spotPage(url.searchParams.get('spotPage') || '1') === Number(url.searchParams.get('spotPage') || 1) ? value : null;
}
