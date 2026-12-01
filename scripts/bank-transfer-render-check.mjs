import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { BankTransferCard, default: Page } = await vite.ssrLoadModule('/src/pages/AdminBankTransfers.jsx');
  const { default: Refund } = await vite.ssrLoadModule('/src/components/OrderRefundTransfer.jsx');
  const { default: PayoutStatus } = await vite.ssrLoadModule('/src/components/WithdrawalPayoutStatus.jsx');
  const status = item => renderToStaticMarkup(React.createElement(PayoutStatus, { item }));
  assert.match(status({ status: 'APPROVED' }), /chưa có lệnh chi ngân hàng/);
  assert.match(status({ status: 'APPROVED', payoutStatus: 'PROCESSING', bankTransferId: 1 }), /Cổng đang xử lý/);
  assert.match(status({ status: 'APPROVED', payoutStatus: 'FAILED', bankTransferId: 1 }), /Không tạo yêu cầu mới/);
  assert.match(status({ status: 'APPROVED', payoutStatus: 'SUCCEEDED', payoutMode: 'TEST', bankTransferId: 1 }), /MÔ PHỎNG/);
  const { default: store } = await vite.ssrLoadModule('/src/store/useStore.js');
  const fixture = { id: 1, sourceType: 'REFUND', orderId: 2, amount: 100000, bankBin: '970422', accountNumber: '000123', accountHolder: 'SYNTHETIC', events: [], version: 'v' };
  const render = item => renderToStaticMarkup(React.createElement(BankTransferCard, { item, enabled: false, onChanged() {} }));
  assert.match(render({ ...fixture, status: 'PENDING_APPROVAL' }), /Duyệt lệnh hoàn tiền/);
  const simulated = render({ ...fixture, status: 'SUCCEEDED', providerMode: 'TEST' });
  assert.match(simulated, /MÔ PHỎNG/); assert.doesNotMatch(simulated, /Duyệt lệnh hoàn tiền/);
  const processing = render({ ...fixture, status: 'PROCESSING' });
  assert.match(processing, /đang xử lý/); assert.doesNotMatch(processing, /xác nhận chuyển thành công/);
  const initial = store.getInitialState(), saved = initial.currentUser;
  try {
    initial.currentUser = { id: 1, role: 'Admin' }; store.setState({ currentUser: initial.currentUser });
    const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(Page)));
    assert.match(html, /Hoàn tiền và chi trả shop/);
    initial.currentUser = { id: 2, role: 'CasualUser' }; store.setState({ currentUser: initial.currentUser });
    assert.equal(renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(Page))), '');
  } finally { initial.currentUser = saved; store.setState({ currentUser: saved }); }
  assert.equal(renderToStaticMarkup(React.createElement(Refund, { order: { id: 1, buyerId: 2, status: 'REFUNDED', paymentMethod: 'COD' }, user: { id: 2 } })), '');
  assert.equal(renderToStaticMarkup(React.createElement(Refund, { order: { id: 1, buyerId: 2, status: 'REFUNDED', paymentMethod: 'PAYOS' }, user: { id: 3 } })), '');
  console.log('PASS: transfer approval, TEST label, pending-vs-paid, admin guard and refund role/payment gates render correctly.');
} finally { await vite.close(); }
