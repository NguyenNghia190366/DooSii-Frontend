import test from 'node:test';
import assert from 'node:assert/strict';
import { safeHttpsUrl, isPositiveIntId } from './safeUrl.js';

test('safeHttpsUrl accepts valid https URLs and trims surrounding whitespace', () => {
  assert.equal(safeHttpsUrl('https://res.cloudinary.com/demo/image.jpg'), 'https://res.cloudinary.com/demo/image.jpg');
  assert.equal(safeHttpsUrl('  https://example.com/proof?id=1#top  '), 'https://example.com/proof?id=1#top');
});

test('safeHttpsUrl rejects non-https schemes, credentials, invalid URLs, and oversized values', () => {
  assert.equal(safeHttpsUrl('javascript:alert(1)'), null);
  assert.equal(safeHttpsUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(safeHttpsUrl('http://example.com/a.jpg'), null);
  assert.equal(safeHttpsUrl('https://user:pass@example.com/a.jpg'), null);
  assert.equal(safeHttpsUrl('https://user@example.com/a.jpg'), null);
  assert.equal(safeHttpsUrl('not a url'), null);
  assert.equal(safeHttpsUrl(''), null);
  assert.equal(safeHttpsUrl(null), null);
  assert.equal(safeHttpsUrl(`https://example.com/${'a'.repeat(500)}`), null);
});

test('isPositiveIntId accepts only positive safe integer route IDs', () => {
  assert.equal(isPositiveIntId('1'), true);
  assert.equal(isPositiveIntId('4209'), true);
  assert.equal(isPositiveIntId(15), true);
  assert.equal(isPositiveIntId('0'), false);
  assert.equal(isPositiveIntId('-5'), false);
  assert.equal(isPositiveIntId('1.5'), false);
  assert.equal(isPositiveIntId('../admin'), false);
  assert.equal(isPositiveIntId('1%2F..%2F2'), false);
  assert.equal(isPositiveIntId(''), false);
  assert.equal(isPositiveIntId(undefined), false);
});
