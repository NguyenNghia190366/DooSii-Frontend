import { axiosClient, unwrap } from './axiosClient.js';
import { adaptPickup, pickupId, pickupPage } from '../lib/pickup.js';
const path = id => { if (!pickupId(id)) throw new Error('Lượt giữ không hợp lệ.'); return `/pickup-reservations/${Number(id)}`; };
export const pickupApi = {
  settings: signal => axiosClient.get('/pickup-reservations/settings/me', { signal }).then(unwrap),
  saveSettings: (body, config) => axiosClient.put('/pickup-reservations/settings/me', body, config).then(unwrap),
  quote: (id, signal) => { if (!pickupId(id)) throw new Error('Sản phẩm không hợp lệ.'); return axiosClient.get(`/pickup-reservations/quote/${Number(id)}`, { signal }).then(unwrap); },
  list: (view, params, signal) => { if (!['mine', 'shop'].includes(view)) throw new Error('Danh sách không hợp lệ.'); return axiosClient.get(`/pickup-reservations/${view}`, { params, signal }).then(unwrap).then(pickupPage); },
  detail: (id, signal) => axiosClient.get(path(id), { signal }).then(unwrap).then(adaptPickup),
  create: (body, config) => axiosClient.post('/pickup-reservations', body, config).then(unwrap).then(adaptPickup),
  accept: (id, body, config) => axiosClient.post(`${path(id)}/accept`, body, config).then(unwrap).then(adaptPickup),
  reject: (id, body, config) => axiosClient.post(`${path(id)}/reject`, body, config).then(unwrap).then(adaptPickup),
  cancel: (id, body, config) => axiosClient.post(`${path(id)}/cancel`, body, config).then(unwrap).then(adaptPickup),
  complete: (id, body, config) => axiosClient.post(`${path(id)}/complete`, body, config).then(unwrap).then(adaptPickup),
  verify: (id, body, config) => axiosClient.post(`${path(id)}/verify-code`, body, config).then(unwrap).then(adaptPickup),
  code: (id, config) => axiosClient.get(`${path(id)}/pickup-code`, { ...config, headers: { 'Cache-Control': 'no-store' } }).then(unwrap),
};
