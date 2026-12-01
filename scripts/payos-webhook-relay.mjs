import http from 'node:http';
import https from 'node:https';
import { pathToFileURL } from 'node:url';

export function createWebhookRelay(target = 'https://localhost:7117') {
  const upstream = new URL(target);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(upstream.hostname) || !['http:', 'https:'].includes(upstream.protocol) || upstream.pathname !== '/' || upstream.search || upstream.hash || upstream.username || upstream.password) throw new Error('Target must be a loopback HTTP(S) origin.');
  const path = '/api/Payments/webhook', maxBytes = 256 * 1024;
  let active = 0;
  return http.createServer((request, response) => {
    const reply = (status, message) => { if (!response.headersSent) response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); if (!response.writableEnded) response.end(JSON.stringify({ success: status >= 200 && status < 300, message })); };
    if (request.url !== path) { request.resume(); reply(404, 'Not found'); return; }
    if (request.method !== 'POST') { request.resume(); response.setHeader('Allow', 'POST'); reply(405, 'POST required'); return; }
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) { request.resume(); reply(415, 'JSON required'); return; }
    if (active >= 16) { request.resume(); reply(503, 'Busy; retry later'); return; }
    if (Number(request.headers['content-length']) > maxBytes) { request.resume(); reply(413, 'Payload too large'); return; }
    const chunks = []; let length = 0, rejected = false;
    request.setTimeout(15000, () => { rejected = true; reply(408, 'Request timeout'); request.destroy(); });
    request.on('data', chunk => { length += chunk.length; if (length > maxBytes) { rejected = true; chunks.length = 0; reply(413, 'Payload too large'); } else if (!rejected) chunks.push(chunk); });
    request.on('error', () => reply(400, 'Invalid request'));
    request.on('end', () => {
      if (rejected) return;
      active++;
      const body = Buffer.concat(chunks);
      const transport = upstream.protocol === 'https:' ? https : http;
      const forwarded = transport.request(new URL(path, upstream), {
        method: 'POST', timeout: 15000,
        // Only the fixed loopback origin may use a local development certificate.
        rejectUnauthorized: false,
        headers: { 'content-type': 'application/json', 'content-length': body.length },
      }, result => {
        result.resume();
        result.on('end', () => {
          const status = result.statusCode || 502;
          const code = status >= 300 && status < 400 ? 502 : status;
          reply(code, code >= 200 && code < 300 ? 'Webhook accepted' : 'Webhook not accepted');
        });
        result.on('error', () => reply(502, 'Upstream unavailable'));
      });
      forwarded.once('close', () => { active--; });
      forwarded.on('timeout', () => forwarded.destroy(new Error('timeout')));
      forwarded.on('error', () => reply(502, 'Upstream unavailable'));
      forwarded.end(body);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PAYOS_RELAY_PORT || 5191);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid relay port');
  const server = createWebhookRelay(process.env.PAYOS_RELAY_TARGET || 'https://localhost:7117');
  server.requestTimeout = 20000; server.headersTimeout = 10000;
  server.listen(port, '127.0.0.1', () => console.log(`PayOS webhook-only relay ready on 127.0.0.1:${port}`));
  server.on('error', error => { console.error(`Relay failed: ${error.code || 'unknown'}`); process.exitCode = 1; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
}
