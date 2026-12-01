import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareImageCleanup, queueImageCleanup, cleanupJobs, drainImageCleanup, retryImageCleanup } from './imageCleanup.js';
import { deleteImage, resolveImages } from '../api/uploadApi.js';
import { axiosClient } from '../api/axiosClient.js';

const image = id => ({ publicId: `doosii/products/${id}`, url: `https://example.com/${id}.png` });
const storage = () => { const data = new Map(); return { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) }; };
test('prepare resolves removed saved images, retains shared guide/defect URLs, and includes unused cached uploads without deleting', async () => {
  const kept = image(1), removed = image(2), orphan = image(3); const calls = [];
  const result = await prepareImageCleanup({ media: [kept, removed], sizeGuide: kept }, { imageUrls: [kept.url], details: { defects: [{ imageUrls: [kept.url] }] } }, [kept, orphan], {
    resolve: async urls => { calls.push(urls); return [removed]; },
  });
  assert.deepEqual(calls, [[removed.url]]); assert.deepEqual(result, [orphan, removed]);
  assert.equal(cleanupJobs('prepare-test', storage()).length, 0);
});
test('legacy resolution is chunked and session changes stop preparation before a write', async () => {
  const old = Array.from({ length: 101 }, (_, i) => image(i)); const calls = [];
  await prepareImageCleanup(old, null, [], { resolve: async urls => { calls.push(urls.length); return []; } });
  assert.deepEqual(calls, [100, 1]);
  let changed = false;
  await assert.rejects(prepareImageCleanup(old, null, [], { checkSession: () => { if (changed) throw new Error('changed'); }, resolve: async () => { changed = true; return []; } }), /changed/);
});
test('cleanup is owner-scoped, deduplicated, persistent and retries failures only on request', async () => {
  const saved = storage(), userId = 'cleanup-retry'; let count = 0;
  queueImageCleanup(userId, [image(1), image(1), image(2)], saved);
  assert.equal(cleanupJobs(userId, saved).length, 2); assert.equal(cleanupJobs('other-account', saved).length, 0);
  await drainImageCleanup(userId, { storage: saved, checkSession() {}, remove: async id => { count++; if (id.endsWith('/2')) throw new Error('offline'); } });
  assert.equal(count, 2); assert.equal(cleanupJobs(userId, saved)[0].status, 'failed');
  await drainImageCleanup(userId, { storage: saved, checkSession() {}, remove: async () => { count++; } });
  assert.equal(count, 2);
  retryImageCleanup(userId, saved);
  await drainImageCleanup(userId, { storage: saved, checkSession() {}, remove: async () => { count++; } });
  assert.equal(count, 3); assert.equal(cleanupJobs(userId, saved).length, 0);
});
test('referenced images are retained by BE and removed from cleanup; generic conflict remains retryable', async () => {
  const saved = storage(), userId = 'cleanup-referenced';
  queueImageCleanup(userId, [image(1), image(2)], saved);
  await drainImageCleanup(userId, { storage: saved, checkSession() {}, remove: async id => { throw { response: { status: 409, data: { errors: id.endsWith('/1') ? ['IMAGE_IN_USE'] : [], message: 'Conflict' } } }; } });
  assert.deepEqual(cleanupJobs(userId, saved).map(item => item.publicId), [image(2).publicId]);
});
test('account switch stops further deletes and retains ambiguous completed job for safe idempotent retry', async () => {
  const saved = storage(), userId = 'cleanup-epoch'; let changed = false, calls = 0;
  queueImageCleanup(userId, [image(1), image(2)], saved);
  await assert.rejects(drainImageCleanup(userId, { storage: saved, checkSession: () => { if (changed) throw new Error('changed'); }, remove: async () => { calls++; changed = true; } }), /changed/);
  assert.equal(calls, 1); assert.equal(cleanupJobs(userId, saved).length, 2);
});
test('blocked storage falls back to memory without spinning or failing a successful save', async () => {
  const saved = { getItem: () => '[]', setItem: () => { throw new Error('quota'); } }, userId = 'cleanup-memory';
  queueImageCleanup(userId, [image(1)], saved);
  assert.equal(cleanupJobs(userId, saved).length, 1);
  await drainImageCleanup(userId, { storage: saved, checkSession() {}, remove: async () => {} });
  assert.equal(cleanupJobs(userId, saved).length, 0);
});
test('concurrent drains send one delete and incorporate new jobs added while a request is pending', async () => {
  const saved = storage(), userId = 'cleanup-concurrent'; let release; let calls = 0;
  const wait = new Promise(resolve => { release = resolve; });
  queueImageCleanup(userId, [image(1)], saved);
  const remove = async () => { calls++; if (calls === 1) await wait; };
  const pending = drainImageCleanup(userId, { storage: saved, checkSession() {}, remove });
  await drainImageCleanup(userId, { storage: saved, checkSession() {}, remove });
  queueImageCleanup(userId, [image(2)], saved); release(); await pending;
  assert.equal(calls, 2); assert.equal(cleanupJobs(userId, saved).length, 0);
});
test('Axios delete preserves publicId path segments and auth epoch; ownership resolution posts only URLs', async () => {
  const original = axiosClient.defaults.adapter, calls = [];
  try {
    axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, config, data: { success: true, data: config.method === 'post' ? [image(1)] : {} } }; };
    const signal = new AbortController().signal;
    await deleteImage(image(1).publicId, { signal }); await resolveImages([image(1).url], { signal });
    assert.equal(calls[0].url, '/uploads/doosii/products/1'); assert.equal(calls[0].method, 'delete');
    assert.equal(calls[0].signal, signal); assert.equal(calls[0].publicRequest, undefined);
    assert.deepEqual(JSON.parse(calls[1].data), { urls: [image(1).url] });
    await assert.rejects(deleteImage('../unsafe')); assert.equal(calls.length, 2);
  } finally { axiosClient.defaults.adapter = original; }
});
