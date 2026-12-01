import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrateLocalData, mergeLocalData, persistedLocalData, collectMediaReferences, isRetiredMediaOrphan } from './localDataMigration.js';
import { pruneRetiredMedia } from './shopApplicationMedia.js';

const oldState = () => ({
  currentUser: { id: 99, role: 'Admin' }, users: [{ id: 99, password: 'old-secret' }],
  authReady: true, authError: 'old', token: 'old-token',
  orders: [{ id: 'ORDER_old', status: 'Hoàn tất' }], holdRequests: [{ id: 'HOLD_old' }],
  depositRequests: [{ id: 'DEPOSIT_old' }], checkoutProduct: { id: 42, source: 'backend' },
  shopProducts: [{ id: 'SHOP_PRODUCT_old', media: [{ id: 'PRODUCT_MEDIA_shared' }] }],
  shopBatches: [{ id: 'SHOP_BATCH_old' }], productReviews: [{ id: 'REVIEW_old', votes: [{ userId: 99 }] }],
  shopApplications: [{ media: [{ id: 'application-uuid' }] }],
  sellerVerifications: [{ id: 'SELLER_old', cccdFront: { id: 'PRODUCT_MEDIA_cccd' } }],
  preferences: { theme: 'dark' },
});

test('prototype state becomes inert history; tokens, identity and API caches never hydrate', () => {
  const input = oldState();
  const migrated = migrateLocalData(input);
  assert.deepEqual(Object.keys(migrated).sort(), ['legacyArchive', 'sellerVerifications']);
  for (const key of ['orders', 'holdRequests', 'depositRequests', 'checkoutProduct', 'shopProducts', 'shopBatches', 'productReviews', 'preferences', 'shopApplications']) assert.deepEqual(migrated.legacyArchive.data[key], input[key]);
  for (const key of ['currentUser', 'users', 'authReady', 'authError', 'token']) assert.equal(migrated.legacyArchive.data[key], undefined);
  assert.deepEqual(migrateLocalData(migrated), migrated, 'migration is idempotent');
  assert.deepEqual(migrateLocalData(null), { legacyArchive: { data: {} }, sellerVerifications: [] });
});

test('allowlist protects actions and current session even for already-versioned or malformed payloads', () => {
  const login = () => {};
  const current = { login, currentUser: { id: 7 }, users: [{ id: 7 }], shopApplications: [{ id: 5 }], authReady: false };
  const merged = mergeLocalData({ ...oldState(), login: 'overwrite', legacyArchive: { data: { saved: true, password: 'secret', token: 'secret' } } }, current);
  assert.equal(merged.login, login); assert.equal(merged.currentUser, current.currentUser);
  assert.equal(merged.shopApplications, current.shopApplications); assert.equal(merged.authReady, false);
  assert.equal(merged.orders, undefined); assert.equal(merged.productReviews, undefined);
  assert.equal(merged.legacyArchive.data.saved, true); assert.equal(merged.legacyArchive.data.password, undefined);
  assert.equal(merged.legacyArchive.data.token, undefined);
  const persisted = persistedLocalData({ ...merged, orders: ['injected'], token: 'new' });
  assert.deepEqual(Object.keys(persisted).sort(), ['legacyArchive', 'sellerVerifications']);
  assert.deepEqual(mergeLocalData({ sellerVerifications: 'broken', legacyArchive: { data: [] } }, current).sellerVerifications, []);
});

