import test from 'node:test';
import assert from 'node:assert/strict';
import { verificationForm, verificationImageError, verificationProfile, verificationState } from './passVerification.js';
import { passVerificationApi } from '../api/passVerificationApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { notificationTarget } from './notificationAdapter.js';

test('verification distinguishes four decisions from loading, errors and malformed responses', () => {
  for (const status of ['NOT_SUBMITTED', 'PENDING', 'REJECTED', 'APPROVED']) {
    const data = verificationProfile({ status });
    assert.equal(verificationState({ data, loading: false, error: '' }), status);
  }
  const approved = { status: 'APPROVED' };
  assert.equal(verificationState({ data: approved, loading: true, error: '' }), 'LOADING');
  assert.equal(verificationState({ data: approved, loading: false, error: 'Network failure' }), 'ERROR');
  for (const data of [null, {}, { status: 'approved' }, { status: 'constructor' }, { status: 'UNKNOWN' }]) {
    assert.throws(() => verificationProfile(data));
    assert.equal(verificationState({ data, loading: false, error: '' }), 'ERROR');
  }
});
test('verification multipart keeps leading zeroes and never accepts status or owner authority', () => {
  const file = new File(['SYNTHETIC'], 'test.png', { type: 'image/png' });
  const body = verificationForm({ fullName: ' TEST SUBJECT ', identityNumber: '000000000000', declaration: true, status: 'APPROVED', userId: 999 }, file, file, 'retry-id', 'v');
  assert.equal(body.get('identityNumber'), '000000000000'); assert.equal(body.get('fullName'), 'TEST SUBJECT');
  assert.equal(body.get('status'), null); assert.equal(body.get('userId'), null);
  assert.equal(body.get('requestId'), 'retry-id'); assert.equal(body.get('version'), 'v');
  assert.throws(() => verificationForm({ fullName: 'T', identityNumber: '123' }, file, file, 'r'));
  assert.throws(() => verificationForm({ fullName: 'T', identityNumber: '000000000000' }, null, file, 'r'));
});

test('identity photos reject unsupported, empty and oversized files; sending requires an explicit declaration', () => {
  const file = new File(['SYNTHETIC'], 'test.png', { type: 'image/png' });
  assert.equal(verificationImageError(file), '');
  assert.ok(verificationImageError(null));
  assert.ok(verificationImageError(new File([], 'empty.png', { type: 'image/png' })));
  assert.ok(verificationImageError(new File(['TEST'], 'test.webp', { type: 'image/webp' })));
  assert.ok(verificationImageError({ type: 'image/jpeg', size: 5 * 1024 * 1024 + 1 }));
  assert.equal(verificationImageError({ type: 'image/jpeg', size: 5 * 1024 * 1024 }), '');
  const values = { fullName: 'TEST SUBJECT', identityNumber: '000000000000' };
  for (const declaration of [undefined, false, 'true']) assert.throws(() => verificationForm({ ...values, declaration }, file, file, 'r'), /cam đoan/);
  const body = verificationForm({ ...values, declaration: true }, file, file, 'r');
  assert.equal(body.get('front'), file); assert.equal(body.get('back'), file);
});
test('identity images use authenticated blob endpoint and notifications open private verification route', async () => {
  const saved = axiosClient.defaults.adapter, calls = [];
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, headers: {}, config, data: config.responseType === 'blob' ? new Blob(['TEST']) : { success: true, data: {} } }; };
  try {
    await passVerificationApi.me(); await passVerificationApi.image(1, 'front'); await passVerificationApi.review(1, { version: 'v', status: 'APPROVED', note: 'TEST' });
    assert.ok(calls.every(c => !c.publicRequest)); assert.equal(calls[1].responseType, 'blob');
    assert.equal(notificationTarget('/pass-verification'), '/pass-verification');
  } finally { axiosClient.defaults.adapter = saved; }
});
