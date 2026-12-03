import { axiosClient, unwrap } from './axiosClient.js';

export const adminApi = {
  analytics: signal => axiosClient.get('/admin/analytics', { signal }).then(unwrap),
  applications: (status, signal) => axiosClient.get('/admin/kyc-requests', { params: { status: status || undefined }, signal }).then(unwrap),
  application: (id, signal) => axiosClient.get(`/admin/kyc-requests/${encodeURIComponent(id)}`, { signal }).then(unwrap),
  approve: (id, payload) => axiosClient.put(`/admin/kyc-requests/${encodeURIComponent(id)}/approve`, payload).then(unwrap),
  reject: (id, reason) => axiosClient.put(`/admin/kyc-requests/${encodeURIComponent(id)}/reject`, { reason }).then(unwrap),
};
