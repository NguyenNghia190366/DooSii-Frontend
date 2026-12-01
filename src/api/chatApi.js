import { axiosClient, unwrap } from './axiosClient.js';
export const chatApi = {
  create: (body, config) => axiosClient.post('/chat/conversations', body, config).then(unwrap),
  list: (params, signal) => axiosClient.get('/chat/conversations', { params, signal }).then(unwrap),
  detail: (id, signal) => axiosClient.get(`/chat/conversations/${id}`, { signal }).then(unwrap),
  messages: (id, params, signal) => axiosClient.get(`/chat/conversations/${id}/messages`, { params, signal }).then(unwrap),
  send: (id, body, config) => axiosClient.post(`/chat/conversations/${id}/messages`, body, config).then(unwrap),
  card: (id, body, config) => axiosClient.post(`/chat/conversations/${id}/product-card`, body, config).then(unwrap),
  read: (id, upToId, config) => axiosClient.put(`/chat/conversations/${id}/read`, undefined, { ...config, params: { upToId } }).then(unwrap),
};
