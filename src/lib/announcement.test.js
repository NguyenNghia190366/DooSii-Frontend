import test from 'node:test';
import assert from 'node:assert/strict';
import { eventPayload, bannerUrl, eventStatus } from './announcement.js';
import { announcementApi } from '../api/announcementApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';
const key = 'd5260c49-558c-4a61-9991-b7d94ab283c7';
const values = { title: ' Khui áo khoác ', description: ' Hàng mới ', eventTime: '2030-01-01T09:00:00+07:00', bannerUrl: '' };
test('event payload converts chosen time to UTC and posts only reviewed shop/fee/fields', () => {
  assert.deepEqual(eventPayload(values, 7, 50000, key, 0), { storeId: 7, title: 'Khui áo khoác', description: 'Hàng mới', eventTime: '2030-01-01T02:00:00.000Z', bannerUrl: null, expectedFee: 50000, paymentMethod: 'WALLET', clientRequestId: key });
  for (const patch of [{ title: ' ' }, { eventTime: 'bad' }, { eventTime: '2000-01-01' }, { description: 'a'.repeat(1001) }]) assert.throws(() => eventPayload({ ...values, ...patch }, 7, 50000, key));
  assert.throws(() => eventPayload(values, 0, 50000, key, 0)); assert.throws(() => eventPayload(values, 7, 0, key, 0)); assert.throws(() => eventPayload(values, 7, 50000, 'bad', 0));
});
test('banner evidence accepts optional HTTPS and rejects unsafe URLs', () => {
  assert.equal(bannerUrl(' '), null); assert.equal(bannerUrl(' https://example.com/a.jpg '), 'https://example.com/a.jpg');
  for (const url of ['javascript:alert(1)', 'http://example.com/a', 'https://user:pass@example.com/a', 'data:image/png,abc', 'https://example.com/'+'a'.repeat(500)]) assert.throws(() => bannerUrl(url));
});
test('event status distinguishes scheduled, elapsed, cancelled and unpaid events', () => {
  assert.equal(eventStatus({status:'PAID_ACTIVE',eventTime:'2030-01-01T02:00:00Z'},0),'Sắp diễn ra');
  assert.equal(eventStatus({status:'PAID_ACTIVE',eventTime:'2000-01-01T02:00:00Z'}),'Đã đến giờ diễn ra');
  assert.equal(eventStatus({status:'CANCELLED'}),'Đã hủy'); assert.equal(eventStatus({status:'PENDING_PAYMENT'}),'Chờ thanh toán');
});
test('announcement Axios public discovery stays anonymous while writes/history use private session', async () => {
 const original=axiosClient.defaults.adapter,calls=[],signal=new AbortController().signal,epoch=tokenStorage.epoch();
 axiosClient.defaults.adapter=async config=>{calls.push(config);return {status:200,headers:{},config,data:{success:true,data:[]}};};
 try {
  await announcementApi.upcoming(7,signal); await announcementApi.mine(signal); await announcementApi.options(signal); await announcementApi.create(eventPayload(values,7,50000,key,0),{sessionEpoch:epoch});
  assert.deepEqual(calls.map(c=>[c.method,c.url]),[['get','/announcements/upcoming'],['get','/seller/announcements'],['get','/seller/announcements/options'],['post','/seller/announcements']]);
  assert.equal(calls[0].publicRequest,true);assert.equal(calls[0].params.storeId,7);assert.equal(calls[0].signal,signal);
  assert.ok(calls.slice(1).every(c=>!c.publicRequest&&c.sessionEpoch===epoch));assert.equal(JSON.parse(calls[3].data).clientRequestId,key);
  await assert.rejects(announcementApi.create({}, {sessionEpoch:epoch-1}),/Phiên đăng nhập/);assert.equal(calls.length,4);
 } finally {axiosClient.defaults.adapter=original;}
});
