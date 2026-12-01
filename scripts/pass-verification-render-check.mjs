import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { default: Page } = await vite.ssrLoadModule('/src/pages/PassVerification.jsx');
  const { default: Admin, Review } = await vite.ssrLoadModule('/src/pages/ApiAdminPassVerifications.jsx');
  const { default: store } = await vite.ssrLoadModule('/src/store/useStore.js');
  const initial = store.getInitialState(), saved = initial.currentUser;
  const render = component => renderToStaticMarkup(React.createElement(MemoryRouter, null, component));
  try {
    initial.currentUser = { id: 1, role: 'CasualUser' }; store.setState({ currentUser: initial.currentUser });
    const page = render(React.createElement(Page));
    assert.match(page, /Xác thực cá nhân/);
    assert.match(page, /data-status="LOADING"/);
    assert.doesNotMatch(page, /Chưa gửi hồ sơ/);
    assert.equal(render(React.createElement(Admin)), '');
    initial.currentUser = { id: 2, role: 'Admin' }; store.setState({ currentUser: initial.currentUser });
    assert.match(render(React.createElement(Admin)), /Xác minh người PASS/);
    const html = render(React.createElement(Review, { item: { userId: 1, status: 'PENDING', fullName: 'SYNTHETIC', identityNumber: '000000000000' }, onSaved() {} }));
    assert.match(html, /<button\b(?=[^>]*disabled="")[^>]*>Duyệt hồ sơ/); assert.match(html, /CCCD mặt trước/); assert.match(html, /CCCD mặt sau/);
    assert.doesNotMatch(html, /res.cloudinary.com/);
  } finally { initial.currentUser = saved; store.setState({ currentUser: saved }); }
  console.log('PASS verification page/admin role guards, private document loading and approve disabled until image review; SSR only.');
} finally { await vite.close(); }
