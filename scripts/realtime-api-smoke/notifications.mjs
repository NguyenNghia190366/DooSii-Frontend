import fs from 'node:fs';
import assert from 'node:assert/strict';
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';

const path = '.codex-tmp/step51';
const fixture = JSON.parse(fs.readFileSync(`${path}/fixture.json`, 'utf8'));
const [buyer, , outsider] = fixture.users;
const base = process.env.SIGNALR_SMOKE_ORIGIN || 'http://localhost:5173';
const hubs = [];
let checks = 0;
const pass = label => { checks++; console.log('PASS: ' + label); };
function hub(user) {
  const connection = new HubConnectionBuilder().withUrl(`${base}/hubs/notifications`, {
    accessTokenFactory: () => user.token, withCredentials: false,
  }).configureLogging(LogLevel.None).build();
  hubs.push(connection); return connection;
}
async function api(user, suffix = '', method = 'GET') {
  return fetch(`${base}/api/Notifications${suffix}`, { method, headers: { Authorization: `Bearer ${user.token}` } });
}
async function data(user, suffix = '') {
  const response = await api(user, suffix); assert.equal(response.status, 200); return (await response.json()).data;
}
function next(connection) {
  let handler, timer;
  return new Promise((resolve, reject) => {
    handler = value => { clearTimeout(timer); connection.off('NotificationsChanged', handler); resolve(value); };
    timer = setTimeout(() => { connection.off('NotificationsChanged', handler); reject(new Error('Missing NotificationsChanged')); }, 8000);
    connection.on('NotificationsChanged', handler);
  });
}
try {
  const first = hub(buyer), second = hub(buyer), stranger = hub(outsider);
  let strangerEvents = 0; stranger.on('NotificationsChanged', () => strangerEvents++);
  await Promise.all(hubs.map(connection => connection.start()));
  assert.equal(await data(buyer, '/unread-count'), 3);
  assert.equal((await data(buyer)).length, 3); pass('REST loads persisted notifications and exact unread count');

  const both = Promise.all([next(first), next(second)]);
  assert.equal((await api(buyer, `/${fixture.notificationIds[0]}/read`, 'PUT')).status, 200);
  await both;
  assert.equal(await data(buyer, '/unread-count'), 2);
  assert.equal((await data(buyer, '?unreadOnly=true')).length, 2);
  pass('single read commits and notifies both sessions; REST unread filter excludes the read row');

  assert.equal((await api(outsider, `/${fixture.notificationIds[1]}/read`, 'PUT')).status, 404);
  assert.equal(await data(buyer, '/unread-count'), 2);
  assert.equal((await data(outsider)).length, 0); pass('another user cannot read or enumerate private notifications');

  const all = Promise.all([next(first), next(second)]);
  assert.equal((await api(buyer, '/read-all', 'PUT')).status, 200); await all;
  assert.equal(await data(buyer, '/unread-count'), 0);
  assert.equal((await data(buyer, '?unreadOnly=true')).length, 0);
  assert.equal(strangerEvents, 0); pass('read-all synchronizes both sessions and does not notify another account');

  // Simulate the missed-event case: one tab disconnects while another writes.
  await second.stop();
  const repeated = next(first);
  assert.equal((await api(buyer, `/${fixture.notificationIds[0]}/read`, 'PUT')).status, 200); await repeated;
  await second.start();
  assert.equal(await data(buyer, '/unread-count'), 0);
  assert.ok((await data(buyer)).every(notification => notification.isRead));
  pass('repeated reads are idempotent and reconnect REST restores persisted state');
  console.log(`Notification realtime smoke passed: ${checks} checks.`);
} finally {
  await Promise.allSettled(hubs.map(connection => connection.stop()));
  fs.writeFileSync(`${path}/fixture.done`, 'done');
}
