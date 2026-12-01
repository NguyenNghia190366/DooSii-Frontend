import { axiosClient, unwrap } from './axiosClient.js';
export const walletApi = {
  access: signal => axiosClient.get('/seller/wallet/access', { signal }).then(unwrap),
  withdraw: (body, config) => axiosClient.post('/seller/wallet/withdraw', body, config).then(unwrap),
  summary: signal => axiosClient.get('/seller/wallet', { signal }).then(unwrap),
  transactions: (page, filter, signal) => axiosClient.get('/seller/wallet/transactions', { params: { page, filter }, signal }).then(unwrap),
  adminList: (params, signal) => axiosClient.get('/Admin/withdrawals', { params, signal }).then(unwrap),
  process: (id, body, config) => axiosClient.post(`/Admin/withdrawals/${id}/process`, body, config).then(unwrap),
  withdrawals: signal => axiosClient.get('/seller/wallet/withdrawals', { signal }).then(unwrap),
};
