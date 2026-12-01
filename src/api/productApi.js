import { axiosClient, unwrap } from './axiosClient.js';

export const productApi = {
  catalog: (params, signal) => axiosClient.get('/products', { params, signal, publicRequest: true }).then(unwrap),
  listForShop: (shopId, params, signal) => axiosClient.get(`/stores/${shopId}/products`, { params, signal, publicRequest: true }).then(unwrap),
  detail: (id, signal) => axiosClient.get(`/products/${id}`, { signal, publicRequest: true }).then(unwrap),
  categories: signal => axiosClient.get('/products/categories', { signal, publicRequest: true }).then(unwrap),
  mine: (params, signal) => axiosClient.get('/products/mine', { params, signal }).then(unwrap),
  managed: (id, signal) => axiosClient.get(`/products/${id}/manage`, { signal }).then(unwrap),
  create: (shopId, body, config) => axiosClient.post(`/stores/${shopId}/products`, body, config).then(unwrap),
  update: (id, body, config) => axiosClient.put(`/products/${id}`, body, config).then(unwrap),
  publish: (id, body, config) => axiosClient.patch(`/products/${id}/publication`, body, config).then(unwrap),
};

