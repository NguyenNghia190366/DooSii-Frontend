import { axiosClient, unwrap } from './axiosClient.js';
export const codFeeWalletApi = {
  reviews: (page, signal) => axiosClient.get('/admin/cod-fee-top-ups/reviews', { params: { page }, signal }).then(unwrap),
  topUps: signal => axiosClient.get('/seller/cod-fee-wallet/top-ups', { signal }).then(unwrap),
  topUp: (id, signal) => axiosClient.get('/seller/cod-fee-wallet/top-ups/' + Number(id), { signal }).then(unwrap),
  createTopUp: (body, config) => axiosClient.post('/seller/cod-fee-wallet/top-ups', body, config).then(unwrap),
  get: (page = 1, signal) => axiosClient.get('/seller/cod-fee-wallet', { params: { page }, signal }).then(unwrap),
};
