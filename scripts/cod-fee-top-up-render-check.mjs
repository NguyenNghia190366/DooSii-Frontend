import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import assert from 'node:assert/strict';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { TopUpStatus } = await vite.ssrLoadModule('/src/components/CodFeeTopUp.jsx');
  const row = { id: 1, amount: 50000, status: 'PENDING', reviewRequired: false, expiresAt: '2026-11-09T00:00:00Z', payment: { checkoutUrl: 'https://pay.payos.vn/web/fixture', transferContent: 'SYNTHETIC' } };
  const render = value => renderToString(React.createElement(TopUpStatus, { row: value }));
  const pending = render(row);
  assert.ok(pending.includes('Chờ PayOS xác nhận') && pending.includes('Mở trang thanh toán PayOS'));
  assert.ok(!pending.includes('Đã cộng tiền vào ví phí'));
  const credited = render({ ...row, status: 'CREDITED', creditedAt: '2026-11-09T00:00:00Z' });
  assert.ok(credited.includes('Đã cộng tiền vào ví phí') && !credited.includes('Mở trang thanh toán PayOS'));
  const review = render({ ...row, reviewRequired: true });
  assert.ok(review.includes('Không chuyển thêm tiền') && !review.includes('Mở trang thanh toán PayOS'));
  assert.ok(render({ ...row, status: 'EXPIRED' }).includes('Không chuyển vào mã đã hết hạn'));
  assert.ok(!render({ ...row, payment: { checkoutUrl: 'https://evil.test/' } }).includes('href='));
  console.log('PASS top-up pending/credited/review/expired and safe hosted link views; SSR.');
} finally { await vite.close(); }
