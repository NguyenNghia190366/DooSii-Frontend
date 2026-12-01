import { createServer } from 'vite';
import assert from 'node:assert/strict';
// Run only against the disposable Doosii.CommunityChecks --ui host.
const base = process.env.COMMUNITY_FIXTURE_URL || 'http://127.0.0.1:5257/api';
if (!/^http:\/\/127\.0\.0\.1:(5257|5175)\/api$/.test(base)) throw new Error('Only the local disposable fixture is allowed.');
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { communityApi: api } = await vite.ssrLoadModule('/src/api/communityApi.js');
  const { axiosClient, unwrap } = await vite.ssrLoadModule('/src/api/axiosClient.js');
  const { tokenStorage } = await vite.ssrLoadModule('/src/api/tokenStorage.js');
  const { communityPostForm, communityDraft } = await vite.ssrLoadModule('/src/lib/communityWrite.js');
  const { productApi } = await vite.ssrLoadModule('/src/api/productApi.js');
  const { adaptApiProduct } = await vite.ssrLoadModule('/src/lib/productAdapter.js');
  axiosClient.defaults.baseURL = base;
  async function login(index) {
    tokenStorage.clear();
    const auth = await axiosClient.post('/Auth/login', { email: `test${index}@example.invalid`, password: 'community-ui-test' }, { publicRequest: true }).then(unwrap);
    tokenStorage.set(auth);
  }
  await login(2);
  const product = adaptApiProduct(await productApi.detail(1));
  assert.equal(product.id, 1); assert.equal(product.shopId, 1); assert.equal(product.name, 'Product A');
  await login(0);
  const values = { title: 'Client smoke', postDescription: 'Disposable client integration check.' };
  const requestId = crypto.randomUUID();
  const form = () => communityPostForm('OTHER', values, [], { role: 'CasualUser', requestId });
  const post = await api.create('OTHER', form());
  const retry = await api.create('OTHER', form());
  assert.equal(retry.id, post.id); assert.equal(post.content, values.postDescription);
  const edited = await api.update(post.id, communityPostForm('OTHER', { ...communityDraft(post), title: 'Client smoke edited' }, [], { version: post.version }));
  assert.equal(edited.title, 'Client smoke edited');
  await assert.rejects(() => api.update(post.id, communityPostForm('OTHER', values, [], { version: post.version })), e => e.response?.status === 409);
  const hidden = await api.visibility(post.id, { visibilityStatus: 'HIDDEN', version: edited.version });
  assert.equal(hidden.status, 'HIDDEN');
  tokenStorage.clear();
  await assert.rejects(() => api.detail(null, post.id), e => e.response?.status === 404);
  await login(0);
  const restored = await api.visibility(post.id, { visibilityStatus: 'ACTIVE', version: hidden.version });
  assert.equal(restored.status, 'ACTIVE');
  const liked = await api.like(null, post.id, true); assert.equal(liked.reactionCount, 1);
  const likeRetry = await api.like(null, post.id, true); assert.equal(likeRetry.reactionCount, 1);
  await api.like(null, post.id, false);
  console.log('PASS: actual FE Axios/form/DTO integration, product detail IDs, create retry, edit, stale version, hide, anonymous denial, restore and idempotent reaction.');
} finally { await vite.close(); }

