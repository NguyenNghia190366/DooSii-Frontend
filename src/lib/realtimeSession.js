const events = {
  chat: ['ReceiveMessage', 'ReceiveProductCard', 'MessagesRead', 'ConversationChanged', 'ChatError', 'UserTyping'],
  notifications: ['ReceiveNotification', 'ReceiveBroadcast', 'NotificationsChanged'],
};

// No domain data is persisted here. Each handle belongs to one verified user and
// auth epoch; stale socket callbacks are rejected synchronously, before React renders.
export function createRealtimeSession({ userId, storage, auth, createConnection, schedule = setTimeout, cancel = clearTimeout, environment = globalThis.window }) {
  const epoch = storage.epoch();
  let stopped = false;
  let snapshot = { chat: 'connecting', notifications: 'connecting' };
  const listeners = new Map();
  const desired = new Map();
  const joined = new Set();
  const denied = new Set();
  let roomQueue = Promise.resolve();
  const current = () => !stopped && epoch === storage.epoch() && !!storage.get();
  function emit(key, payload) {
    if (!current()) return;
    for (const callback of listeners.get(key) || []) { try { callback(payload); } catch { /* One consumer must not interrupt other subscribers. */ } }
  }
  function on(key, callback) {
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key).add(callback);
    return () => listeners.get(key)?.delete(callback);
  }
  function status(name, value) {
    if (!current()) return;
    snapshot = { ...snapshot, [name]: value };
    emit('status', snapshot);
  }
  const connections = {};
  function rooms() {
    roomQueue = roomQueue.then(async () => {
      const connection = connections.chat.connection;
      if (!current() || connection.state !== 'Connected') return;
      const revision = connections.chat.revision;
      const valid = () => current() && connection.state === 'Connected' && revision === connections.chat.revision;
      for (const id of [...joined]) {
        if (!valid()) return;
        if (!desired.has(id)) { await connection.invoke('LeaveConversation', id); if (valid()) joined.delete(id); }
      }
      for (const id of desired.keys()) {
        if (!valid()) return;
        if (joined.has(id) || denied.has(id)) continue;
        try { await connection.invoke('JoinConversation', id); if (valid()) joined.add(id); }
        catch { if (valid()) { denied.add(id); emit('chat:RoomError', { conversationId: id, code: 'CHAT_JOIN_FAILED' }); } }
      }
    }).catch(() => { /* A disconnected transport is recovered by reconnect + REST resync. */ });
    return roomQueue;
  }
  async function ready(name, reason) {
    if (!current()) return;
    const record = connections[name];
    record.attempts = 0;
    const revision = ++record.revision;
    if (name === 'chat') { joined.clear(); denied.clear(); await rooms(); }
    if (!current() || record.connection.state !== 'Connected' || revision !== record.revision) return;
    status(name, 'connected');
    emit(`${name}:resync`, { reason, userId, epoch });
  }
  function retry(name) {
    const record = connections[name];
    if (!current() || record.timer != null) return;
    const delay = [1000, 2000, 5000, 10000, 30000][Math.min(record.attempts++, 4)];
    record.timer = schedule(() => { record.timer = null; void start(name); }, delay);
  }
  async function start(name) {
    const record = connections[name];
    if (!current() || record.starting || record.connection.state !== 'Disconnected') return;
    if (record.timer != null) { cancel(record.timer); record.timer = null; }
    record.starting = true;
    status(name, 'connecting');
    try {
      await record.connection.start();
      if (!current()) { await record.connection.stop(); return; }
      await ready(name, record.started ? 'reconnected' : 'connected');
      record.started = true;
    } catch (error) {
      if (current() && error?.statusCode === 401) {
        try { await auth.refresh(epoch, record.sentToken); } catch { /* Shared refresh handles rejected credentials and transient outages. */ }
      }
      if (current()) { status(name, 'disconnected'); retry(name); }
    } finally { record.starting = false; }
  }
  for (const name of Object.keys(events)) {
    const connection = createConnection(name, async () => {
      if (!current()) throw new Error('Phiên đăng nhập đã thay đổi.');
      const token = await auth.accessToken(epoch);
      if (!current()) throw new Error('Phiên đăng nhập đã thay đổi.');
      connections[name].sentToken = token;
      return token;
    });
    connections[name] = { connection, attempts: 0, timer: null, starting: false, started: false, revision: 0 };
    for (const event of events[name]) connection.on(event, payload => emit(`${name}:${event}`, payload));
    connection.onreconnecting(() => {
      connections[name].revision++;
      if (name === 'chat') joined.clear();
      status(name, 'reconnecting');
    });
    connection.onreconnected(() => { void ready(name, 'reconnected'); });
    connection.onclose(() => {
      connections[name].revision++;
      if (name === 'chat') joined.clear();
      status(name, 'disconnected'); retry(name);
    });
  }
  const wake = () => { for (const name of Object.keys(connections)) void start(name); };
  const unsubscribe = storage.subscribe(() => { if (epoch !== storage.epoch()) void stop(); });
  environment?.addEventListener('online', wake);
  environment?.addEventListener('focus', wake);
  function stop() {
    if (stopped) return Promise.resolve();
    stopped = true;
    unsubscribe(); listeners.clear(); desired.clear(); joined.clear();
    environment?.removeEventListener('online', wake);
    environment?.removeEventListener('focus', wake);
    snapshot = { chat: 'stopped', notifications: 'stopped' };
    return Promise.allSettled(Object.values(connections).map(record => {
      if (record.timer != null) cancel(record.timer);
      return record.connection.stop();
    }));
  }
  wake();
  return {
    userId, epoch, stop,
    getSnapshot: () => snapshot,
    subscribe: callback => on('status', callback),
    on: (hub, event, callback) => on(`${hub}:${event}`, callback),
    onResync: (hub, callback) => on(`${hub}:resync`, callback),
    watchConversation(id) {
      if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new Error('Hội thoại không hợp lệ.');
      if (!current()) return () => {};
      desired.set(id, (desired.get(id) || 0) + 1); void rooms();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const count = (desired.get(id) || 1) - 1;
        if (count) desired.set(id, count); else { desired.delete(id); denied.delete(id); }
        void rooms();
      };
    },
  };
}
