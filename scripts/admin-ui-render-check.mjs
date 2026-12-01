import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { default: MainLayout } = await vite.ssrLoadModule('/src/components/layout/MainLayout.jsx');
  const { default: store } = await vite.ssrLoadModule('/src/store/useStore.js');
  const UI = await vite.ssrLoadModule('/src/components/admin/AdminUI.jsx');
  const e = React.createElement;
  const render = (node, path = '/admin/shop-applications') => renderToStaticMarkup(e(MemoryRouter, { initialEntries: [path] }, node));
  function actor(role) { const user = role ? { id: 902001, role, fullname: 'ADMIN UI TEST' } : null; store.getInitialState().currentUser = user; store.setState({ currentUser: user }); }
  const source = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const routes = [...source.matchAll(/path="(admin\/[^"]+)"/g)].map(match => `/${match[1].replace(/:[\w]+/g, '23')}`);
  assert.equal(routes.length, 14);
  actor('Admin');
  for (const path of routes) {
    const html = render(e(Routes, null, e(Route, { element: e(MainLayout) }, e(Route, { path: '*', element: e('p', null, 'ADMIN_ROUTE_CONTENT') }))), path);
    assert.ok(html.includes('shopper-denim admin-workspace') && html.includes('ADMIN_ROUTE_CONTENT'), path);
    assert.ok(html.includes('aria-label="Menu quản trị"'), path);
    for (const section of ['seller-verifications', 'bank-transfers', 'payment-reviews']) assert.ok(html.includes(`href="/admin/${section}"`));
    const active = [...html.matchAll(/<a[^>]+aria-current="page"/g)];
    assert.equal(active.length, 1, `exactly one active menu item: ${path}`);
    if (path.endsWith('/23')) {
      assert.match(html, /<strong aria-current="page">[^<]+#23<\/strong>/);
      const parent = path.slice(0, -3);
      assert.ok(html.includes(`href="${parent}"`));
    }
  }
  const dashboard = render(e(MainLayout), '/dashboard#metrics');
  assert.ok([...dashboard.matchAll(/<a\b[^>]*>/g)].some(([tag]) => tag.includes('href="/dashboard"') && tag.includes('aria-current="page"')));
  for (const role of ['Shopper', 'CasualUser', null]) {
    actor(role);
    const html = render(e(MainLayout));
    assert.ok(!html.includes('admin-workspace') && !html.includes('aria-label="Menu quản trị"'));
  }
  const loading = render(e(UI.AdminResourceState, { resource: { loading: true, error: 'OLD ERROR' }, empty: true }));
  assert.ok(loading.includes('role="status"') && !loading.includes('OLD ERROR') && !loading.includes('Chưa có dữ liệu'));
  const error = render(e(UI.AdminResourceState, { resource: { loading: false, error: 'NETWORK', reload() {} }, empty: true }));
  assert.ok(error.includes('role="alert"') && error.includes('Thử lại') && !error.includes('Chưa có dữ liệu'));
  assert.equal(render(e(UI.AdminResourceState, { resource: { loading: false, error: '' } })), '');
  assert.match(render(e(UI.AdminResourceState, { resource: {}, empty: true })), /Chưa có dữ liệu/);
  const table = render(e(UI.AdminTable, { caption: 'Hồ sơ thử' }, e('tbody', null, e('tr', null, e('td', null, 'DATA')))));
  assert.ok(table.includes('role="region"') && table.includes('tabindex="0"') && table.includes('<caption'));
  const pagination = render(e(UI.AdminPagination, { page: 1, totalPages: 2, onPageChange() {} }));
  assert.match(pagination, /disabled=""[^>]*>.*?Trang trước/);
  assert.ok(!render(e(UI.AdminPagination, { page: 1, totalPages: 2, onPageChange() {} })).includes('Trang đầu'));
  assert.match(render(e(UI.AdminButton, { busy: true }, 'SUBMIT')), /type="button"[^>]*disabled=""/);
  console.log(`PASS: ${routes.length} admin routes use denim shell; details/active menus; role isolation; resource precedence, accessible tables and pagination.`);
} finally { await vite.close(); }
