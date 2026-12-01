import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { default: Analytics, AnalyticsReport } = await vite.ssrLoadModule('/src/pages/AdminAnalytics.jsx');
  const { default: Disputes, AdminDisputeDetail, DisputeQueueCard } = await vite.ssrLoadModule('/src/pages/AdminDisputes.jsx');
  const { default: Returns } = await vite.ssrLoadModule('/src/pages/AdminReturns.jsx');
  const { default: Reports, ReportCard } = await vite.ssrLoadModule('/src/pages/AdminCommunityReports.jsx');
  const { default: store } = await vite.ssrLoadModule('/src/store/useStore.js');
  const { money } = await vite.ssrLoadModule('/src/lib/orderAdapter.js');
  const e = React.createElement;
  const actor = role => { const user = role ? { id: 905001, role } : null; store.getInitialState().currentUser = user; store.setState({ currentUser: user }); };
  const render = (node, path = '/admin/disputes/21') => renderToStaticMarkup(e(MemoryRouter, { initialEntries: [path] }, node));
  const detail = () => e(Routes, null, e(Route, { path: '/admin/disputes/:orderId', element: e(AdminDisputeDetail) }));
  for (const role of [null, 'CasualUser', 'Shopper']) {
    actor(role);
    for (const Page of [Analytics, Disputes, Returns, Reports]) assert.equal(render(e(Page)), '');
    assert.equal(render(detail()), '');
  }
  actor('Admin');
  for (const Page of [Analytics, Disputes, Returns, Reports]) {
    const html = render(e(Page));
    assert.match(html, /<h1/);
    assert.match(html, /Đang tải dữ liệu/);
    assert.doesNotMatch(html, /Không có yêu cầu đang chờ|Không có báo cáo trên trang này|Không có khiếu nại trên trang này/);
  }
  const invalid = render(detail(), '/admin/disputes/0');
  assert.match(invalid, /Mã đơn không hợp lệ/);
  assert.doesNotMatch(invalid, /<form/);
  for (const status of ['PENDING_REVIEW', 'REFUNDED_BUYER', 'RELEASED_SELLER']) {
    const html = render(e(DisputeQueueCard, { dispute: { id: 31, orderId: 21, status, reason: 'SYNTHETIC REASON', raisedByUserName: 'TEST', createdAt: '2026-11-23T00:00:00Z' } }));
    assert.match(html, /href="\/admin\/disputes\/21"/);
    assert.ok(html.includes('SYNTHETIC REASON'));
  }
  const report = { id: 41, postId: 51, postType: 'OTHER', status: 'ACTION_TAKEN', post: { title: 'SYNTHETIC POST', status: 'HIDDEN' }, reporter: { fullName: 'TEST' }, description: 'SYNTHETIC DESCRIPTION', reason: 'OTHER', adminNote: 'TEST REVIEW NOTE', reviewedBy: { fullName: 'TEST ADMIN' } };
  const reviewed = render(e(ReportCard, { report, onResolved() {} }));
  assert.ok(reviewed.includes('TEST REVIEW NOTE') && reviewed.includes('TEST ADMIN'));
  assert.ok(!reviewed.includes('Mở bài công khai'));
  assert.ok(render(e(ReportCard, { report: { ...report, post: { ...report.post, status: 'ACTIVE' } }, onResolved() {} })).includes('href="/community/posts/51"'));
  const data = { totalGmv: 210000, totalPaidAmount: 250000, platformEscrowRevenue: 5000, escrowHoldingBalance: 0, pendingWithdrawalAmount: 10000, totalOrders: 4, completedOrders: 1, disputedOrders: 1, pendingDisputes: 1, pendingWithdrawalCount: 1, totalVerifiedSellers: 2, totalCustomers: 9, totalActiveStores: 2, generatedAt: '2026-11-23T00:00:00Z', orderStatusCounts: [{ status: 'COMPLETED_RELEASED', count: 1 }, { status: 'FUTURE_STATE', count: 3 }] };
  const analytics = render(e(AnalyticsReport, { data }));
  for (const amount of [210000, 250000, 5000, 0, 10000]) assert.ok(analytics.includes(money(amount)));
  assert.ok(analytics.includes('FUTURE_STATE: 3 trên 4 đơn'));
  const empty = { ...data, totalOrders: 0, orderStatusCounts: [] };
  const emptyHtml = render(e(AnalyticsReport, { data: empty }));
  assert.ok(emptyHtml.includes('Chưa có đơn hàng.') && !emptyHtml.includes('NaN') && !emptyHtml.includes('role="img"'));
  console.log('PASS: five operational routes isolate roles; loading differs from empty; invalid order ID; dispute links; hidden-post visibility; reviewed notes; independent money, zero and unknown/empty distribution.');
} finally { await vite.close(); }
