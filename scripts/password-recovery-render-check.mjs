import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import assert from 'node:assert/strict';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const store = (await vite.ssrLoadModule('/src/store/useStore.js')).default;
  const Login = (await vite.ssrLoadModule('/src/pages/Login.jsx')).default;
  const Forgot = (await vite.ssrLoadModule('/src/pages/ForgotPassword.jsx')).default;
  const initial = store.getInitialState(); initial.currentUser = null; store.setState({ currentUser: null });
  const render = (component, path) => renderToString(React.createElement(MemoryRouter, { initialEntries: [path] }, React.createElement(component)));
  assert.match(render(Login, '/login'), /href="\/forgot-password"/);
  const html = render(Forgot, '/forgot-password');
  assert.match(html, /Khôi phục mật khẩu/); assert.match(html, /type="email"/); assert.match(html, /Gửi mã OTP/);
  assert.match(html, /href="\/login"/); assert.ok(!html.includes('type="password"'));
  console.log('PASS: forgot-password login entry, initial email form, and return link render.');
} finally { await vite.close(); }
