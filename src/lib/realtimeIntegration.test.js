import test from 'node:test';
import assert from 'node:assert/strict';
import { AxiosError } from 'axios';
import { createApiClient } from '../api/axiosClient.js';
import { createSessionRefresh, tokenExpiresAt } from '../api/sessionRefresh.js';
import { createRealtimeSession } from './realtimeSession.js';
import { createAuthUserActions } from '../store/authUserActions.js';

const jwt = exp => `header.${btoa(JSON.stringify({ exp }))}.signature`;
const flush = async () => { for (let i = 0; i < 4; i++) await new Promise(resolve => setImmediate(resolve)); };
function storage(initial = { token: 'old', refreshToken: 'refresh' }) {
  let value = initial, epoch = 0;
  const listeners = new Set();
  return {
    get: () => value, epoch: () => epoch,
    replace(next, expected) { assert.equal(expected, epoch); value = next; },
    set(next) { value = next; epoch++; listeners.forEach(fn => fn('login')); },
    clear() { value = null; epoch++; listeners.forEach(fn => fn('logout')); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
function fakeTransport({ failures = 0, failureStatus, startGate, joinGate } = {}) {
  const sockets = {}, timers = new Map(); let timerId = 0;
  return {
    sockets, timers,
    schedule(fn) { const id = ++timerId; timers.set(id, fn); return id; },
    cancel(id) { timers.delete(id); },
    createConnection(name, getToken) {
      const handlers = new Map();
      const socket = { state: 'Disconnected', starts: 0, stops: 0, calls: [],
        on(event, callback) { handlers.set(event, callback); },
        onclose(callback) { socket.closed = callback; },
        onreconnecting(callback) { socket.reconnecting = callback; },
        onreconnected(callback) { socket.reconnected = callback; },
        emit(event, data) { handlers.get(event)?.(data); },
        async start() {
          socket.starts++; socket.state = 'Connecting'; await getToken();
          if (startGate) await startGate;
          if (name === 'chat' && failures-- > 0) { socket.state = 'Disconnected'; throw Object.assign(new Error('offline'), { statusCode: failureStatus }); }
          socket.state = 'Connected';
        },
        async stop() { socket.stops++; socket.state = 'Disconnected'; socket.closed?.(); },
        async invoke(method, id) {
          socket.calls.push([method, id]);
          if (method === 'JoinConversation' && id === 99) throw new Error('CHAT_ACCESS_DENIED');
          if (method === 'JoinConversation' && joinGate) await joinGate;
        },
      };
      sockets[name] = socket; return socket;
    },
  };
}
const start = (transport, session = storage()) => createRealtimeSession({ userId: 7, storage: session,
  auth: { accessToken: async () => session.get()?.token }, environment: null, ...transport });

test('SignalR token acquisition and concurrent Axios 401s share exactly one refresh', async () => {
  const session = storage({ token: jwt(1), refreshToken: 'refresh' });
  const old = session.get().token; let count = 0, finish;
  const client = createApiClient(session, { adapter: async config => {
    if (config.url === '/Auth/refresh') { count++; await new Promise(resolve => { finish = resolve; }); return { status: 200, config, data: { success: true, data: { token: jwt(9999999999), refreshToken: 'rotated' } } }; }
    if (config.headers.get('Authorization') === `Bearer ${old}`) throw new AxiosError('expired', 'ERR_BAD_REQUEST', config, null, { status: 401 });
    return { status: 200, config, data: { success: true } };
  } });
  const pending = [client.sessionRefresh.accessToken(0), client.sessionRefresh.accessToken(0), client.get('/Auth/me')];
  await flush(); assert.equal(count, 1); finish(); await Promise.all(pending);
  assert.equal(session.get().refreshToken, 'rotated'); assert.equal(session.epoch(), 0);
  await client.sessionRefresh.refresh(0, old); assert.equal(count, 1, 'late 401 reuses rotated token');
  assert.equal(tokenExpiresAt('malformed'), null);
});

test('failed refresh preserves tokens on outage but revokes rejected credentials; late refresh cannot revive logout', async () => {
  for (const status of [503, 401]) {
    const session = storage({ token: jwt(1), refreshToken: 'refresh' });
    const auth = createSessionRefresh(session, async () => { throw { response: { status } }; });
    await assert.rejects(auth.accessToken(0)); assert.equal(!!session.get(), status === 503);
  }
  const session = storage({ token: jwt(1), refreshToken: 'refresh' }); let finish;
  const auth = createSessionRefresh(session, () => new Promise(resolve => { finish = resolve; }));
  const request = auth.accessToken(0); const rejected = assert.rejects(request, /Phiên đăng nhập/);
  await flush(); session.clear(); finish({ token: 'new', refreshToken: 'new' }); await rejected;
  assert.equal(session.get(), null);
});

test('both hubs start once and synchronously discard late events after account switch', async () => {
  const transport = fakeTransport(), session = storage();
  const realtime = start(transport, session); let delivered = 0;
  realtime.on('notifications', 'ReceiveNotification', () => delivered++);
  await flush(); assert.deepEqual(realtime.getSnapshot(), { chat: 'connected', notifications: 'connected' });
  transport.sockets.notifications.emit('ReceiveNotification', { id: 1 }); assert.equal(delivered, 1);
  session.set({ token: 'other-account', refreshToken: 'other' });
  transport.sockets.notifications.emit('ReceiveNotification', { id: 2 });
  await flush(); assert.equal(delivered, 1); assert.equal(transport.sockets.chat.stops, 1);
  assert.equal(transport.timers.size, 0); assert.equal(realtime.getSnapshot().chat, 'stopped');
});

test('failed initial start and exhausted reconnect retry; cleanup cancels all pending retries', async () => {
  const transport = fakeTransport({ failures: 1 }); const realtime = start(transport);
  await flush(); assert.equal(realtime.getSnapshot().chat, 'disconnected'); assert.equal(transport.timers.size, 1);
  const retry = [...transport.timers.values()][0]; transport.timers.clear(); retry(); await flush();
  assert.equal(transport.sockets.chat.starts, 2); assert.equal(realtime.getSnapshot().chat, 'connected');
  transport.sockets.chat.state = 'Disconnected'; transport.sockets.chat.closed();
  assert.equal(transport.timers.size, 1); await realtime.stop(); assert.equal(transport.timers.size, 0);
});

test('401 during hub negotiation refreshes through the same coordinator before retry', async () => {
  const session = storage(); let rotations = 0;
  const auth = createSessionRefresh(session, async () => { rotations++; return { token: 'fresh', refreshToken: 'rotated' }; });
  const transport = fakeTransport({ failures: 1, failureStatus: 401 });
  const realtime = createRealtimeSession({ userId: 7, storage: session, auth, environment: null, ...transport });
  await flush(); assert.equal(rotations, 1); assert.equal(session.get().token, 'fresh');
  const retry = [...transport.timers.values()][0]; transport.timers.clear(); retry(); await flush();
  assert.equal(realtime.getSnapshot().chat, 'connected'); assert.equal(rotations, 1);
  await realtime.stop();
});

test('rooms are reference counted, rejoined before REST resync, and denied joins do not look successful', async () => {
  const transport = fakeTransport(), realtime = start(transport); const order = [];
  const release = realtime.watchConversation(12); const release2 = realtime.watchConversation(12);
  realtime.onResync('chat', () => order.push(transport.sockets.chat.calls.at(-1)));
  await flush(); assert.deepEqual(order[0], ['JoinConversation', 12]);
  release(); await flush(); assert.equal(transport.sockets.chat.calls.length, 1);
  transport.sockets.chat.state = 'Reconnecting'; transport.sockets.chat.reconnecting();
  transport.sockets.chat.state = 'Connected'; transport.sockets.chat.reconnected(); await flush();
  assert.deepEqual(transport.sockets.chat.calls, [['JoinConversation', 12], ['JoinConversation', 12]]);
  assert.equal(order.length, 2);
  let denial; realtime.on('chat', 'RoomError', event => { denial = event; });
  const unwatch = realtime.watchConversation(99); await flush(); assert.equal(denial.conversationId, 99);
  unwatch(); release2(); await flush(); assert.deepEqual(transport.sockets.chat.calls.at(-1), ['LeaveConversation', 12]);
  await realtime.stop();
});

test('logout during a slow start cannot leave a late socket running', async () => {
  let finish; const gate = new Promise(resolve => { finish = resolve; });
  const transport = fakeTransport({ startGate: gate }), session = storage(); const realtime = start(transport, session);
  await flush(); session.clear(); finish(); await flush();
  assert.equal(transport.sockets.chat.state, 'Disconnected'); assert.equal(transport.sockets.notifications.state, 'Disconnected');
  assert.equal(realtime.getSnapshot().chat, 'stopped'); assert.equal(transport.timers.size, 0);
});

test('release while join is pending leaves the room once the join finishes', async () => {
  let finish; const gate = new Promise(resolve => { finish = resolve; });
  const transport = fakeTransport({ joinGate: gate }), realtime = start(transport);
  await flush(); const release = realtime.watchConversation(5); await flush(); release(); finish(); await flush();
  assert.deepEqual(transport.sockets.chat.calls, [['JoinConversation', 5], ['LeaveConversation', 5]]);
  await realtime.stop();
});

test('restoring a new tab session does not wait for an obsolete account request', async () => {
  const session = storage(); let state = { users: [], currentUser: null }; const finishes = [];
  const actions = createAuthUserActions(update => { state = { ...state, ...(typeof update === 'function' ? update(state) : update) }; }, () => state, {
    session, auth: { me: () => new Promise(resolve => finishes.push(resolve)) },
  });
  const old = actions.restoreSession();
  session.set({ token: 'other', refreshToken: 'other' }); const next = actions.restoreSession();
  assert.equal(finishes.length, 2);
  finishes[1]({ id: 8, fullName: 'New', role: 'CasualUser' }); await next;
  finishes[0]({ id: 7, fullName: 'Old', role: 'CasualUser' }); await old;
  assert.equal(state.currentUser.id, 8); assert.equal(state.authReady, true);
});
