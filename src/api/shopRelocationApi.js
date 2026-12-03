import { axiosClient, unwrap } from './axiosClient.js';

export const shopRelocationApi = {
  adminList: (params, signal) => axiosClient.get('/admin/shop-relocations', { params, signal }).then(unwrap),
  adminDetail: (id, signal) => axiosClient.get(`/admin/shop-relocations/${encodeURIComponent(id)}`, { signal }).then(unwrap),
  review: (id, body, config) => axiosClient.post(`/admin/shop-relocations/${encodeURIComponent(id)}/review`, body, config).then(unwrap),
  list: (storeId, params, signal) => axiosClient.get(`/stores/${encodeURIComponent(storeId)}/relocation-requests`, { params, signal }).then(unwrap),
  create: (storeId, body, config) => axiosClient.post(`/stores/${encodeURIComponent(storeId)}/relocation-requests`, body, config).then(unwrap),
  cancel: (storeId, requestId, config) => axiosClient.post(`/stores/${encodeURIComponent(storeId)}/relocation-requests/${encodeURIComponent(requestId)}/cancel`, {}, config).then(unwrap),
};
