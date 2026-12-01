import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { BankTransferCard } = await vite.ssrLoadModule('/src/pages/AdminBankTransfers.jsx');
  const { WithdrawalCard } = await vite.ssrLoadModule('/src/pages/AdminWithdrawals.jsx');
  const { PaymentReviewCard } = await vite.ssrLoadModule('/src/pages/AdminPaymentReviews.jsx');
  const { Review } = await vite.ssrLoadModule('/src/pages/ApiAdminPassVerifications.jsx');
  const { AdminDataList } = await vite.ssrLoadModule('/src/components/admin/AdminUI.jsx');
  const e = React.createElement;
  const render = node => renderToStaticMarkup(e(MemoryRouter, null, node));
  const base = { id: 1, userId: 2, orderId: 3, sourceType: 'REFUND', amount: 125000, expectedAmount: 120000, bankBin: '970422', accountNumber: '0000123456', accountHolder: 'SYNTHETIC', providerMode: 'TEST', createdAt: '2026-11-23T08:00:00Z' };
  for (const status of ['PENDING_APPROVAL', 'READY', 'PROCESSING', 'FAILED', 'SUCCEEDED', 'REVIEW_REQUIRED']) {
    const html = render(e(BankTransferCard, { item: { ...base, status, canReconcileFailed: status === 'FAILED' }, enabled: false, onChanged() {} }));
    assert.ok(html.includes('0000123456') && html.includes('SYNTHETIC'));
    assert.ok(html.includes('MÔ PHỎNG'));
    assert.equal(html.includes('Duyệt lệnh hoàn tiền'), status === 'PENDING_APPROVAL');
    assert.ok(!html.includes('Gửi / đối soát với cổng'), 'disabled channel must not offer send/sync');
  }
  for (const status of ['PENDING', 'APPROVED', 'REJECTED']) {
    const html = render(e(WithdrawalCard, { item: { ...base, status, requiresBankReview: true }, onChanged() {} }));
    assert.equal(html.includes('<form'), status === 'PENDING');
    if (status === 'PENDING') assert.ok(html.includes('type="checkbox"') && html.includes('CCCD không thay thế kiểm tra ngân hàng'));
    if (status === 'APPROVED') assert.ok(html.includes('chưa có lệnh chi ngân hàng'));
  }
  const unresolved = render(e(PaymentReviewCard, { item: base, onChanged() {} }));
  assert.ok(unresolved.includes('Mã giao dịch chuyển tiền hoàn') && unresolved.includes('type="submit"'));
  assert.ok(unresolved.includes('Thao tác này lưu xác nhận của Admin và không chuyển tiền'));
  const resolved = render(e(PaymentReviewCard, { item: { ...base, resolution: { actorId: 4, createdAt: base.createdAt, bankReference: 'TEST-REFUND', note: 'SYNTHETIC NOTE' } }, onChanged() {} }));
  assert.ok(!resolved.includes('<form') && resolved.includes('TEST-REFUND') && resolved.includes('SYNTHETIC NOTE'));
  for (const status of ['PENDING', 'APPROVED', 'REJECTED']) {
    const html = render(e(Review, { item: { ...base, status, fullName: 'SYNTHETIC', identityNumber: '000000000000', reviewNote: 'TEST NOTE' }, onSaved() {} }));
    assert.ok(html.includes('CCCD mặt trước') && html.includes('CCCD mặt sau') && html.includes('TEST NOTE'));
    assert.equal(html.includes('Duyệt hồ sơ'), status === 'PENDING');
    if (status === 'PENDING') assert.match(html, /<button\b(?=[^>]*disabled="")[^>]*>Duyệt hồ sơ/);
  }
  const list = render(e(AdminDataList, { items: [['Số dư', 0], ['Tài khoản', '0000123456']] }));
  assert.ok(list.includes('<dd>0</dd>') && list.includes('0000123456'));
  console.log('PASS: 14 review/finance states; disabled payout channel; approval vs transfer; locked resolved records; private image gate; preserved bank number and zero amount.');
} finally { await vite.close(); }
