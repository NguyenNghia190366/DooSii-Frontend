import test from 'node:test';
import assert from 'node:assert/strict';
import { AxiosError } from 'axios';
import { createApiClient, getApiError } from '../api/axiosClient.js';
import { createAuthUserActions } from '../store/authUserActions.js';
import { adaptUser, applicationPayload } from './userAdapter.js';

function sessionStore() {
  let value = { token: 'old', refreshToken: 'refresh' }, epoch = 0;
  return { get: () => value, epoch: () => epoch,
    set(next) { value = next; epoch++; },
    replace(next, expected) { assert.equal(epoch, expected); value = next; },
    clear() { value = null; epoch++; } };
}
const response = (config, data) => ({ config, status: 200, statusText: 'OK', headers: {}, data: { success: true, data } });
function reject(config, status) {
  throw new AxiosError('Rejected', 'ERR_BAD_REQUEST', config, null, { config, status, data: { message: 'Invalid token' } });
}

test('concurrent 401 requests rotate once and retry with the new token', async () => {
  const session = sessionStore();
  let refreshes = 0;
  const client = createApiClient(session, { adapter: async config => {
    if (config.url === '/Auth/refresh') {
      refreshes++;
      await new Promise(resolve => setTimeout(resolve, 10));
      return response(config, { token: 'new', refreshToken: 'rotated' });
    }
    if (config.headers.get('Authorization') === 'Bearer old') return reject(config, 401);
    assert.equal(config.headers.get('Authorization'), 'Bearer new');
    return response(config, { ok: true });
  } });
  await Promise.all([client.get('/users/profile'), client.get('/Auth/me'), client.get('/users/seller-application/me')]);
  assert.equal(refreshes, 1);
  assert.equal(session.get().refreshToken, 'rotated');
});

test('login 401 never refreshes; rejected refresh clears session without looping', async () => {
  const session = sessionStore(); let refreshes = 0;
  const client = createApiClient(session, { adapter: async config => {
    if (config.url === '/Auth/refresh') refreshes++;
    return reject(config, 401);
  } });
  await assert.rejects(client.post('/Auth/login', {}, { publicRequest: true }));
  assert.equal(refreshes, 0);
  assert.ok(session.get());
  await assert.rejects(client.get('/Auth/me'));
  assert.equal(refreshes, 1);
  assert.equal(session.get(), null);
});

test('temporary refresh outage retains session for retry', async () => {
  const session = sessionStore();
  const client = createApiClient(session, { adapter: async config => reject(config, config.url === '/Auth/refresh' ? 503 : 401) });
  await assert.rejects(client.get('/Auth/me'));
  assert.equal(session.get().token, 'old');
});

test('logout during refresh cannot resurrect tokens', async () => {
  const session = sessionStore(); let finish;
  const client = createApiClient(session, { adapter: async config => {
    if (config.url === '/Auth/refresh') return new Promise(resolve => { finish = () => resolve(response(config, { token: 'new', refreshToken: 'new' })); });
    return reject(config, 401);
  } });
  const request = client.get('/Auth/me');
  const rejected = assert.rejects(request);
  while (!finish) await new Promise(resolve => setImmediate(resolve));
  session.clear(); finish(); await rejected;
  assert.equal(session.get(), null);
});

const dto = { id: 10, fullName: 'An', email: 'an@example.com', role: 'CasualUser', avatarUrl: 'https://example.com/a.jpg', status: 'active' };
function actionsHarness(dependencies = {}) {
  let state = { users: [], currentUser: adaptUser(dto), shopApplications: [] };
  const set = update => { state = { ...state, ...(typeof update === 'function' ? update(state) : update) }; };
  const session = sessionStore();
  const actions = createAuthUserActions(set, () => state, { session, ...dependencies });
  return { actions, session, get: () => state };
}

