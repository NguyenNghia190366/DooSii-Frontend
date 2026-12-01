import { axiosClient, unwrap } from './axiosClient.js';
export const bankTransferApi = {
  refund: (id, signal) => axiosClient.get(`/Orders/${id}/refund-transfer`, { signal }).then(unwrap),
  requestRefund: (id, body, config) => axiosClient.post(`/Orders/${id}/refund-transfer`, body, config).then(unwrap),
  list: (page, signal, pickupReservationId) => axiosClient.get('/admin/bank-transfers', { params: { page, ...(pickupReservationId ? { pickupReservationId } : {}) }, signal }).then(unwrap),
  requestCorrection: (id, body, config) => axiosClient.post(`/admin/bank-transfers/${id}/request-correction`, body, config).then(unwrap),
  approve: (id, body, config) => axiosClient.post(`/admin/bank-transfers/${id}/approve`, body, config).then(unwrap),
  sync: (id, config) => axiosClient.post(`/admin/bank-transfers/${id}/sync`, {}, config).then(unwrap),
};
