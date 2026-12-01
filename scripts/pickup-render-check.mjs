import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import assert from 'node:assert/strict';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { PickupDetailBody } = await vite.ssrLoadModule('/src/pages/HoldManagement.jsx');
  const { adaptPickup } = await vite.ssrLoadModule('/src/lib/pickup.js');
  const render = (row, user) => renderToString(React.createElement(MemoryRouter, null, React.createElement(PickupDetailBody, { initial: row, user, epoch: 0, reload() {} })));
  const row = adaptPickup({ id: 1, buyerId: 2, sellerId: 3, storeId: 4, productId: 5, productTitle: 'Áo snapshot', price: 250000,
    version: 'AAAAAAAAAAE=', status: 'ACCEPTED', serverTime: new Date().toISOString(), scheduledAt: new Date(Date.now() + 3600000).toISOString(), expiresAt: new Date(Date.now() + 5400000).toISOString(),
    contactName: 'QA', contactPhone: '0900000000', storeAddress: 'Snapshot address', storeLatitude: 0, storeLongitude: 0 });
  const buyer = { id: 2, role: 'CasualUser' }, seller = { id: 3, role: 'Shopper' };
  assert.match(render(row, buyer), /Xem mã nhận/); assert.ok(!render(row, seller).includes('Xem mã nhận'));
  assert.match(render(row, seller), /Kiểm tra mã nhận/); assert.ok(!render(row, seller).includes('Xác nhận đã thu đủ tiền và giao món')); assert.ok(!render(row, buyer).includes('Xác nhận đã thu đủ tiền và giao món'));
  assert.match(render(row, buyer), /Snapshot address/); assert.match(render(row, buyer), /google.com\/maps\/dir/);
  assert.ok(!render({ ...row, storeLocationChanged: true }, seller).includes('Xác nhận đã thu đủ tiền và giao món'));
  for (const status of ['CANCELLED', 'REJECTED', 'EXPIRED', 'COMPLETED']) {
    assert.ok(!render({ ...row, status }, seller).includes('Xác nhận đã thu đủ tiền và giao món')); assert.ok(!render({ ...row, status }, buyer).includes('Xem mã nhận'));
    const history = render({ ...row, status, storeLocationChanged: true }, buyer);
    assert.match(history, /Địa chỉ trên được lưu theo lượt giữ này/);
    assert.ok(!history.includes('hủy và tạo lượt giữ mới'));
  }
  assert.ok(!render(row, { id: 9, role: 'Shopper' }).includes('Hủy lượt giữ'));
  const { PickupAgreement } = await vite.ssrLoadModule('/src/pages/CreatePickup.jsx');
  const agreement = { price: 102500, depositRequired: true, depositAmount: 20500, amountAtStore: 82000 };
  const preview = renderToString(React.createElement(PickupAgreement, { quote: agreement }));
  for (const amount of ['102.500', '20.500', '82.000']) assert.ok(preview.includes(amount));
  assert.match(preview, /15 phút thanh toán cọc/); assert.match(preview, /không phạt mất cọc/);
  const depositRow = { ...row, ...agreement, status: 'PENDING', responseDeadline: new Date(Date.now()+3600000).toISOString() };
  const depositDetail = render(depositRow, seller);
  assert.match(depositDetail, /BE xác nhận đủ cọc/);
  assert.ok(!depositDetail.includes('Xác nhận đã thu đủ tiền và giao món')); assert.ok(!depositDetail.includes('Không thu cọc'));
  const paidDeposit = { ...depositRow, status: 'ACCEPTED', depositCollectionAvailable: true, depositStatus: 'HOLDING', depositReviewRequired: false };
  assert.match(render(paidDeposit, buyer), /Xem mã nhận/);
  assert.match(render(paidDeposit, seller), /Kiểm tra mã nhận/);
  const verifiedDeposit = { ...paidDeposit, pickupCodeVerifiedAt: new Date().toISOString(), pickupCodeVerifiedById: seller.id };
  assert.match(render(verifiedDeposit, seller), /Xác nhận đã thu đủ tiền và giao món/);
  assert.ok(!render(verifiedDeposit, buyer).includes('Xem mã nhận'));
  assert.match(render(verifiedDeposit, buyer), /Chưa xác nhận thu tiền và giao món/);
  assert.ok(!render({ ...paidDeposit, depositStatus: 'WAITING' }, buyer).includes('Xem mã nhận'));
  assert.ok(!render({ ...paidDeposit, depositReviewRequired: true }, seller).includes('Xác nhận đã thu đủ tiền và giao món'));
  const { BankTransferCard } = await vite.ssrLoadModule('/src/pages/AdminBankTransfers.jsx');
  const refund = renderToString(React.createElement(MemoryRouter, null, React.createElement(BankTransferCard, { item: { id: 8, sourceType: 'PICKUP_REFUND', pickupDepositPaymentId: 7, amount: 20500, status: 'PENDING_APPROVAL', events: [] }, enabled: false, onChanged() {} })));
  assert.match(refund, /Hoàn cọc · khoản thu #/); assert.ok(!refund.includes('Rút tiền #'));
  const { PickupRefundReceipt, DepositTimeline } = await vite.ssrLoadModule('/src/components/PickupDepositPayment.jsx');
  const pendingReceipt = { id: 7, amount: 20500, reference: 'fixture-ref', processingStatus: 'APPLIED', canRequestRefund: true, canEditDestination: true, transfer: { id: 8, status: 'NEEDS_CORRECTION', amount: 20500, bankBin: '970422', accountNumber: '****1234', accountHolder: 'FIXTURE', version: 'AAAAAAAAAAE=', events: [] } };
  const receiptHtml = receipt => renderToString(React.createElement(PickupRefundReceipt, { receipt, epoch: 0, onChanged() {} }));
  assert.match(receiptHtml(pendingReceipt), /Sửa tài khoản trước khi gửi chi/); assert.match(receiptHtml(pendingReceipt), /Admin yêu cầu sửa tài khoản/);
  const failedReceipt = receiptHtml({ ...pendingReceipt, canEditDestination: false, transfer: { ...pendingReceipt.transfer, status: 'FAILED' } });
  assert.match(failedReceipt, /không tạo yêu cầu hoặc mã chuyển tiền thứ hai/); assert.ok(!failedReceipt.includes('Gửi tài khoản nhận hoàn')); assert.ok(!failedReceipt.includes('Sửa tài khoản trước khi gửi chi'));
  const failedCard = renderToString(React.createElement(MemoryRouter, null, React.createElement(BankTransferCard, { item: { id: 8, sourceType: 'PICKUP_REFUND', pickupDepositPaymentId: 7, amount: 20500, status: 'FAILED', canReconcileFailed: true, events: [] }, enabled: true, onChanged() {} })));
  assert.match(failedCard, /Tra cứu lại cùng mã lệnh, không gửi chi mới/);
  const timeline = renderToString(React.createElement(DepositTimeline, { events: [{ id: 1, action: 'REFUND_APPROVED', createdAt: new Date().toISOString(), note: 'Chờ kết quả ngân hàng', amount: 20500 }] }));
  assert.match(timeline, /Admin duyệt chi, chưa chuyển tiền/);
  console.log('PASS: pickup handover, refund correction/failed reconciliation, audit labels, code privacy and legacy snapshots.');
} finally { await vite.close(); }
