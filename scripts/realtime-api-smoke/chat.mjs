import fs from 'node:fs';
import assert from 'node:assert/strict';
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { catchUpChat, mergeChatMessages, applyChatRead } from '../../src/lib/chatIntegration.js';
const path = '.codex-tmp/step51';
const fixture = JSON.parse(fs.readFileSync(`${path}/fixture.json`, 'utf8'));
const [buyer, seller, outsider] = fixture.users;
const base = process.env.SIGNALR_SMOKE_ORIGIN || 'http://localhost:5173';
const sockets = [];
const cid = fixture.conversationId;
let checks = 0;
const pass = text => { checks++; console.log('PASS: ' + text); };
function hub(user) {
  const connection = new HubConnectionBuilder().withUrl(`${base}/hubs/chat`, { accessTokenFactory: () => user.token, withCredentials: false })
    .configureLogging(LogLevel.None).build(); sockets.push(connection); return connection;
}
async function request(user, suffix = '', method = 'GET', body) {
  return fetch(`${base}/api/chat/conversations${suffix}`, { method,
    headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
}
async function api(user, suffix, method = 'GET', body) {
  const response = await request(user, suffix, method, body); assert.equal(response.status, 200); return (await response.json()).data;
}
function next(connection, event) {
  let timer, handler;
  return new Promise((resolve, reject) => {
    handler = value => { clearTimeout(timer); connection.off(event, handler); resolve(value); };
    timer = setTimeout(() => { connection.off(event, handler); reject(new Error('Missing event: ' + event)); }, 10000);
    connection.on(event, handler);
  });
}
const send = (user, text, clientRequestId = crypto.randomUUID()) => api(user, `/${cid}/messages`, 'POST', { content: text, clientRequestId });
try {
  const buyerRoom = hub(buyer), sellerInbox = hub(seller), otherBuyerTab = hub(buyer), stranger = hub(outsider);
  let strangerEvents = 0; stranger.on('ConversationChanged', () => strangerEvents++);
  await Promise.all(sockets.map(connection => connection.start()));
  await buyerRoom.invoke('JoinConversation', cid);
  const inboxEvents = Promise.all([next(sellerInbox, 'ConversationChanged'), next(otherBuyerTab, 'ConversationChanged')]);
  const roomEvent = next(buyerRoom, 'ReceiveMessage');
  const sent = await send(buyer, 'Chat realtime 5.3');
  assert.equal((await roomEvent).id, sent.id);
  for (const event of await inboxEvents) assert.equal(event.conversationId, cid);
  pass('committed REST send reaches room and both user inbox groups without joining those inbox tabs to a room');

  const readerEvent = next(buyerRoom, 'MessagesRead');
  const status = await api(seller, `/${cid}/read?upToId=${sent.id}`, 'PUT');
  assert.equal((await readerEvent).readerId, seller.id);
  assert.equal(status.upToId, sent.id);
  assert.equal(applyChatRead([sent], status, cid, buyer.id)[0].isRead, true);
  const meta = await api(buyer, `/${cid}`);
  assert.equal(meta.readStatuses.find(item => item.readerId === seller.id).upToId, sent.id);
  pass('read receipt identifies reader/boundary and REST detail restores it after a missed socket event');

  const retryId = crypto.randomUUID();
  const once = await send(buyer, 'Retry unchanged', retryId), twice = await send(buyer, 'Retry unchanged', retryId);
  assert.equal(once.id, twice.id); assert.equal(mergeChatMessages([once], [twice]).length, 1);
  pass('REST retry keeps one database message and merged UI row');

  for (const suffix of [`/${cid}`, `/${cid}/messages`]) assert.equal((await request(outsider, suffix)).status, 403);
  await assert.rejects(stranger.invoke('JoinConversation', cid), /CHAT_ACCESS_DENIED/);
  assert.equal((await request(buyer, `/${fixture.closedConversationId}/messages`, 'POST', { content: 'closed', clientRequestId: crypto.randomUUID() })).status, 409);
  pass('outsider cannot fetch or join the room; closed conversation rejects sending');

  // No room subscription while >100 messages arrive. The last local send
  // response is deliberately merged before REST catches up the missing gap.
  await buyerRoom.stop();
  for (let i = 0; i < 103; i++) await send(seller, 'Offline gap ' + i);
  const ahead = await send(buyer, 'Own response ahead of catch-up');
  let rows = [sent, ahead], cursor = sent.id, pages = 0;
  await buyerRoom.start(); await buyerRoom.invoke('JoinConversation', cid);
  const restored = await api(buyer, `/${cid}`);
  await catchUpChat({ cursor, valid: () => true,
    load: query => { pages++; return api(buyer, `/${cid}/messages?afterId=${query.afterId}&pageSize=100`); },
    accept: batch => { rows = mergeChatMessages(rows, batch); }, advance: value => { cursor = value; },
  });
  for (const receipt of restored.readStatuses) rows = applyChatRead(rows, receipt, cid, buyer.id);
  assert.equal(pages, 2); assert.equal(rows.length, 106); assert.equal(cursor, ahead.id);
  assert.ok(rows.find(item => item.id === sent.id).isRead); pass('reconnect catches up >100 messages without skipping the gap behind a newer send response');

  const nextMessage = await send(seller, 'Unread newer message');
  const partial = await api(buyer, `/${cid}/read?upToId=${ahead.id}`, 'PUT');
  assert.equal(partial.unreadCount, 1);
  const remaining = await api(buyer, `/${cid}/messages?afterId=${ahead.id}`);
  assert.equal(remaining.items.find(item => item.id === nextMessage.id).isRead, false);
  assert.equal(strangerEvents, 0);
  pass('partial read preserves later unread messages and user events stay private');
  console.log(`Chat realtime smoke passed: ${checks} checks.`);
} finally {
  await Promise.allSettled(sockets.map(connection => connection.stop()));
  fs.writeFileSync(`${path}/fixture.done`, 'done');
}
