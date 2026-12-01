import { axiosClient, unwrap } from './axiosClient.js';

export const storeReviewApi = {
  list: (storeId, params, signal) => axiosClient.get(`/stores/${storeId}/reviews`, { params, signal, publicRequest: true }).then(unwrap),
  mine: (storeId, orderId, signal) => axiosClient.get(`/stores/${storeId}/reviews/mine`, { params: { orderId }, signal }).then(unwrap),
  orderContext: (orderId, signal) => axiosClient.get(`/orders/${orderId}/review-context`, { signal }).then(unwrap),
  create: (storeId, body, config) => axiosClient.post(`/stores/${storeId}/reviews`, body, config).then(unwrap),
  update: (storeId, reviewId, body, config) => axiosClient.put(`/stores/${storeId}/reviews/${reviewId}`, body, config).then(unwrap),
  remove: (storeId, reviewId, config) => axiosClient.delete(`/stores/${storeId}/reviews/${reviewId}`, config).then(unwrap),
};
