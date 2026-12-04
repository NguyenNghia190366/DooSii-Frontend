import { axiosClient, unwrap } from './axiosClient.js';

export const orderApi = {
  cancel: (id, body, config) => axiosClient.post(`/Orders/${encodeURIComponent(id)}/cancel`, body, config).then(unwrap),
  collectCod: (id, body, config) => axiosClient.post(`/Orders/${encodeURIComponent(id)}/collect-cod`, body, config).then(unwrap),
  quote: (id, signal, receiverProvinceCode, shippingOptionCode) => axiosClient.get(`/Orders/quote/${encodeURIComponent(id)}`, { signal, params: receiverProvinceCode || shippingOptionCode ? { receiverProvinceCode, shippingOptionCode } : undefined }).then(unwrap),
  quotePassCod: (id, signal, receiverProvinceCode, receiverAddress) => axiosClient.get(`/Orders/pass/${encodeURIComponent(id)}/quote`, { signal, params: { receiverProvinceCode, receiverAddress } }).then(unwrap),
  createPassCod: (body, config) => axiosClient.post('/Orders/pass/cod', body, config).then(unwrap),
  createPass: (body, config) => axiosClient.post('/Orders/pass', body, config).then(unwrap),
  create: (body, config) => axiosClient.post('/Orders/create-escrow', body, config).then(unwrap),
  purchases: signal => axiosClient.get('/Orders/my-purchases', { signal }).then(unwrap),
  sales: signal => axiosClient.get('/Orders/my-sales', { signal }).then(unwrap),
  detail: (id, signal) => axiosClient.get(`/Orders/${encodeURIComponent(id)}`, { signal }).then(unwrap),
  ship: (id, body, config) => axiosClient.post(`/Orders/${encodeURIComponent(id)}/ship`, body, config).then(unwrap),
  delivered: (id, body, config) => axiosClient.post(`/Orders/${encodeURIComponent(id)}/delivered`, body, config).then(unwrap),
  requestPaidCancellation: (id, body, config) => axiosClient.post(`/Orders/${encodeURIComponent(id)}/dispute`, { reason: body.reason, evidenceImages: [] }, config).then(unwrap),
  confirmReceived: (id, body, config) => axiosClient.post(`/Orders/${encodeURIComponent(id)}/confirm-received`, body, config).then(unwrap),
};

export const paymentApi = {
  qr: (id, config) => axiosClient.post('/Payments/payos-qr', { orderId: Number(id) }, config).then(unwrap),
  status: (id, signal) => axiosClient.get(`/Payments/order/${encodeURIComponent(id)}/status`, { signal }).then(unwrap),
};
