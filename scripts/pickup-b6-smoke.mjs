import assert from 'node:assert/strict';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'vite';

// Explicitly targets the isolated --ui --b6 host, never an application database.
const root = fileURLToPath(new URL('../../BE/.build-part7/pickup-b6-session/', import.meta.url));
await readFile(`${root}/session.protected`); // Refuse a regular API/fixture run.
const statePath = `${root}/fe-scenarios.json`, action = process.argv[2];
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
let checks = 0;
const ok = (condition, label) => { assert.ok(condition, label); checks++; };
try {
  const { axiosClient, unwrap } = await vite.ssrLoadModule('/src/api/axiosClient.js');
  const { tokenStorage } = await vite.ssrLoadModule('/src/api/tokenStorage.js');
  const { pickupApi } = await vite.ssrLoadModule('/src/api/pickupApi.js');
  const { productApi } = await vite.ssrLoadModule('/src/api/productApi.js');
  const { adaptApiProduct } = await vite.ssrLoadModule('/src/lib/productAdapter.js');
  const { pickupCreatePayload, pickupMutation, pickupNow, vietnamInput } = await vite.ssrLoadModule('/src/lib/pickup.js');
  axiosClient.defaults.baseURL = 'http://127.0.0.1:5258/api';
  async function login(index) {
    tokenStorage.clear();
    const auth = await axiosClient.post('/Auth/login', { email: `pickup${index}@example.invalid`, password: 'pickup-ui-test' }, { publicRequest: true }).then(unwrap);
    tokenStorage.set(auth);
  }
  async function create(productId, buyer) {
    await login(buyer);
    const product = adaptApiProduct(await productApi.detail(productId)), page = await pickupApi.list('mine', { page: 1, pageSize: 1 });
    return pickupApi.create(pickupCreatePayload(product, { contactName: `QA B6 buyer ${buyer}`, contactPhone: '0900000000', buyerNote: 'Synthetic B6 integration', scheduledAt: vietnamInput(pickupNow(page.clock) + 3600000) }, page.clock, crypto.randomUUID()));
  }
  async function accept(row) { await login(20); return pickupApi.accept(row.id, pickupMutation(row, 'accept')); }
  async function expectFailure(call, status, code) {
    await assert.rejects(call, error => error.response?.status === status && (!code || error.response.data.errors?.includes(code))); checks++;
  }
  async function command(action, extra = {}) {
    const id = crypto.randomUUID();
    await writeFile(`${root}/command.tmp`, JSON.stringify({ id, action, ...extra }));
    await rename(`${root}/command.tmp`, `${root}/command.json`);
    for (let i = 0; i < 100; i++) {
      try { const result = JSON.parse(await readFile(`${root}/result.json`, 'utf8')); if (result.id === id) return result; } catch (e) { if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e; }
      await delay(250);
    }
    throw new Error('Fixture command timeout.');
  }
  if (action === 'prepare') {
    const pending = await create(1, 0), restart = await accept(await create(2, 1));
    const relocation = await accept(await create(3, 2)), expiry = await accept(await create(4, 3));
    const conflict = await create(5, 4);
    await login(1);
    ok(/^\d{6}$/.test((await pickupApi.code(restart.id)).pickupCode), 'private code before restart');
    const ordinary = await axiosClient.get(`/pickup-reservations/${restart.id}`).then(unwrap);
    ok(!Object.keys(ordinary).some(k => /code|hash|protected/i.test(k)), 'ordinary HTTP detail has no code material');
    await login(5); await expectFailure(() => pickupApi.detail(restart.id), 404);
    await login(22); await expectFailure(() => pickupApi.list('mine', { page: 1, pageSize: 12 }), 403);
    await login(23); await expectFailure(() => pickupApi.list('mine', { page: 1, pageSize: 12 }), 403);
    await login(20); await expectFailure(() => pickupApi.code(restart.id), 403);
    const shopperPurchase = await create(40, 20);
    ok(shopperPurchase.status === 'PENDING', 'Shopper can buy from another shop');
    await pickupApi.cancel(shopperPurchase.id, pickupMutation(shopperPurchase, 'cancel', { reason: 'Synthetic shopper buyer check' }));
    await writeFile(statePath, JSON.stringify({ pending, restart, relocation, expiry, conflict }));
    console.log(`PASS ${checks}: prepared B6 scenarios (pending ${pending.id}, restart ${restart.id}, relocation ${relocation.id}, expiry ${expiry.id}, conflict ${conflict.id}).`);
  } else {
    const state = JSON.parse(await readFile(statePath, 'utf8'));
    if (action === 'prepare-conflict') {
      state.conflict = await create(6, 4);
      await writeFile(statePath, JSON.stringify(state));
      ok(state.conflict.status === 'PENDING', 'fresh stale-view UI scenario');
      console.log(`Conflict UI reservation ${state.conflict.id}.`);
    } else if (action === 'verify-restart') {
      await login(1);
      const row = await pickupApi.detail(state.restart.id), secret = await pickupApi.code(row.id);
      ok(row.status === 'ACCEPTED' && /^\d{6}$/.test(secret.pickupCode), 'old code decrypted after process restart');
      ok((await pickupApi.list('mine', { page: 1, pageSize: 12 })).items.some(item => item.id === row.id), 'history survives restart');
      await login(20);
      const complete = await pickupApi.complete(row.id, pickupMutation(row, 'complete', { code: secret.pickupCode, confirmed: true }));
      ok(complete.status === 'COMPLETED', 'old code completes after process restart');
      const report = await command('report'), product = report.products.find(p => p.id === row.productId);
      ok(product.status === 'SOLD' && product.reservedPickupReservationId === null && product.reservedOrderId === null, 'completion clears the exact product lock');
      ok(report.orders === 0 && report.escrows === 0, 'pickup does not create order/escrow');
    } else if (action === 'relocate') {
      await command('relocate');
      await login(2); const row = await pickupApi.detail(state.relocation.id);
      ok(row.storeLocationChanged && row.storeAddress === 'QA pickup address', 'relocation keeps original snapshot and flags change');
      await login(20); await expectFailure(() => pickupApi.complete(row.id, pickupMutation(row, 'complete', { code: '000000', confirmed: true })), 409, 'STORE_LOCATION_CHANGED');
    } else if (action === 'cancel-conflict') {
      await login(4); const row = await pickupApi.detail(state.conflict.id);
      const closed = await pickupApi.cancel(row.id, pickupMutation(row, 'cancel', { reason: 'Synthetic second-session cancellation' }));
      ok(closed.status === 'CANCELLED', 'second session cancellation');
    } else if (action === 'audit') {
      let report;
      for (let i = 0; i < 40; i++) { report = await command('report'); if (report.outbox === 0) break; await delay(500); }
      ok(report.reservations.length >= 7 && report.reservations.every(row => !['PENDING', 'ACCEPTED'].includes(row.status)), 'all B6 scenarios closed');
      ok(report.products.every(product => product.reservedPickupReservationId === null && product.reservedOrderId === null), 'no dangling product reservation locks');
      ok(report.outbox === 0 && report.notifications > 0, 'real worker drains outbox and retains notification history');
      ok(report.orders === 0 && report.escrows === 0, 'no online commerce side effects');
    } else if (action === 'expire') {
      await command('advance', { seconds: 7201 });
      // Observe SQL state through the fixture report before any GET can lazy-expire it.
      let report;
      for (let i = 0; i < 40; i++) {
        report = await command('report');
        if ([state.pending.id, state.expiry.id].every(id => report.reservations.find(r => r.id === id)?.status === 'EXPIRED')) break;
        await delay(500);
      }
      for (const [row, reason] of [[state.pending, 'RESPONSE_TIMEOUT'], [state.expiry, 'PICKUP_TIMEOUT']]) {
        const stored = report.reservations.find(r => r.id === row.id), product = report.products.find(p => p.id === row.productId);
        ok(stored.status === 'EXPIRED' && stored.closeReason === reason, `worker expires ${reason}`);
        ok(product.status === 'AVAILABLE' && product.reservedPickupReservationId === null && product.reservedOrderId === null, 'worker releases the correct product');
      }
      await login(3); await expectFailure(() => pickupApi.code(state.expiry.id), 409);
      await login(20); await expectFailure(() => pickupApi.accept(state.pending.id, pickupMutation(state.pending, 'accept')), 409);
      ok(report.orders === 0 && report.escrows === 0, 'expiry does not create online commerce');
    } else throw new Error('Choose prepare, verify-restart, relocate, prepare-conflict, cancel-conflict, expire or audit.');
    console.log(`PASS ${checks}: B6 ${action}.`);
  }
  tokenStorage.clear();
} finally { await vite.close(); }
