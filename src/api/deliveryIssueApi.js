import { axiosClient, unwrap } from './axiosClient';
export const deliveryIssueApi = {
  get: (id, signal) => axiosClient.get(`/orders/${id}/delivery-issue`, { signal }).then(unwrap),
  change: (id, action, body, config) => axiosClient.post(`/orders/${id}/delivery-issue/${action}`, body, config).then(unwrap),
};
