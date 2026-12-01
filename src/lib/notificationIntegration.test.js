import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationTarget, adaptNotification } from './notificationAdapter.js';
import { notificationApi } from '../api/notificationApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';

test('notification adapter maps BE read flag and old store link without inventing destinations', () => {
  assert.deepEqual(adaptNotification({ id: 9, title: 'Shop', message: 'Khui kiện', isRead: true, createdAt: '2026-10-14T00:00:00Z', targetUrl: '/stores/12' }),
    { id: 9, title: 'Shop', message: 'Khui kiện', read: true, createdAt: '2026-10-14T00:00:00Z', target: '/shop/12' });
  assert.equal(notificationTarget('/orders/25'), '/orders/25');
  assert.equal(notificationTarget('/shop/12?tab=reviews'), '/shop/12?tab=reviews');
  assert.equal(notificationTarget('/wallet'), null);
  assert.equal(notificationTarget('/cod-fee-wallet'), '/cod-fee-wallet');
  assert.equal(adaptNotification({ id: 1, targetUrl: null }).target, null);
});
test('notification targets cannot navigate outside the app or to unsupported routes', () => {
  for (const value of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '/api/Notifications', '/%2f%2fevil.example', '/orders/1\n', '/login', '', null]) assert.equal(notificationTarget(value), null, String(value));
});
test('Axios notification calls use private endpoints, count comes from BE, filter and signal are retained', async () => {
  const adapter = axiosClient.defaults.adapter;
  const calls = [];
  const signal = new AbortController().signal;
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, statusText: 'OK', headers: {}, config, data: { success: true, data: config.url.endsWith('unread-count') ? 62 : [] } }; };
  try {
    assert.equal(await notificationApi.unreadCount(signal), 62);
    await notificationApi.list(true, signal); await notificationApi.read(9); await notificationApi.readAll();
    assert.deepEqual(calls.map(config => [config.method, config.url]), [['get', '/Notifications/unread-count'], ['get', '/Notifications'], ['put', '/Notifications/9/read'], ['put', '/Notifications/read-all']]);
    assert.equal(calls[1].params.unreadOnly, true); assert.equal(calls[1].signal, signal);
    assert.ok(calls.every(config => !config.publicRequest && !config.params?.userId));
  } finally { axiosClient.defaults.adapter = adapter; }
});
test('notification mutation carrying previous session cannot be sent after logout', async () => {
  const adapter = axiosClient.defaults.adapter;
  let sent = false;
  axiosClient.defaults.adapter = async () => { sent = true; throw new Error('Must not run'); };
  const epoch = tokenStorage.epoch(); tokenStorage.clear();
  try { await assert.rejects(notificationApi.read(9, { sessionEpoch: epoch }), /Phiên đăng nhập đã thay đổi/); assert.equal(sent, false); }
  finally { axiosClient.defaults.adapter = adapter; }
});
