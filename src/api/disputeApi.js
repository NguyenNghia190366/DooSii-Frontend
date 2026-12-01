import { axiosClient, unwrap } from './axiosClient.js';
export const disputeApi = {
  forOrder: (id, signal) => axiosClient.get(`/Orders/${id}/dispute`, { signal }).then(unwrap),
  create: (id, body, config) => axiosClient.post(`/Orders/${id}/dispute`, body, config).then(unwrap),
  list: (params, signal) => axiosClient.get('/Admin/disputes', { params, signal }).then(unwrap),
  arbitrate: (id, body, config) => axiosClient.post(`/Admin/disputes/${id}/arbitrate`, body, config).then(unwrap),
};