test('profile sends only fullname/avatar and reload restores avatar', async () => {
  let saved = dto;
  const harness = actionsHarness({ user: { updateProfile: async payload => {
    assert.deepEqual(payload, { fullName: 'New An', avatarUrl: 'https://example.com/new.jpg' });
    saved = { ...dto, fullName: payload.fullName, avatarUrl: payload.avatarUrl };
    return saved;
  } }, auth: { me: async () => saved } });
  assert.equal((await harness.actions.updateProfile({ fullname: ' New An ', avatar: 'https://example.com/new.jpg', email: 'ignored', deliveryAddress: 'ignored' })).success, true);
  await harness.actions.restoreSession();
  assert.equal(harness.get().currentUser.avatar, saved.avatarUrl);
});

test('profile response after logout never updates the new session', async () => {
  let finish;
  const harness = actionsHarness({ user: { updateProfile: () => new Promise(resolve => { finish = resolve; }) } });
  const pending = harness.actions.updateProfile({ fullname: 'Changed', avatar: '' });
  harness.actions.logout(); finish(dto);
  assert.equal((await pending).success, false);
  assert.equal(harness.get().currentUser, null);
});

test('application uses server payload and create/update/delete endpoints independently', async () => {
  const details = { fullname: 'An', email: dto.email, phone: '0912345678', shopName: 'Shop',
    address: { type: 'old', detail: '123 Đường A', area: 'Thủ Đức', province: 'TP. Hồ Chí Minh' },
    location: { lat: 10, lng: 106 }, establishedDate: '2020-01-01', taxCode: '123',
    media: [{ url: 'https://example.com/shop.jpg' }], cccdFront: { url: 'https://example.com/front.jpg' }, cccdBack: { url: 'https://example.com/back.jpg' } };
  const payload = applicationPayload(details);
  assert.equal(payload.address, '123 Đường A, Thủ Đức, TP. Hồ Chí Minh');
  assert.equal(payload.addressType, 'OLD');
  const server = { ...payload, id: 20, userId: 10, kycStatus: 'PENDING' };
  const calls = [];
  const harness = actionsHarness({ user: {
    getApplication: async () => reject({}, 404),
    createApplication: async body => { calls.push('create'); assert.deepEqual(body, payload); return server; },
    updateApplication: async body => { calls.push('update'); assert.deepEqual(body, payload); return server; },
    deleteApplication: async () => { calls.push('delete'); },
  } });
  assert.deepEqual(await harness.actions.loadShopApplication(), { success: true, application: null });
  assert.equal((await harness.actions.submitShopApplication(details)).success, true);
  assert.equal(harness.get().shopApplications[0].status, 'pending');
  assert.equal((await harness.actions.submitShopApplication(details, true)).success, true);
  assert.equal((await harness.actions.deleteShopApplication()).success, true);
  assert.deepEqual(calls, ['create', 'update', 'delete']);
  assert.deepEqual(harness.get().shopApplications, []);
});

test('network/application load failure is not treated as an absent application', async () => {
  const harness = actionsHarness({ user: { getApplication: async () => reject({}, 500) } });
  assert.equal((await harness.actions.loadShopApplication()).success, false);
  assert.equal(getApiError({ response: { data: { errors: { FullName: ['Required'] } } } }), 'Required');
});

test('approved application refreshes the current user role without resetting bootstrap', async () => {
  const harness = actionsHarness({
    user: { getApplication: async () => ({ id: 20, userId: 10, kycStatus: 'APPROVED', shopMediaUrls: [] }) },
    auth: { me: async () => ({ ...dto, role: 'Shopper' }) },
  });
  assert.equal((await harness.actions.loadShopApplication()).success, true);
  assert.equal(harness.get().currentUser.role, 'Shopper');
  assert.equal(harness.get().shopApplications[0].status, 'approved');
});

test('logout while refreshing approved role cannot restore the old user', async () => {
  let finish;
  const harness = actionsHarness({
    user: { getApplication: async () => ({ id: 20, userId: 10, kycStatus: 'APPROVED', shopMediaUrls: [] }) },
    auth: { me: () => new Promise(resolve => { finish = resolve; }) },
  });
  const pending = harness.actions.loadShopApplication();
  while (!finish) await new Promise(resolve => setImmediate(resolve));
  harness.actions.logout();
  finish({ ...dto, role: 'Shopper' });
  assert.equal((await pending).success, false);
  assert.equal(harness.get().currentUser, null);
  assert.deepEqual(harness.get().shopApplications, []);
});
