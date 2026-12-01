import { createServer } from 'vite';
import assert from 'node:assert/strict';
// Only the disposable PickupChecks --ui fixture; leaves records for UI inspection.
const base = process.env.PICKUP_FIXTURE_URL || 'http://127.0.0.1:5258/api';
if (!/^http:\/\/127\.0\.0\.1:(5258|5175)\/api$/.test(base)) throw new Error('Only the local pickup fixture is allowed.');
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { axiosClient, unwrap } = await vite.ssrLoadModule('/src/api/axiosClient.js');
  const { tokenStorage } = await vite.ssrLoadModule('/src/api/tokenStorage.js');
  const { pickupApi } = await vite.ssrLoadModule('/src/api/pickupApi.js');
  const { productApi } = await vite.ssrLoadModule('/src/api/productApi.js');
  const { adaptApiProduct } = await vite.ssrLoadModule('/src/lib/productAdapter.js');
  const { pickupCreatePayload, pickupMutation, pickupNow, vietnamInput } = await vite.ssrLoadModule('/src/lib/pickup.js');
  axiosClient.defaults.baseURL = base;
  async function login(index) {
    tokenStorage.clear();
    const auth = await axiosClient.post('/Auth/login', { email: `pickup${index}@example.invalid`, password: 'pickup-ui-test' }, { publicRequest: true }).then(unwrap);
    tokenStorage.set(auth);
  }
  await login(1);
  const product = adaptApiProduct(await productApi.detail(2)), page = await pickupApi.list('mine', { page: 1, pageSize: 1 });
  const values = { contactName: 'QA Axios', contactPhone: '0900000000', scheduledAt: vietnamInput(pickupNow(page.clock) + 2 * 3600000), buyerNote: 'Synthetic client smoke' };
  const body = pickupCreatePayload(product, values, page.clock, crypto.randomUUID());
  const created = await pickupApi.create(body), retry = await pickupApi.create(body);
  assert.equal(created.id, retry.id); assert.equal(created.status, 'PENDING');
  await login(20);
  let accepted = await pickupApi.accept(created.id, pickupMutation(created, 'accept'));
  assert.equal(accepted.status, 'ACCEPTED');
  await assert.rejects(() => pickupApi.code(created.id), e => e.response?.status === 403);
  await login(1); const secret = await pickupApi.code(created.id); assert.match(secret.pickupCode, /^\d{6}$/);
  await login(20);
  const wrong = secret.pickupCode === '000000' ? '000001' : '000000';
  for (let attempt = 1; attempt <= 5; attempt++) {
    try { await pickupApi.complete(created.id, pickupMutation(accepted, 'complete', { code: wrong, confirmed: true })); assert.fail('wrong code accepted'); }
    catch (error) {
      assert.equal(error.response?.status, attempt === 5 ? 429 : 400);
      assert.ok(error.response.data.data.version); accepted = { ...accepted, version: error.response.data.data.version };
      if (attempt === 5) assert.ok(Number(error.response.headers['retry-after']) > 0);
    }
  }
  console.log(`PASS: actual FE Axios/DTO/create retry/accept/private code/5 failed attempts and version updates. Locked UI fixture reservation ${created.id}.`);
} finally { await vite.close(); }
