import { axiosClient, unwrap } from './axiosClient.js';
export const announcementApi = {
  upcoming: (storeId, signal) => axiosClient.get('/announcements/upcoming', { params: { storeId: storeId || undefined }, signal, publicRequest: true }).then(unwrap),
  mine: signal => axiosClient.get('/seller/announcements', { signal }).then(unwrap),
  options: signal => axiosClient.get('/seller/announcements/options', { signal }).then(unwrap),
  create: (body, config) => axiosClient.post('/seller/announcements', body, config).then(unwrap),
};
