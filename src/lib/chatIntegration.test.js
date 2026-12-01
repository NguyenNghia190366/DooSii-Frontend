import test from 'node:test';
import assert from 'node:assert/strict';
import { chatId, chatPartner, chatReturnPath, mergeChatMessages, textMessageRequest } from './chatIntegration.js';
import { chatApi } from '../api/chatApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';
test('chat merge deduplicates overlapping latest/older/catchup pages and refreshes card/read data', () => {
  assert.deepEqual(mergeChatMessages([{ id: 5, isRead: false }, { id: 8 }], [{ id: 2 }, { id: 5, isRead: true }, { id: 9 }]), [{ id: 2 }, { id: 5, isRead: true }, { id: 8 }, { id: 9 }]);
  assert.equal(chatId('2147483648'), null); assert.equal(chatId('-1'), null); assert.equal(chatId('12'), 12);
});
test('chat payload retains retry ID and sends no client sender/price; return path stays inside chat', () => {
  assert.deepEqual(textMessageRequest('  Hello\nshop  ', 'request-1'), { content: 'Hello\nshop', clientRequestId: 'request-1' });
  assert.throws(() => textMessageRequest('  ', 'x')); assert.throws(() => textMessageRequest('a'.repeat(2001), 'x'));
  assert.equal(chatReturnPath('/chat?shopId=4&productId=8'), '/chat?shopId=4&productId=8');
  for (const path of ['https://evil.example', '//evil.example', '/chat/../admin', '/dashboard', '/chat?x=\n']) assert.equal(chatReturnPath(path), '/dashboard');
  const c = { buyerId: 1, buyer: { id: 1 }, seller: { id: 2 } }; assert.equal(chatPartner(c, '1').id, 2); assert.equal(chatPartner(c, 2).id, 1);
});
test('Axios chat cursor/read/message endpoints use auth and cancellation with retry IDs', async () => {
  const adapter = axiosClient.defaults.adapter; const calls = []; const signal = new AbortController().signal;
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, statusText: 'OK', headers: {}, config, data: { success: true, data: {} } }; };
  try {
    await chatApi.messages(3, { latestFirst: true, beforeId: 44, pageSize: 30 }, signal);
    await chatApi.send(3, { content: 'Hi', clientRequestId: 'retry-key' });
    await chatApi.card(3, { productId: 8, clientRequestId: 'card-key' }); await chatApi.read(3, 45, { signal });
    assert.equal(calls[0].params.beforeId, 44); assert.equal(calls[0].signal, signal);
    assert.equal(JSON.parse(calls[1].data).clientRequestId, 'retry-key'); assert.equal(JSON.parse(calls[2].data).productId, 8);
    assert.equal(calls[3].params.upToId, 45); assert.ok(calls.every(c => !c.publicRequest));
  } finally { axiosClient.defaults.adapter = adapter; }
});
test('old auth epoch cannot create or send in a chat after logout', async () => {
  const adapter = axiosClient.defaults.adapter; let sent = false;
  axiosClient.defaults.adapter = async () => { sent = true; throw new Error('Should not run'); };
  const epoch = tokenStorage.epoch(); tokenStorage.clear();
  try { await assert.rejects(chatApi.send(1, { content: 'test' }, { sessionEpoch: epoch }), /Phiên đăng nhập đã thay đổi/); assert.equal(sent, false); }
  finally { axiosClient.defaults.adapter = adapter; }
});
