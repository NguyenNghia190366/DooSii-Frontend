import test from 'node:test';
import assert from 'node:assert/strict';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { paymentReviewApi } from '../api/paymentReviewApi.js';

test('payment review history and confirmations use private API with cancellation and session checks', async () => {
  const original = axiosClient.defaults.adapter, calls = [];
  axiosClient.defaults.adapter = async config => {
    calls.push(config);
    return { data: { success: true, data: { items: [], totalCount: 0 } }, status: 200, config, headers: {} };
  };
  const controller = new AbortController();
  try {
    await paymentReviewApi.list({ page: 2, status: 'resolved' }, controller.signal);
    await paymentReviewApi.resolve(9, { bankReference: 'refund-fixture', note: 'Verified fixture' }, { sessionEpoch: tokenStorage.epoch() });
    assert.equal(calls[0].url, '/admin/payment-reviews');
    assert.deepEqual(calls[0].params, { page: 2, status: 'resolved' });
    assert.equal(calls[0].signal, controller.signal);
    assert.equal(calls[0].publicRequest, undefined);
    assert.equal(calls[1].url, '/admin/payment-reviews/9/resolve');
    assert.deepEqual(JSON.parse(calls[1].data), { bankReference: 'refund-fixture', note: 'Verified fixture' });
    assert.equal(calls[1].sessionEpoch, tokenStorage.epoch());
  } finally { axiosClient.defaults.adapter = original; }
});
