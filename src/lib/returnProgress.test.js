import test from 'node:test';
import assert from 'node:assert/strict';
import { returnActions, returnEventLabels, returnNextStep } from './returnProgress.js';

test('return guidance describes the action needed for each participant', () => {
  assert.match(returnNextStep('APPROVED', 'buyer'), /phí trả hàng/);
  assert.match(returnNextStep('RETURN_SHIPPED', 'seller'), /chỉ xác nhận/i);
  assert.match(returnNextStep('REFUND_PENDING', 'buyer'), /Kiểm tra tiền/);
  assert.match(returnNextStep('ADMIN_REVIEW', 'admin'), /bằng chứng/);
  assert.match(returnNextStep('UNKNOWN', 'buyer'), /lịch sử/);
});

test('refund history distinguishes buyer confirmation from admin decision', () => {
  assert.match(returnEventLabels['confirm-refund'], /Người mua/);
  assert.match(returnEventLabels['admin-confirm-refund'], /Admin/);
});

test('only the correct party sees each action and admin cannot reject shipped goods', () => {
  const keys = (role, status, extra = {}) => returnActions({ role, request: { status, ...extra } }).map(([key]) => key);
  assert.deepEqual(keys('buyer', 'REQUESTED'), ['escalate']);
  assert.deepEqual(keys('seller', 'REQUESTED'), ['approve', 'reject', 'escalate']);
  assert.deepEqual(keys('buyer', 'REFUND_PENDING'), ['confirm-refund', 'escalate']);
  assert.deepEqual(keys('seller', 'REFUND_PENDING'), ['escalate']);
  assert.deepEqual(keys('admin', 'ADMIN_REVIEW', { returnTrackingCode: 'TEST' }), ['admin-resume']);
  assert.deepEqual(keys('other', 'REQUESTED'), []);
  assert.deepEqual(returnActions({ role: 'buyer', request: null, canCreate: false }), []);
});

test('seller inspects returned item before refund and can reopen after keeping it', () => {
  const keys = request => returnActions({ role: 'seller', request }).map(([key]) => key);
  assert.ok(keys({ status: 'RETURN_RECEIVED', returnedAt: '2026-10-30' }).includes('inspect'));
  assert.ok(!keys({ status: 'RETURN_RECEIVED', returnedAt: '2026-10-30' }).includes('refund-proof'));
  assert.ok(keys({ status: 'RETURN_RECEIVED', returnedAt: '2026-10-30', inspectionNote: 'Tốt' }).includes('refund-proof'));
  assert.deepEqual(keys({ status: 'REFUND_COMPLETED', inspectionNote: 'Tốt' }), ['keep', 'relist']);
  assert.deepEqual(keys({ status: 'REFUND_COMPLETED', inspectionNote: 'Tốt', restockDecision: 'KEPT' }), ['relist']);
  assert.deepEqual(keys({ status: 'REFUND_COMPLETED', inspectionNote: 'Tốt', restockDecision: 'RELISTED' }), []);
});

test('online return requires inspection and admin approval instead of COD proof', () => {
  const keys = (role, request) => returnActions({ role, request: { isOnline: true, ...request } }).map(([key]) => key);
  assert.deepEqual(keys('seller', { status: 'RETURN_RECEIVED', returnedAt: 'today' }), ['inspect', 'escalate']);
  assert.deepEqual(keys('seller', { status: 'RETURN_RECEIVED', returnedAt: 'today', inspectionNote: 'Checked' }), ['request-refund', 'escalate']);
  assert.ok(!keys('buyer', { status: 'REFUND_PENDING', returnedAt: 'today', inspectionNote: 'Checked' }).includes('confirm-refund'));
  assert.ok(!keys('admin', { status: 'ADMIN_REVIEW', returnTrackingCode: 'TRACK' }).includes('admin-reject'));
  assert.ok(!keys('admin', { status: 'ADMIN_REVIEW', returnedAt: 'today', returnTrackingCode: 'TRACK' }).includes('admin-refund'));
  assert.ok(keys('admin', { status: 'ADMIN_REVIEW', returnedAt: 'today', returnTrackingCode: 'TRACK', inspectionNote: 'Checked' }).includes('admin-refund'));
});

test('online refund status follows bank reconciliation, never a buyer assertion', () => {
  const r = { isOnline: true, status: 'REFUND_PENDING', returnedAt: 'today', inspectionNote: 'Checked' };
  assert.deepEqual(returnActions({ request: r, role: 'buyer' }).map(([key]) => key), ['sync-refund']);
  assert.deepEqual(returnActions({ request: r, role: 'other' }), []);
  assert.match(returnNextStep('REFUND_PENDING', 'buyer', true), /ngân hàng thành công/);
  assert.ok(returnActions({ request: { ...r, status: 'REFUND_COMPLETED' }, role: 'seller' }).some(([key]) => key === 'relist'));
});
