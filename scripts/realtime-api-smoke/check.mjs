import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { HubConnectionBuilder, HttpTransportType, LogLevel } from '@microsoft/signalr';
import { createRealtimeSession } from '../../src/lib/realtimeSession.js';
const require = createRequire(import.meta.resolve('@microsoft/signalr'));
const WebSocket = require('ws');
const path = '.codex-tmp/step51';
const fixture = JSON.parse(fs.readFileSync(`${path}/fixture.json`, 'utf8'));
const [buyer, seller, outsider, banned] = fixture.users;
const base = process.env.SIGNALR_SMOKE_ORIGIN || 'http://localhost:5173';
let checks = 0;
const sockets = [];
const pass = label => { checks++; console.log('PASS: ' + label); };
function connection(name, token) {
  const hub = new HubConnectionBuilder().withUrl(`${base}/hubs/${name}`, {
    accessTokenFactory: () => token, transport: HttpTransportType.WebSockets, withCredentials: false,
  }).configureLogging(LogLevel.None).build();
  sockets.push(hub); return hub;
}
function until(hub, event) {
  let handler, timer;
  const promise = new Promise((resolve, reject) => {
    timer = setTimeout(() => { hub.off(event, handler); reject(new Error(`Timed out waiting for ${event}`)); }, 15000);
    handler = payload => { clearTimeout(timer); hub.off(event, handler); resolve(payload); };
    hub.on(event, handler);
  });
  return promise;
}
async function blocked(token) {
  const hub = connection('notifications', token);
  const closed = new Promise(resolve => { hub.onclose(resolve); });
  try { await hub.start(); } catch { return; }
  await Promise.race([closed, new Promise((_, reject) => setTimeout(() => reject(new Error('Forbidden connection remained open')), 8000))]);
}
async function send(content) {
  const response = await fetch(`${base}/api/chat/conversations/${fixture.conversationId}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${seller.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, clientRequestId: crypto.randomUUID() }),
  });
  assert.equal(response.status, 200); return (await response.json()).data;
}
let realtime;
try {
  for (const name of ['chat', 'notifications']) {
    const response = await fetch(`${base}/hubs/${name}/negotiate?negotiateVersion=1`, { method: 'POST' });
    assert.equal(response.status, 401);
  }
  pass('both hub endpoints require JWT through the Vite proxy');
  await blocked(fixture.expiredToken); await blocked(banned.token); await blocked(fixture.missingUserToken);
  pass('expired token, banned user and deleted/nonexistent user cannot retain a hub connection');
  const receiver = connection('chat', buyer.token), stranger = connection('chat', outsider.token);
  const notifications = connection('notifications', buyer.token);
  await Promise.all([receiver.start(), stranger.start(), notifications.start()]);
  pass('both hubs negotiate and upgrade WebSocket through /hubs proxy');
  await receiver.invoke('JoinConversation', fixture.conversationId);
  for (const [method, args] of [
    ['JoinConversation', []], ['LeaveConversation', []], ['SendTyping', [true]],
    ['MarkMessagesAsRead', []], ['SendMessage', ['unauthorized']], ['SendProductCard', [1]],
  ]) await assert.rejects(stranger.invoke(method, fixture.conversationId, ...args), /CHAT_ACCESS_DENIED/);
  pass('outsider cannot join, leave-broadcast, type, read, send text or send a product card');
  await assert.rejects(receiver.invoke('SendTyping', fixture.closedConversationId, true), /CONVERSATION_CLOSED/);
  pass('closed conversation rejects typing');
  const pushed = until(receiver, 'ReceiveMessage'); const committed = await send('SignalR foundation smoke');
  assert.equal((await pushed).id, committed.id);
  pass('committed Axios/REST message reaches its authorized conversation group');

  // Browser-style URL authentication: native WebSocket has no Authorization option.
  const raw = new globalThis.WebSocket(`${base.replace(/^http/, 'ws')}/hubs/chat?access_token=${encodeURIComponent(buyer.token)}`);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Query-token handshake timed out')), 8000);
    raw.onopen = () => raw.send('{"protocol":"json","version":1}\u001e');
    raw.onmessage = event => { clearTimeout(timer); assert.equal(JSON.parse(String(event.data).split('\u001e')[0]).error, undefined); resolve(); };
    raw.onerror = () => { clearTimeout(timer); reject(new Error('Query-token WebSocket failed')); };
  });
  raw.close(); pass('query-string JWT works for browser WebSocket transport');

  const expiry = JSON.parse(atob(fixture.shortToken.split('.')[1])).exp * 1000;
  assert.ok(expiry > Date.now() + 500, 'start the smoke client immediately after fixture creation');
  const short = connection('notifications', fixture.shortToken);
  let expiredResolve;
  const expired = new Promise(resolve => { expiredResolve = resolve; });
  short.onclose(expiredResolve);
  await short.start();
  let expirationTimer;
  try {
    await Promise.race([expired, new Promise((_, reject) => { expirationTimer = setTimeout(() => reject(new Error('Expired JWT kept a live socket')), Math.max(1000, expiry - Date.now() + 5000)); })]);
  } finally { clearTimeout(expirationTimer); }
  assert.ok(Date.now() >= expiry - 1000);
  pass('server closes an established WebSocket when its JWT expires');

  let value = { token: buyer.token, refreshToken: 'fixture-only' }, epoch = 0;
  const listeners = new Set(), wire = {}, hubs = {};
  const session = { get: () => value, epoch: () => epoch, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); } };
  let readyResolve; const ready = () => new Promise(resolve => { readyResolve = resolve; });
  let nextReady = ready();
  realtime = createRealtimeSession({ userId: buyer.id, storage: session, auth: { accessToken: async () => value.token }, environment: null,
    createConnection(name, accessTokenFactory) {
      class Socket extends WebSocket { constructor(...args) { super(...args); wire[name] = this; } }
      const hub = new HubConnectionBuilder().withUrl(`${base}/hubs/${name}`, { accessTokenFactory, transport: HttpTransportType.WebSockets, WebSocket: Socket, withCredentials: false })
        .withAutomaticReconnect([0, 100, 500]).configureLogging(LogLevel.None).build();
      sockets.push(hub); hubs[name] = hub; return hub;
    },
  });
  const unwatch = realtime.watchConversation(fixture.conversationId);
  realtime.onResync('chat', () => readyResolve());
  await Promise.race([nextReady, new Promise((_, reject) => setTimeout(() => reject(new Error('Session connection timeout')), 15000))]);
  nextReady = ready(); wire.chat.terminate();
  await Promise.race([nextReady, new Promise((_, reject) => setTimeout(() => reject(new Error('Rejoin timeout')), 15000))]);
  const afterReconnect = until(hubs.chat, 'ReceiveMessage'); const second = await send('After websocket reconnect');
  assert.equal((await afterReconnect).id, second.id);
  pass('forced WebSocket loss reconnects, rejoins the watched room, and receives subsequent REST writes');
  let deliveries = 0; realtime.on('chat', 'ReceiveMessage', () => deliveries++);
  value = { token: outsider.token, refreshToken: 'other' }; epoch++; listeners.forEach(fn => fn('login'));
  await send('After account switch');
  assert.equal(deliveries, 0); assert.equal(realtime.getSnapshot().chat, 'stopped');
  unwatch(); pass('account switch invalidates the old session and drops its callbacks');
  console.log(`SignalR smoke passed: ${checks} checks.`);
} finally {
  await realtime?.stop();
  await Promise.allSettled(sockets.map(socket => socket.stop()));
  fs.writeFileSync(`${path}/fixture.done`, 'done');
}
