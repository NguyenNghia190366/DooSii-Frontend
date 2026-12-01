import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import assert from 'node:assert/strict';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const store = (await vite.ssrLoadModule('/src/store/useStore.js')).default;
  const Form = (await vite.ssrLoadModule('/src/pages/ApiCommunityPostForm.jsx')).default;
  const Shops = (await vite.ssrLoadModule('/src/components/ShopSpotPosts.jsx')).default;
  const { default: Media, CommunityPostContent: Content } = await vite.ssrLoadModule('/src/components/CommunityPostMedia.jsx');
  const initial = store.getInitialState();
  function user(value) { initial.currentUser = value; store.setState({ currentUser: value }); }
  const render = (node, entry = '/community/new') => renderToString(React.createElement(MemoryRouter, { initialEntries: [entry] }, node));
  user({ id: 1, role: 'CasualUser' });
  const pass = render(React.createElement(Form));
  assert.ok(pass.includes('Đang kiểm tra trạng thái xác thực'));
  assert.ok(!pass.includes('Cần xác minh CCCD trước khi PASS'));
  assert.ok(!pass.includes('Chọn shop / sản phẩm')); assert.ok(!pass.includes('Giá cọc')); assert.ok(!pass.includes('Vĩ độ'));
  const other = render(React.createElement(Form), '/community/new?type=other');
  assert.ok(other.includes('Có thể đăng chỉ có chữ')); assert.ok(!other.includes('Tên sản phẩm'));
  assert.ok(!other.includes('>Pass đồ<') && !other.includes('>Chia sẻ khác<'));
  assert.ok(!other.includes('href="/community"'));
  assert.ok(other.includes('community-post-editor') && other.includes('data-post-type="OTHER"'));
  assert.ok(other.includes('aria-label="Chọn ảnh và video"') && other.includes('multiple=""'));
  const fromShop = render(React.createElement(Form), '/community/new?type=other&storeId=9');
  assert.ok(fromShop.includes('href="/shop/9?tab=spot"') && fromShop.includes('Về shop'));
  user({ id: 2, role: 'Shopper' });
  const shopper = render(React.createElement(Form), '/community/new?type=pass');
  assert.ok(!shopper.includes('Tên sản phẩm')); assert.ok(!shopper.includes('>Pass đồ<'));
  assert.ok(render(React.createElement(Shops, { shopId: 9, ownerId: 2 }), '/shop/9?tab=spot').includes('Chia sẻ về shop'));
  assert.ok(!render(React.createElement(Shops, { shopId: 9, ownerId: 3 }), '/shop/9?tab=spot').includes('Chia sẻ về shop'));
  user({ id: 3, role: 'Banned' }); assert.ok(!render(React.createElement(Shops, { shopId: 9 })).includes('Chia sẻ về shop'));
  const post = { id: 1, title: 'Mục đích bài', content: 'Nội dung bài', postType: 'PASS', author: { fullName: 'An' }, tags: ['basic'], status: 'ACTIVE', saleStatus: 'SOLD', price: 123456.5, size: 'M', conditionPercent: 90, passInfo: { productName: 'Tên áo riêng', productDescription: 'Mô tả sản phẩm riêng', defects: 'Không có', measurements: [{ name: 'Vai', value: 44, unit: 'cm' }] }, media: [{ id: 7, mediaType: 'VIDEO', sourceUrl: '/clip.mp4', caption: 'Chú thích video' }] };
  const content = render(React.createElement(Content, { post, detail: true }));
  for (const label of ['Mục đích bài', 'Tên áo riêng', 'Mô tả sản phẩm riêng', 'Đã bán', '44', 'Không có']) assert.ok(content.includes(label), label);
  assert.match(render(React.createElement(Media, { post })), /<video[^>]+controls/);
  console.log('PASS: SSR roles, PASS/OTHER fields, media controls, measurements, shop ownership and independent sale status.');
} finally { await vite.close(); }
