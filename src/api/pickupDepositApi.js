import { axiosClient, unwrap } from './axiosClient.js';
import { pickupId } from '../lib/pickup.js';
const path = id => { if (!pickupId(id)) throw new Error('Lượt giữ không hợp lệ.'); return `/pickup-deposits/${id}`; };
export const pickupDepositApi = {
  get: (id, signal) => axiosClient.get(path(id), { signal }).then(unwrap),
  qr: (id, config) => axiosClient.post(`${path(id)}/qr`, {}, config).then(unwrap),
  refund: (id, body, config) => { if (!pickupId(id)) throw new Error('Khoản thu không hợp lệ.'); return axiosClient.post(`/pickup-deposits/receipts/${id}/refund`, body, config).then(unwrap); },
  updateRefund: (id, body, config) => { if (!pickupId(id)) throw new Error('Khoản thu không hợp lệ.'); return axiosClient.put(`/pickup-deposits/receipts/${id}/refund-destination`, body, config).then(unwrap); },
  dispute: (id, body, config) => axiosClient.post(`${path(id)}/dispute`, body, config).then(unwrap),
  reviews: (page, signal, status = 'pending') => axiosClient.get('/pickup-deposits/reviews', { params: { page, status }, signal }).then(unwrap),
  resolve: (id, body, config) => axiosClient.post(`${path(id)}/resolve`, body, config).then(unwrap),
};
