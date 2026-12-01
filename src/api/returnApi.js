import { axiosClient, unwrap } from './axiosClient';

export const returnApi = {
  get: (id, signal) => axiosClient.get(`/returns/${id}`, { signal }).then(unwrap),
  pending: signal => axiosClient.get('/returns/admin/pending', { signal }).then(unwrap),
  create: (id, body, config) => axiosClient.post(`/returns/${id}`, body, config).then(unwrap),
  change: (id, action, body, config) => axiosClient.post(`/returns/${id}/${action}`, body, config).then(unwrap),
};
