import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import assert from 'node:assert/strict';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const load = async path => (await vite.ssrLoadModule(path)).default;
  const Layout = await load('/src/components/layout/ShopperDashboardLayout.jsx');
  const MainLayout = await load('/src/components/layout/MainLayout.jsx');
  const Gate = await load('/src/components/PassVerificationGate.jsx');
  const Page = await load('/src/pages/PassVerification.jsx');
  const Progress = await load('/src/components/PassVerificationProgress.jsx');
  const StatusScreen = await load('/src/components/VerificationStatusScreen.jsx');
  const WalletAccess = await load('/src/components/SellerWalletAccess.jsx');
  const store = await load('/src/store/useStore.js');
  const { PassVerificationContext: Context } = await vite.ssrLoadModule('/src/lib/passVerificationContext.js');
  const user = { id: 901001, role: 'CasualUser', fullname: 'B2 TEST' };
  store.getInitialState().currentUser = user;
  store.setState({ currentUser: user });
  const e = React.createElement;
  const render = (node, entry = '/pass-verification') => renderToString(e(MemoryRouter, { initialEntries: [entry] }, node));
  for (const status of ['NOT_SUBMITTED', 'PENDING', 'REJECTED', 'APPROVED', 'LOADING', 'ERROR']) {
    const resource = { status, data: ['LOADING', 'ERROR'].includes(status) ? null : { status, reviewNote: status === 'REJECTED' ? 'B2 TEST: replace blurry image' : null }, loading: status === 'LOADING', error: status === 'ERROR' ? 'B2 network error' : '', reload() {} };
    const html = render(e(Context.Provider, { value: resource }, e(Layout, { user }, e(Gate, null, e('p', null, 'PROTECTED_PASS_FORM')))));
    assert.equal(html.includes('aria-label="Xác thực cá nhân"'), status !== 'APPROVED', status);
    assert.equal(html.includes('PROTECTED_PASS_FORM'), status === 'APPROVED', status);
    if (status !== 'APPROVED') assert.ok(html.includes('XÁC THỰC') && html.includes('verification-status-art'));
    assert.ok(html.includes('<strong aria-current="page">Xác thực cá nhân</strong>'), 'breadcrumb even when approved entry is hidden');
    if (['LOADING', 'ERROR'].includes(status)) assert.ok(!html.includes('Cần xác minh CCCD trước khi PASS'));
    if (status === 'REJECTED') assert.ok(html.includes(resource.data.reviewNote));
    const page = render(e(Context.Provider, { value: resource }, e(Page)));
    assert.equal(page.includes('Họ tên theo CCCD'), ['NOT_SUBMITTED', 'REJECTED'].includes(status), status);
    assert.equal(page.includes('aria-label="Tiến trình xác thực"'), !['LOADING', 'ERROR'].includes(status), status);
    if (['NOT_SUBMITTED', 'REJECTED'].includes(status)) {
      assert.ok(page.includes('Ảnh CCCD mặt trước') && page.includes('Ảnh CCCD mặt sau'));
      assert.ok(page.includes('Tôi cam đoan thông tin và ảnh cung cấp là chính xác.'));
      assert.match(page, /type="submit"[^>]*disabled/);
    }
    if (status === 'REJECTED') assert.ok(page.includes('Góp ý từ admin') && page.includes(resource.data.reviewNote) && page.includes('Gửi lại hồ sơ'));
    if (status === 'PENDING') assert.ok(page.includes('Kiểm tra kết quả'));
    for (const role of ['Shopper', 'Admin', null]) {
      const other = render(e(Context.Provider, { value: resource }, e(Layout, { user: role ? { ...user, role } : null }, 'TEST')));
      assert.ok(!other.includes('class="denim-verification-navigation"'));
    }
  }
  const route = render(e(Routes, null, e(Route, { element: e(MainLayout) }, e(Route, { path: '/pass-verification', element: e(Page) }))));
  assert.ok(route.includes('class="shopper-denim"'));
  assert.ok(route.includes('Đang kiểm tra trạng thái xác thực'));
  assert.ok(!route.includes('Chưa gửi hồ sơ'));
  assert.equal(render(e(Progress, { status: 'constructor' })), '');
  const approved = { status: 'APPROVED', loading: false, data: { status: 'APPROVED' }, reload() {} };
  const wallet = render(e(Context.Provider, { value: approved }, e(WalletAccess, { user }, e('p', null, 'PROTECTED_WALLET_CONTENT'))));
  assert.ok(!wallet.includes('PROTECTED_WALLET_CONTENT'));
  assert.ok(wallet.includes('data-wallet-status="LOADING"'));
  assert.ok(wallet.includes('Đã xác thực'));
  for (const walletStatus of ['LOADING', 'ERROR', 'DENIED']) {
    const html = render(e(StatusScreen, { kind: 'wallet', verification: approved, walletStatus, onRefreshWallet() {} }));
    assert.ok(html.includes(`data-wallet-status="${walletStatus}"`));
    assert.ok(html.includes('Đã xác thực'));
    assert.ok(!html.includes('Chưa gửi hồ sơ'));
  }
  console.log('PASS: six verification states; approved-only sidebar hiding and PASS access; rejection note; form eligibility; role isolation; private route uses denim layout with loading state.');
} finally { await vite.close(); }
