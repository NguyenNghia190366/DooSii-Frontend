import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { default: Page } = await vite.ssrLoadModule('/src/pages/AdminPaymentReviews.jsx');
  const { default: store } = await vite.ssrLoadModule('/src/store/useStore.js');
  const snapshot = store.getInitialState();
  const initial = snapshot.currentUser;
  try {
    snapshot.currentUser = { id: 'fixture-admin', role: 'Admin' };
    store.setState({ currentUser: snapshot.currentUser });
    const html = renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/admin/payment-reviews?status=resolved'] }, React.createElement(Page)));
    assert.match(html, /Đối soát thanh toán online/);
    assert.match(html, /Đã ghi nhận hoàn tiền/);
    assert.match(html, /quyết định hoàn và kết quả chuyển tiền ngân hàng là hai bước riêng/);
    assert.doesNotMatch(html, /fixture-refund|fixture-account/);
    snapshot.currentUser = { id: 'fixture-buyer', role: 'CasualUser' };
    store.setState({ currentUser: snapshot.currentUser });
    const forbidden = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(Page)));
    assert.doesNotMatch(forbidden, /Đối soát thanh toán online/);
    console.log('PASS: admin payment review filters, financial explanation and role guard render.');
  } finally { snapshot.currentUser = initial; store.setState({ currentUser: initial }); }
} finally { await vite.close(); }
