import { axiosClient, unwrap } from './axiosClient.js';
export const passVerificationApi = {
  me: signal => axiosClient.get('/pass-verification/me', { signal }).then(unwrap),
  submit: (body, config) => axiosClient.post('/pass-verification/me', body, config).then(unwrap),
  list: (page, signal) => axiosClient.get('/pass-verification/admin', { params: { page }, signal }).then(unwrap),
  detail: (id, signal) => axiosClient.get(`/pass-verification/admin/${id}`, { signal }).then(unwrap),
  image: (id, side, signal) => axiosClient.get(`/pass-verification/${id}/images/${side}`, { responseType: 'blob', signal }).then(r => r.data),
  review: (id, body, config) => axiosClient.post(`/pass-verification/admin/${id}/review`, body, config).then(unwrap),
};
