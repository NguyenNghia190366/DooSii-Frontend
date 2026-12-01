import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import assert from 'node:assert/strict';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const store = (await vite.ssrLoadModule('/src/store/useStore.js')).default;
  const Holds = (await vite.ssrLoadModule('/src/pages/HoldManagement.jsx')).default;
  const Checkout = (await vite.ssrLoadModule('/src/pages/Checkout.jsx')).default;
  const ProductDetail = (await vite.ssrLoadModule('/src/pages/ProductDetail.jsx')).default;
  const Dashboard = (await vite.ssrLoadModule('/src/pages/Dashboard.jsx')).default;
  const ApiCheckout = (await vite.ssrLoadModule('/src/pages/ApiCheckout.jsx')).default;
  const ApiOrders = (await vite.ssrLoadModule('/src/pages/ApiOrders.jsx')).default;
  const ApiChat = (await vite.ssrLoadModule('/src/pages/ApiChat.jsx')).default;
  const initial = store.getInitialState();
  function user(value) { initial.currentUser = value; store.setState({ currentUser: value }); }
  const render = (node, path = '/') => renderToString(React.createElement(MemoryRouter, { initialEntries: [path] }, node));
  const route = (path, element, entry) => render(React.createElement(Routes, null, React.createElement(Route, { path, element })), entry);
  const noLocalCheckout = html => {
    assert.ok(!/<form|<input|<textarea/.test(html), 'Retired commerce must have no form or payment input');
    for (const text of ['CVV', 'Số thẻ', 'Xác nhận giữ đồ', 'Thanh toán ngay']) assert.ok(!html.includes(text));
  };
  for (const actor of [null, { id: 1, role: 'CasualUser', fullname: 'Buyer' }, { id: 3, role: 'Shopper', fullname: 'Shop' }]) {
    user(actor);
    initial.checkoutProduct = { id: 1, source: 'backend', price: 1, name: 'Old local snapshot' };
    initial.holdRequests = [{ id: 'old', buyerId: actor?.id, status: 'Đang giữ' }];
    const holds = route('/holds', React.createElement(Holds), '/holds');
    const checkout = route('/checkout', React.createElement(Checkout), '/checkout');
    if (actor) assert.match(holds, /Giữ đồ tại shop/);
    assert.match(checkout, /Vui lòng chọn lại sản phẩm/);
    noLocalCheckout(holds); noLocalCheckout(checkout);
    assert.ok(!checkout.includes('Old local snapshot')); assert.ok(!checkout.includes('href="/checkout/1"'));
    assert.ok(!holds.includes('Đang giữ')); // The old local fixture is never displayed.
    if (actor) assert.ok(render(React.createElement(Dashboard)).includes('/holds'));
  }
  user(null);
  const local = route('/product/:id', React.createElement(ProductDetail), '/product/SHOP_PRODUCT_old');
  assert.match(local, /Sản phẩm local đã ngừng sử dụng/); assert.ok(!local.includes('Mua Ngay')); assert.ok(!local.includes('Đặt giữ đồ')); assert.ok(!local.includes('href="/checkout'));
  assert.match(local, /href="\/user-profile"/);
  user({ id: 1, role: 'CasualUser', fullname: 'Buyer' });
  assert.match(route('/checkout/:productId', React.createElement(ApiCheckout), '/checkout/42'), /Đặt hàng/);
  assert.match(route('/orders', React.createElement(ApiOrders), '/orders'), /Đơn hàng/);
  assert.match(route('/chat', React.createElement(ApiChat), '/chat'), /Tin nhắn/);
  console.log('PASS: local commerce stays retired; B5 pickup uses the API instead of old holds, and API checkout/orders/chat remain available.');
} finally { await vite.close(); }
