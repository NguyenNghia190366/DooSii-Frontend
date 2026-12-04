import { axiosClient, unwrap } from './axiosClient.js';

export const shopApi = {
  update: (id, data) => axiosClient.put(`/stores/${encodeURIComponent(id)}`, data).then(unwrap),
  me: signal => axiosClient.get('/stores/me', { signal }).then(unwrap),
  detail: (id, signal) => axiosClient.get(`/stores/${encodeURIComponent(id)}`, { signal, publicRequest: true }).then(unwrap),
  list: (params, signal) => axiosClient.get('/stores', { params, signal, publicRequest: true }).then(unwrap),
  nearby: (params, signal) => axiosClient.get('/map/nearby-stores', { params, signal, publicRequest: true }).then(unwrap),
};
