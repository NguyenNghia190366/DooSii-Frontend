import { axiosClient, unwrap } from './axiosClient.js';

export const userApi = {
  updateProfile: payload => axiosClient.put('/users/profile', payload).then(unwrap),
  getApplication: () => axiosClient.get('/users/seller-application/me').then(unwrap),
  createApplication: payload => axiosClient.post('/users/seller-application', payload).then(unwrap),
  updateApplication: payload => axiosClient.put('/users/seller-application/me', payload).then(unwrap),
  deleteApplication: () => axiosClient.delete('/users/seller-application/me').then(unwrap),
};
