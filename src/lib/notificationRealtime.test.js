import test from 'node:test';
import assert from 'node:assert/strict';
import { connectNotificationRefresh } from './notificationRealtime.js';

function setup(connected = true) {
  let now = 0, sequence = 0, visible = true, calls = 0;
  const tasks = new Map(), handlers = new Map();
  const listen = (key, fn) => { handlers.set(key, fn); return () => handlers.delete(key); };
  const realtime = {
    on: (_, event, fn) => listen(event, fn),
    onResync: (_, fn) => listen('resync', fn),
    getSnapshot: () => ({ notifications: connected ? 'connected' : 'disconnected' }),
  };
  const binding = connectNotificationRefresh({ realtime, refresh: () => calls++, visible: () => visible,
    schedule(fn, delay) { const id = ++sequence; tasks.set(id, { fn, at: now + delay }); return id; },
    cancel: id => tasks.delete(id),
  });
  function tick(duration) {
    const end = now + duration;
    for (;;) {
      const next = [...tasks].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      now = next[1].at; tasks.delete(next[0]); next[1].fn();
    }
    now = end;
  }
  return { binding, tasks, tick, calls: () => calls, emit: event => handlers.get(event)?.(),
    hide: () => { visible = false; }, show: () => { visible = true; },
    disconnect: () => { connected = false; }, handlers };
}

test('notification bursts and duplicate deliveries cause one REST refresh, including broadcasts without IDs', () => {
  const s = setup(); s.binding.update(false);
  for (let i = 0; i < 100; i++) for (const event of ['ReceiveNotification', 'ReceiveBroadcast', 'NotificationsChanged']) s.emit(event);
  s.tick(249); assert.equal(s.calls(), 0);
  s.tick(1); assert.equal(s.calls(), 1);
  s.binding.update(false); s.tick(30000); assert.equal(s.calls(), 1);
  s.binding.dispose();
});

test('events during slow Axios requests are retained and cannot continually abort them', () => {
  const s = setup(); s.emit('ReceiveNotification'); s.tick(2000); assert.equal(s.calls(), 0);
  s.binding.update(false); s.tick(250); assert.equal(s.calls(), 1);
  s.emit('NotificationsChanged'); s.tick(2000); assert.equal(s.calls(), 1);
  s.binding.update(false); s.tick(250); assert.equal(s.calls(), 2);
  s.binding.dispose();
});

test('hidden tab defers refresh; focus and reconnect coalesce a catch-up refresh', () => {
  const s = setup(); s.binding.update(false); s.hide();
  s.emit('ReceiveBroadcast'); s.tick(1000); assert.equal(s.calls(), 0);
  s.show(); s.binding.invalidate(); s.emit('resync'); s.tick(250); assert.equal(s.calls(), 1);
  s.binding.dispose();
});

test('disconnected hubs and HTTP failures poll as fallback, healthy connection does not', () => {
  const s = setup(); s.binding.update(false); s.tick(30250); assert.equal(s.calls(), 0);
  s.disconnect(); s.tick(30000); assert.equal(s.calls(), 1);
  s.binding.dispose();
  const failed = setup(); failed.binding.update(false, true); failed.tick(30250); assert.equal(failed.calls(), 1);
  failed.binding.dispose();
});

test('unmount/account switch cancels pending refresh and unsubscribes every old socket handler', () => {
  const s = setup(); s.binding.update(false); s.emit('ReceiveNotification'); s.binding.dispose();
  s.tick(60000); s.binding.invalidate(); assert.equal(s.calls(), 0);
  assert.equal(s.tasks.size, 0); assert.equal(s.handlers.size, 0);
});
