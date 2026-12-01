import { axiosClient, unwrap } from './axiosClient.js';

export const shopApi = {
  update: (id, data) => axiosClient.put(`/stores/${id}`, data).then(unwrap),
  me: signal => axiosClient.get('/stores/me', { signal }).then(unwrap),
  detail: (id, signal) => axiosClient.get(`/stores/${id}`, { signal, publicRequest: true }).then(unwrap),
  list: (params, signal) => axiosClient.get('/stores', { params, signal, publicRequest: true }).then(unwrap),
  nearby: (params, signal) => axiosClient.get('/map/nearby-stores', { params, signal, publicRequest: true }).then(unwrap),
};
