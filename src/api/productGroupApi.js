import { axiosClient, unwrap } from './axiosClient.js';

export const productGroupApi = {
  create: (storeId, body, config) => axiosClient.post(`/stores/${storeId}/product-groups`, body, config).then(unwrap),
  update: (id, body, config) => axiosClient.put(`/product-groups/${id}`, body, config).then(unwrap),
  detail: (id, signal) => axiosClient.get(`/product-groups/${id}`, { signal, publicRequest: true }).then(unwrap),
  managed: (id, signal) => axiosClient.get(`/product-groups/${id}/manage`, { signal }).then(unwrap),
  mine: (params, signal) => axiosClient.get('/product-groups/mine', { params, signal }).then(unwrap),
  listForShop: (storeId, params, signal) => axiosClient.get(`/stores/${storeId}/product-groups`, { params, signal, publicRequest: true }).then(unwrap),
};
