import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import assert from 'node:assert/strict';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { default: Gate } = await vite.ssrLoadModule('/src/components/SellerWalletAccess.jsx');
  const { default: Form } = await vite.ssrLoadModule('/src/components/WithdrawalForm.jsx');
  const { WithdrawalCard } = await vite.ssrLoadModule('/src/pages/AdminWithdrawals.jsx');
  const render = element => renderToString(React.createElement(MemoryRouter, null, element));
  const gate = role => render(React.createElement(Gate, { user: { id: 1, role } }, React.createElement('p', null, 'PRIVATE_BALANCE')));
  assert.ok(gate('Shopper').includes('PRIVATE_BALANCE'));
  assert.ok(!gate('CasualUser').includes('PRIVATE_BALANCE'));
  const personalGate = gate('CasualUser');
  assert.ok(personalGate.includes('data-wallet-status="LOADING"'));
  assert.ok(personalGate.includes('Đang kiểm tra quyền sử dụng ví'));
  assert.ok(!personalGate.includes('Chưa gửi hồ sơ'));
  assert.ok(!gate('Admin').includes('PRIVATE_BALANCE'));
  const form = render(React.createElement(Form, { personal: true, wallet: { availableBalance: 100000 }, history: [], onChanged() {} }));
  assert.ok(form.includes('duyệt CCCD không đồng nghĩa đã xác thực tài khoản ngân hàng'));
  const item = { id: 1, userId: 2, amount: 50000, status: 'PENDING', bankBin: '970422', requiresBankReview: true };
  const card = render(React.createElement(WithdrawalCard, { item, onChanged() {} }));
  assert.ok(card.includes('type="checkbox"') && card.includes('Cần kiểm tra ngân hàng riêng với CCCD'));
  const shop = render(React.createElement(WithdrawalCard, { item: { ...item, requiresBankReview: false }, onChanged() {} }));
  assert.ok(!shop.includes('type="checkbox"'));
  console.log('PASS personal wallet authority gate, withdrawal disclosure and separate admin bank review; SSR.');
} finally { await vite.close(); }
