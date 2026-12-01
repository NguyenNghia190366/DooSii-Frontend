import { axiosClient, unwrap } from './axiosClient.js';

export const authApi = {
  forgotPassword: (payload, signal) => axiosClient.post('/Auth/forgot-password', payload, { publicRequest: true, signal }).then(unwrap),
  verifyOtp: (payload, signal) => axiosClient.post('/Auth/verify-otp', payload, { publicRequest: true, signal }).then(unwrap),
  resetPassword: (payload, signal) => axiosClient.post('/Auth/reset-password', payload, { publicRequest: true, signal }).then(unwrap),
  login: payload => axiosClient.post('/Auth/login', payload, { publicRequest: true }).then(unwrap),
  register: payload => axiosClient.post('/Auth/register', payload, { publicRequest: true }).then(unwrap),
  me: () => axiosClient.get('/Auth/me').then(unwrap),
};
