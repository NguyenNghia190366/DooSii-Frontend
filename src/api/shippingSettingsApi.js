import { axiosClient, unwrap } from './axiosClient.js';
export const shippingSettingsApi = {
  provinces: signal => axiosClient.get('/shipping/provinces', { signal, publicRequest: true }).then(unwrap),
  get: (id, signal) => axiosClient.get(`/shipping/stores/${id}`, { signal }).then(unwrap),
  save: (id, body, config) => axiosClient.put(`/shipping/stores/${id}`, body, config).then(unwrap),
};
