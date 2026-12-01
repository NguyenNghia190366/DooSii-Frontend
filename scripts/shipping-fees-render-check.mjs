import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { ShopShippingEditor } = await vite.ssrLoadModule('/src/components/ShopShippingSettings.jsx');
  const { default: Checkout } = await vite.ssrLoadModule('/src/pages/ApiCheckout.jsx');
  const { default: ShippingForm } = await vite.ssrLoadModule('/src/components/OrderShippingForm.jsx');
  const shipping = renderToStaticMarkup(React.createElement(ShippingForm, { order: { shippingOptionCode: 'GHN', shippingOptionName: 'Giao Hàng Nhanh' }, busy: false, onSubmit() {} }));
  assert.match(shipping, /readOnly=""/i); assert.match(shipping, /Giao Hàng Nhanh/); assert.match(shipping, /Kiểm tra thông tin vận đơn/);
  const { default: store } = await vite.ssrLoadModule('/src/store/useStore.js');
  const settings = renderToStaticMarkup(React.createElement(ShopShippingEditor, { shopId: 1, data: { settings: { enabled: false, provinceCode: '01', sameProvinceFee: 0, otherProvinceFee: 35000 }, provinces: [{ code: '01', name: 'Hà Nội' }] }, onSaved() {} }));
  assert.match(settings, /Phí cùng tỉnh/); assert.match(settings, /Phí khác tỉnh/); assert.match(settings, /value="01" selected/); assert.match(settings, /value="0"/);
  const initial = store.getInitialState(), saved = initial.currentUser;
  try {
    initial.currentUser = { id: 1, role: 'CasualUser', fullname: 'TEST' }; store.setState({ currentUser: initial.currentUser });
    const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(Checkout)));
    assert.match(html, /Tỉnh\/thành nhận hàng/); assert.match(html, /<button disabled=""[^>]*>Đặt hàng và tiếp tục thanh toán/);
    assert.doesNotMatch(html, /30\.000/);
  } finally { initial.currentUser = saved; store.setState({ currentUser: saved }); }
  console.log('PASS shipping settings free fee/province selector and checkout pending quote disables purchase; SSR only.');
} finally { await vite.close(); }
