import axios from 'axios';
import { tokenStorage } from './tokenStorage.js';
import { createSessionRefresh } from './sessionRefresh.js';

export function getApiError(error) {
  const body = error.response?.data;
  const errors = Array.isArray(body?.errors) ? body.errors : Object.values(body?.errors || {}).flat();
  return errors.filter(Boolean).join(' ') || body?.message || body?.title ||
    (error.code === 'ECONNABORTED' ? 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.' :
      !error.response && axios.isAxiosError(error) ? 'Không kết nối được máy chủ. Vui lòng thử lại.' : error.message) || 'Có lỗi xảy ra.';
}

export function unwrap(response) {
  if (response.data?.success !== true) {
    const error = new Error(response.data?.message || 'Yêu cầu không thành công.');
    error.response = response;
    throw error;
  }
  return response.data.data;
}

export function createApiClient(storage, options = {}) {
  const client = axios.create({ baseURL: '/api', timeout: 20000, ...options });
  const refreshClient = axios.create({ baseURL: '/api', timeout: 20000, ...options });
  const sessionRefresh = createSessionRefresh(storage, refreshToken => refreshClient.post('/Auth/refresh', { refreshToken }).then(unwrap));
  client.sessionRefresh = sessionRefresh;
  client.interceptors.request.use(config => {
    if (!config.publicRequest) {
      const session = storage.get();
      config.sessionEpoch ??= storage.epoch();
      if (config.sessionEpoch !== storage.epoch()) throw new Error('Phiên đăng nhập đã thay đổi.');
      if (session?.token) config.headers.set('Authorization', `Bearer ${session.token}`);
      config.sentToken = session?.token;
    }
    return config;
  });
  client.interceptors.response.use(response => response, async error => {
    const config = error.config;
    if (error.response?.status !== 401 || !config || config.publicRequest) throw error;
    if (config.sessionEpoch !== storage.epoch()) throw error;
    const session = storage.get();
    if (config.retried || !session?.refreshToken) {
      storage.clear();
      throw error;
    }
    config.retried = true;
    // A request may return 401 after another request has already refreshed.
    await sessionRefresh.refresh(config.sessionEpoch, config.sentToken);
    if (config.sessionEpoch !== storage.epoch()) throw new Error('Phiên đăng nhập đã thay đổi.');
    return client(config);
  });
  return client;
}

export const axiosClient = createApiClient(tokenStorage, {
  baseURL: import.meta.env?.VITE_API_BASE_URL || '/api',
});
