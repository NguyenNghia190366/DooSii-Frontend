import { axiosClient, unwrap } from './axiosClient';
export const shipmentApi = {
  get: (id, signal) => axiosClient.get(`/Orders/${id}/shipment`, { signal }).then(unwrap),
  sync: (id, config) => axiosClient.post(`/Orders/${id}/shipment/sync`, {}, config).then(unwrap),
};
