import test from 'node:test';
import assert from 'node:assert/strict';
import { adminPage, isAdminPath } from './adminNavigation.js';

test('admin detail URLs preserve parent navigation and show a specific breadcrumb', () => {
  for (const [path, label] of [['shop-applications', 'Chi tiết hồ sơ'], ['shop-relocations', 'Chi tiết yêu cầu'], ['disputes', 'Khiếu nại đơn']]) {
    const result = adminPage(`/admin/${path}/23/`);
    assert.equal(result.activePath, `/admin/${path}`);
    assert.equal(result.parent.path, result.activePath);
    assert.equal(result.title, `${label} #23`);
  }
});

test('admin matching respects complete segments and does not label unrelated role routes as admin', () => {
  for (const path of ['/orders/23', '/community/new', '/administrator', '/administer', '/user-profile']) {
    assert.equal(isAdminPath(path), false);
    assert.equal(adminPage(path), null);
  }
  assert.equal(adminPage('/dashboard').title, 'Tổng quan');
  assert.equal(adminPage('/admin/bank-transfers').title, 'Hoàn tiền và lệnh chi');
  assert.equal(adminPage('/admin/payment-reviews/').title, 'Đối soát thanh toán');
  assert.equal(adminPage('/admin/shop-applications-archive/23').activePath, null);
  assert.equal(adminPage('/admin/future-page').title, 'Quản trị hệ thống');
});