test('real Zustand hydration migrates version 0, survives refresh, and leaves other storage keys untouched', async () => {
  const data = new Map([
    ['doosii-storage', JSON.stringify({ version: 0, state: oldState() })],
    ['doosii-auth-session', '{"token":"server-token","refreshToken":"server-refresh"}'],
    ['other-preferences', 'keep-me'],
  ]);
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  globalThis.window = { localStorage: globalThis.localStorage };
  const { default: useStore } = await import('../store/useStore.js');
  const first = useStore.getState();
  assert.equal(first.currentUser, null); assert.equal(first.orders, undefined);
  for (const name of ['createOrder', 'createHoldRequest', 'createDepositRequest', 'addProductReview', 'createShopProduct', 'sendMessage', 'createShopBatch']) assert.equal(first[name], undefined);
  assert.equal(first.legacyArchive.data.orders[0].id, 'ORDER_old');
  assert.equal(JSON.parse(data.get('doosii-storage')).version, 1);
  assert.deepEqual(Object.keys(JSON.parse(data.get('doosii-storage')).state).sort(), ['legacyArchive', 'sellerVerifications']);
  useStore.setState({ currentUser: { id: 8, role: 'Shopper' } });
  await useStore.persist.rehydrate();
  assert.equal(useStore.getState().currentUser.id, 8);
  assert.equal(useStore.getState().productReviews, undefined);
  assert.equal(useStore.getState().legacyArchive.data.productReviews.length, 1);
  assert.equal(data.get('other-preferences'), 'keep-me');
  assert.equal(data.get('doosii-auth-session'), '{"token":"server-token","refreshToken":"server-refresh"}');
});

function mediaFixture({ changeAt, failDelete = false } = {}) {
  let value = JSON.stringify({ version: 1, state: migrateLocalData(oldState()) });
  const storage = { getItem: () => value };
  const files = new Map(['PRODUCT_MEDIA_shared', 'PRODUCT_MEDIA_cccd', 'PRODUCT_MEDIA_orphan', 'DEFECT_MEDIA_orphan', 'SIZE_GUIDE_orphan', 'COMMUNITY_MEDIA_orphan', 'unknown-file', 'application-uuid'].map(key => [key, new Blob(['file'])]));
  let closed = false;
  const open = async () => ({
    close() { closed = true; },
    transaction() {
      const staged = new Map(files); let aborted = false; let step = 0;
      const tx = { abort() { aborted = true; queueMicrotask(() => tx.onabort()); }, objectStore() { return { openCursor() {
        const request = {}; const keys = [...files.keys()];
        const next = () => queueMicrotask(() => {
          if (aborted) return;
          if (changeAt === step) value = value + ' ';
          const key = keys[step++];
          request.result = key === undefined ? null : { key, delete() { if (failDelete) tx.abort(); else staged.delete(key); }, continue: next };
          request.onsuccess();
          if (key === undefined && !aborted) { files.clear(); staged.forEach((file, id) => files.set(id, file)); tx.oncomplete(); }
        });
        next(); return request;
      } }; } };
      return tx;
    },
  });
  return { storage, files, open, closed: () => closed };
}

test('media cleanup protects archived, verification, shared and unknown files; repeat is safe', async () => {
  const fixture = mediaFixture();
  const refs = collectMediaReferences(migrateLocalData(oldState()));
  assert.equal(isRetiredMediaOrphan('PRODUCT_MEDIA_shared', refs), false);
  assert.equal(isRetiredMediaOrphan('unknown-file', refs), false);
  assert.equal(await pruneRetiredMedia(fixture), 4);
  assert.deepEqual([...fixture.files.keys()], ['PRODUCT_MEDIA_shared', 'PRODUCT_MEDIA_cccd', 'unknown-file', 'application-uuid']);
  assert.equal(fixture.closed(), true);
  assert.equal(await pruneRetiredMedia(fixture), 0);
});

test('changed references or failed transaction abort all deletions and allow retry', async () => {
  for (const options of [{ changeAt: 3 }, { failDelete: true }]) {
    const fixture = mediaFixture(options); const keys = [...fixture.files.keys()];
    await assert.rejects(pruneRetiredMedia(fixture), /thử lại/);
    assert.deepEqual([...fixture.files.keys()], keys); assert.equal(fixture.closed(), true);
  }
  let opened = false;
  for (const snapshot of ['bad-json', JSON.stringify({ version: 0, state: oldState() }), JSON.stringify({ version: 1, state: {} })]) {
    await assert.rejects(pruneRetiredMedia({ storage: { getItem: () => snapshot }, open: async () => { opened = true; } }));
  }
  assert.equal(opened, false, 'never open IndexedDB until history is safely persisted');
});
