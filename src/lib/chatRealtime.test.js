import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChatRead, mergeChatMessages, catchUpChat } from './chatIntegration.js';
import { connectResourceRefresh } from './notificationRealtime.js';

test('read receipt updates only outgoing messages of the matching conversation up to the reader boundary', () => {
  const rows = [
    { id: 1, conversationId: 7, senderId: 10 }, { id: 2, conversationId: 7, senderId: 20 },
    { id: 3, conversationId: 7, senderId: 10 }, { id: 4, conversationId: 8, senderId: 10 },
  ];
  const read = applyChatRead(rows, { conversationId: 7, readerId: 20, upToId: 2 }, 7, 10);
  assert.equal(read[0].isRead, true); assert.equal(read[1].isRead, undefined);
  assert.equal(read[2].isRead, undefined); assert.equal(read[3].isRead, undefined);
  for (const invalid of [{ conversationId: 8, readerId: 20, upToId: 99 }, { conversationId: 7, readerId: 10, upToId: 99 }, { conversationId: 7, readerId: 20 }]) assert.equal(applyChatRead(rows, invalid, 7, 10), rows);
  assert.equal(mergeChatMessages(read, [{ ...rows[0], isRead: false }])[0].isRead, true);
});

test('REST catch-up fetches every missing page even if the send response already appended a higher ID', async () => {
  let cursor = 1;
  let rows = [{ id: 1 }, { id: 250 }];
  const server = Array.from({ length: 249 }, (_, i) => ({ id: i + 2 }));
  const requests = [];
  await catchUpChat({ cursor, valid: () => true,
    load: async query => { requests.push(query.afterId); const available = server.filter(row => row.id > query.afterId); return { items: available.slice(0, 100), hasMore: available.length > 100 }; },
    accept: batch => { rows = mergeChatMessages(rows, batch); }, advance: value => { cursor = value; },
  });
  assert.deepEqual(requests, [1, 101, 201]); assert.equal(cursor, 250); assert.equal(rows.length, 250);
});

test('empty initial history catches up from the first page; obsolete fetch result cannot mutate another room', async () => {
  let active = true, cursor = 0, accepted = 0;
  await catchUpChat({ cursor, valid: () => active, load: async query => { assert.equal(query.afterId, undefined); return { items: [{ id: 12 }], hasMore: false }; }, accept: () => accepted++, advance: value => { cursor = value; } });
  assert.equal(cursor, 12); assert.equal(accepted, 1);
  await catchUpChat({ cursor, valid: () => active, load: async () => { active = false; return { items: [{ id: 13 }], hasMore: false }; }, accept: () => accepted++, advance: value => { cursor = value; } });
  assert.equal(cursor, 12); assert.equal(accepted, 1);
});

test('failed catch-up resumes at last confirmed page and invalid cursors fail without spinning', async () => {
  let cursor = 2, calls = 0;
  const options = { cursor, valid: () => true, accept: () => {}, advance: value => { cursor = value; }, load: async () => { if (++calls === 2) throw new Error('offline'); return { items: [{ id: 102 }], hasMore: true }; } };
  await assert.rejects(catchUpChat(options), /offline/); assert.equal(cursor, 102);
  await assert.rejects(catchUpChat({ ...options, cursor, load: async () => ({ items: [], hasMore: true }) }), /Không thể tải tiếp/);
});

test('chat inbox listens outside any room, coalesces account events and disposes callbacks', () => {
  const handlers = new Map(), tasks = new Map(); let count = 0, sequence = 0;
  const listen = (key, fn) => { handlers.set(key, fn); return () => handlers.delete(key); };
  const binding = connectResourceRefresh({ hub: 'chat', events: ['ConversationChanged'],
    realtime: { on: (hub, event, fn) => { assert.equal(hub, 'chat'); return listen(event, fn); }, onResync: (_, fn) => listen('resync', fn), getSnapshot: () => ({ chat: 'connected' }) },
    refresh: () => count++, schedule(fn, ms) { const id = ++sequence; tasks.set(id, { fn, ms }); return id; }, cancel: id => tasks.delete(id),
  });
  binding.update(false); handlers.get('ConversationChanged')(); handlers.get('resync')();
  const debounce = [...tasks.values()].filter(task => task.ms === 250); assert.equal(debounce.length, 1);
  debounce[0].fn(); assert.equal(count, 1); binding.dispose(); assert.equal(handlers.size, 0);
});
