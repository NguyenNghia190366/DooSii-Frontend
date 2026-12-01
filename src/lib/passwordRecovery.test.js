import test from 'node:test';
import assert from 'node:assert/strict';
import { recoveryPayload, recoveryError } from './passwordRecovery.js';
import { authApi } from '../api/authApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';

const values = { email: '  member@example.com ', otp: '012345', password: '  password  ', confirm: '  password  ' };
test('recovery trims email, preserves OTP leading zero and password whitespace, and fixes OTP purpose', () => {
  assert.deepEqual(recoveryPayload('send', values), { email: 'member@example.com' });
  assert.deepEqual(recoveryPayload('verify', values), { email: 'member@example.com', otpCode: '012345', purpose: 'ForgotPassword' });
  assert.equal(recoveryPayload('reset', values).newPassword, values.password);
});
test('recovery rejects malformed email/OTP, password mismatch and BCrypt byte overflow', () => {
  for (const email of ['', 'foo', 'a b@example.com']) assert.throws(() => recoveryPayload('send', { ...values, email }));
  for (const otp of ['12345', 'abcdef', '1234567']) assert.throws(() => recoveryPayload('verify', { ...values, otp }));
  for (const password of ['short', 'a'.repeat(73), 'ắ'.repeat(25)]) assert.throws(() => recoveryPayload('reset', { ...values, password, confirm: password }));
  assert.throws(() => recoveryPayload('reset', { ...values, confirm: 'other' }));
});
test('all recovery Axios calls are public and cancellable, and never refresh or clear a current session on 401', async () => {
  const adapter = axiosClient.defaults.adapter; const calls = []; const epoch = tokenStorage.epoch();
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, config, data: { success: true, data: config.url.endsWith('verify-otp') ? false : 'ok' } }; };
  const signal = new AbortController().signal;
  try {
    await authApi.forgotPassword(recoveryPayload('send', values), signal);
    assert.equal(await authApi.verifyOtp(recoveryPayload('verify', values), signal), false);
    await authApi.resetPassword(recoveryPayload('reset', values), signal);
    assert.deepEqual(calls.map(call => call.url), ['/Auth/forgot-password', '/Auth/verify-otp', '/Auth/reset-password']);
    assert.ok(calls.every(call => call.publicRequest && call.signal === signal && !call.headers.get('Authorization')));
    axiosClient.defaults.adapter = async config => { calls.push(config); throw Object.assign(new Error('unauthorized'), { config, response: { status: 401 } }); };
    await assert.rejects(authApi.verifyOtp(recoveryPayload('verify', values), signal));
    assert.equal(calls.length, 4); assert.equal(tokenStorage.epoch(), epoch);
  } finally { axiosClient.defaults.adapter = adapter; }
});
test('recovery shows retry guidance and hides internal server details', () => {
  assert.match(recoveryError({ response: { status: 429 } }), /đợi một phút/);
  assert.ok(!recoveryError({ response: { status: 503, data: { message: 'SMTP credentials secret' } } }).includes('secret'));
});
