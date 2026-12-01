import { axiosClient, unwrap } from './axiosClient.js';
import { adaptCommunityPost, communityId, communityPage } from '../lib/communityAdapter.js';
import { tokenStorage } from './tokenStorage.js';

function path(id) { const parsed = communityId(id); if (!parsed) throw new Error('ID bài viết không hợp lệ.'); return `/community/posts/${parsed}`; }
const read = signal => ({ signal, publicRequest: !tokenStorage.get() });
const detail = (type, id, signal) => axiosClient.get(path(id), read(signal)).then(unwrap).then(adaptCommunityPost);
export const communityApi = {
  shopSpots: (storeId, params, signal) => {
    const id = communityId(storeId); if (!id) return Promise.reject(new Error('Shop không hợp lệ.'));
    return axiosClient.get('/community/posts', { params: { ...params, storeId: id }, ...read(signal) }).then(unwrap).then(page => communityPage(page, adaptCommunityPost));
  },
  feed: (params, signal) => axiosClient.get('/community/posts', { params, ...read(signal) }).then(unwrap).then(page => communityPage(page, adaptCommunityPost)),
  detail,
  summaries: (items, signal) => Promise.all(items.map(item => detail(null, item.postId, signal).then(post => post.summary))),
  create: (type, body, config) => axiosClient.post('/community/posts', body, { timeout: 180000, ...config }).then(unwrap).then(adaptCommunityPost),
  update: (id, body, config) => axiosClient.put(path(id), body, { timeout: 180000, ...config }).then(unwrap).then(adaptCommunityPost),
  visibility: (id, body, config) => axiosClient.patch(`${path(id)}/visibility`, body, config).then(unwrap).then(adaptCommunityPost),
  sale: (id, body, config) => axiosClient.patch(`${path(id)}/sale-status`, body, config).then(unwrap).then(adaptCommunityPost),
  like: (type, id, liked, config) => liked ? axiosClient.put(`${path(id)}/reaction`, null, config).then(unwrap) : axiosClient.delete(`${path(id)}/reaction`, config).then(unwrap),
  comments: (type, id, params, signal) => axiosClient.get(`${path(id)}/comments`, { ...read(signal), params }).then(unwrap).then(page => communityPage(page)),
  comment: (type, id, body, config) => axiosClient.post(`${path(id)}/comments`, body, config).then(unwrap),
  deleteComment: (type, id, commentId, config) => { if (!communityId(commentId)) throw new Error('ID bình luận không hợp lệ.'); return axiosClient.delete(`${path(id)}/comments/${commentId}`, config).then(unwrap); },
  report: (type, id, body, config) => axiosClient.post(`${path(id)}/reports`, body, config).then(unwrap),
  reports: (params, signal) => axiosClient.get('/community/moderation/reports', { params, signal }).then(unwrap).then(page => communityPage(page)),
  moderationPost: (id, signal) => axiosClient.get(`/community/moderation/reports/${id}/post`, { signal }).then(unwrap).then(adaptCommunityPost),
  resolveReport: (id, body, config) => axiosClient.put(`/community/moderation/reports/${id}/resolve`, body, config).then(unwrap),
};
