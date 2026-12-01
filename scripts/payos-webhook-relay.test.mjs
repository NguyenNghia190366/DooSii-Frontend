import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createWebhookRelay } from './payos-webhook-relay.mjs';

test('relay exposes only JSON webhook and preserves signed bytes without forwarding cookies or authorization', async () => {
  const calls = [];
  const upstream = http.createServer((req, res) => {
    const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => {
      calls.push({ url: req.url, body: Buffer.concat(chunks).toString(), headers: req.headers });
      res.writeHead(200); res.end('secret-upstream-body');
    });
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  const relay = createWebhookRelay(`http://127.0.0.1:${upstream.address().port}`);
  await new Promise(resolve => relay.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${relay.address().port}`;
  try {
    for (const path of ['/', '/swagger', '/api/Orders', '/api/Payments/webhook?target=other', '/api/Payments/webhook/']) assert.equal((await fetch(base + path)).status, 404);
    assert.equal((await fetch(base + '/api/Payments/webhook')).status, 405);
    assert.equal((await fetch(base + '/api/Payments/webhook', { method: 'POST', body: '{}' })).status, 415);
    assert.equal((await fetch(base + '/api/Payments/webhook', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'x'.repeat(262145) })).status, 413);
    const body = '{ "data": {"amount": 1000}, "signature": "fixture" }';
    const response = await fetch(base + '/api/Payments/webhook', { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'private', authorization: 'Bearer private' }, body });
    assert.equal(response.status, 200); assert.doesNotMatch(await response.text(), /secret-upstream/);
    assert.equal(calls.length, 1); assert.equal(calls[0].body, body); assert.equal(calls[0].url, '/api/Payments/webhook');
    assert.equal(calls[0].headers.cookie, undefined); assert.equal(calls[0].headers.authorization, undefined);
    assert.throws(() => createWebhookRelay('https://example.com'), /loopback/);
  } finally { relay.closeAllConnections(); upstream.closeAllConnections(); await Promise.all([new Promise(r => relay.close(r)), new Promise(r => upstream.close(r))]); }
});
