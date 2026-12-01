import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { default: OrderProgress } = await vite.ssrLoadModule('/src/components/OrderProgress.jsx');
  const render = order => renderToStaticMarkup(React.createElement(OrderProgress, { order, sellerLabel: 'Người bán' }));
  const base = { status: 'COD_PENDING', statusLabel: 'COD · chờ gửi hàng', createdAt: '2026-10-21T04:18:40Z' };
  const pending = render(base);
  assert.equal((pending.match(/is-complete/g) || []).length, 1);
  assert.equal((pending.match(/is-waiting/g) || []).length, 2);
  assert.match(pending, /Người bán chưa gửi hàng/);
  const complete = render({ ...base, status: 'COD_COMPLETED', statusLabel: 'Đã hoàn tất', shippedAt: '2026-10-21T04:19:21Z', completedAt: '2026-10-26T06:28:00Z' });
  assert.equal((complete.match(/is-complete/g) || []).length, 3);
  const cancelled = render({ ...base, status: 'CANCELLED', statusLabel: 'Đã hủy' });
  assert.match(cancelled, /Trạng thái hiện tại/); assert.match(cancelled, /Đã hủy/);
  const missing = render({ ...base, createdAt: 'invalid' });
  assert.equal((missing.match(/is-complete/g) || []).length, 0);
  const online = render({ ...base, paymentMethod: 'PAYOS', status: 'IN_TRANSIT', statusLabel: 'Đang kiểm tra', shippedAt: '2026-11-04T01:00:00Z', deliveredAt: '2026-11-04T02:00:00Z' });
  assert.equal((online.match(/is-complete/g) || []).length, 3);
  assert.equal((online.match(/is-waiting/g) || []).length, 1);
  assert.match(online, /Đã ghi nhận nhận hàng/);
  console.log('PASS: order progress pending, complete, cancelled and missing timestamps.');
} finally { await vite.close(); }
