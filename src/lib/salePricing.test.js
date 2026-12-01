import test from 'node:test';
import assert from 'node:assert/strict';
import { salePricing } from './salePricing.js';
import { checkoutRequest } from './orderAdapter.js';
import { communityDraft } from './communityWrite.js';
import { adaptCommunityPost } from './communityAdapter.js';

test('web price follows edits and clearing; exact VND midpoint rounding', () => {
  assert.deepEqual(salePricing('100000'), { basePrice: 100000, fee: 2500, webPrice: 102500 });
  assert.equal(salePricing('10000').webPrice, 10250);
  assert.equal(salePricing('20').fee, 1);
  assert.equal(salePricing('19').fee, 0);
  for (const value of ['', '-', 'NaN', 'Infinity', '-1', '0', '1.001']) assert.equal(salePricing(value), null);
});
test('included fee is never removed from COD total or added again online', () => {
  const quote = { productId: 1, productVersion: 'v', shippingQuoteVersion: 's', totalAmount: 132500, escrowFee: 2500, feeIncludedInPrice: true };
  const receiver = { name: 'TEST', phone: '0900000000', address: 'TEST', provinceCode: '79' };
  for (const method of ['COD', 'PAYOS']) assert.equal(checkoutRequest(quote, receiver, 'request', method).expectedTotalAmount, 132500);
});
test('editing a PASS retains seller base instead of compounding markup', () => {
  const post = adaptCommunityPost({ id: 1, type: 'PASS', sellerPrice: 100000, passInfo: { price: 102500 } });
  assert.equal(communityDraft(post).price, '100000');
  assert.equal(post.price, 102500);
});
