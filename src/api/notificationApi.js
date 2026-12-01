import { axiosClient, unwrap } from './axiosClient.js';

export const notificationApi = {
  list: (unreadOnly, signal) => axiosClient.get('/Notifications', { params: { unreadOnly }, signal }).then(unwrap),
  unreadCount: signal => axiosClient.get('/Notifications/unread-count', { signal }).then(unwrap),
  read: (id, config) => axiosClient.put(`/Notifications/${id}/read`, undefined, config).then(unwrap),
  readAll: config => axiosClient.put('/Notifications/read-all', undefined, config).then(unwrap),
};
