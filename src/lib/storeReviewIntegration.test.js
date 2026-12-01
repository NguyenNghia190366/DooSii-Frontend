import test from 'node:test';
import assert from 'node:assert/strict';
import { canReviewOrder, storeReviewBody, validateStoreReview, safeReviewImage } from './storeReview.js';
import { axiosClient } from '../api/axiosClient.js';
import { storeReviewApi } from '../api/storeReviewApi.js';

test('only buyer of completed order sees shop review entry', () => {
  assert.equal(canReviewOrder({ buyerId: 7, status: 'COMPLETED_RELEASED', items: [{ sourceType: 'SHOP_PRODUCT', productId: 3 }] }, '7'), true);
  assert.equal(canReviewOrder({ buyerId: 7, status: 'COMPLETED_RELEASED', items: [{ sourceType: 'PASS_POST', passPostId: 3 }] }, '7'), false);
  assert.equal(canReviewOrder({ buyerId: 7, status: 'COMPLETED_RELEASED' }, 8), false);
  for (const status of ['PENDING_PAYMENT', 'ESCROW_HOLDING', 'IN_TRANSIT', 'CANCELLED', 'REFUNDED', 'DISPUTED']) assert.equal(canReviewOrder({ buyerId: 7, status }, 7), false);
});
test('review validation and payload restrict writable fields; edits preserve legacy images', () => {
  assert.ok(validateStoreReview({ rating: 0 })); assert.ok(validateStoreReview({ rating: 1.5 }));
  assert.ok(validateStoreReview({ rating: 6 })); assert.ok(validateStoreReview({ rating: 5, comment: 'a'.repeat(2001) }));
  assert.equal(validateStoreReview({ rating: 1, comment: '' }), '');
  const draft = { rating: '4', comment: '  Hàng đẹp  ', userId: 99, storeId: 99, orderId: 1000 };
  assert.deepEqual(storeReviewBody(draft, null, 12), { rating: 4, comment: 'Hàng đẹp', images: [], orderId: 12 });
  assert.deepEqual(storeReviewBody(draft, { images: ['https://example.com/photo.jpg'] }, 12), { rating: 4, comment: 'Hàng đẹp', images: ['https://example.com/photo.jpg'] });
  assert.equal(safeReviewImage('javascript:alert(1)'), ''); assert.equal(safeReviewImage('https://example.com/photo.jpg'), 'https://example.com/photo.jpg');
});
test('Axios separates public review list from private eligibility and mutation endpoints', async () => {
  const adapter = axiosClient.defaults.adapter;
  const captured = [];
  const signal = new AbortController().signal;
  axiosClient.defaults.adapter = async config => { captured.push(config); return { status: 200, statusText: 'OK', headers: {}, config, data: { success: true, data: null } }; };
  try {
    await storeReviewApi.list(8, { page: 2, sortBy: 'lowest' }, signal);
    await storeReviewApi.mine(8, 12, signal); await storeReviewApi.orderContext(12, signal);
    await storeReviewApi.create(8, { rating: 5, orderId: 12 });
    await storeReviewApi.update(8, 33, { rating: 4 }); await storeReviewApi.remove(8, 33);
    assert.equal(captured[0].publicRequest, true); assert.equal(captured[0].params.page, 2); assert.equal(captured[0].signal, signal);
    assert.equal(captured[1].publicRequest, undefined); assert.equal(captured[1].params.orderId, 12); assert.equal(captured[1].signal, signal);
    assert.equal(captured[2].url, '/orders/12/review-context');
    assert.deepEqual(captured.slice(3).map(config => [config.method, config.url]), [['post', '/stores/8/reviews'], ['put', '/stores/8/reviews/33'], ['delete', '/stores/8/reviews/33']]);
  } finally { axiosClient.defaults.adapter = adapter; }
});
