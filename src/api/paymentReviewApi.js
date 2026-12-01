import { axiosClient, unwrap } from './axiosClient.js';
export const paymentReviewApi = {
  list: (params, signal) => axiosClient.get('/admin/payment-reviews', { params, signal }).then(unwrap),
  resolve: (id, body, config) => axiosClient.post(`/admin/payment-reviews/${id}/resolve`, body, config).then(unwrap),
};
