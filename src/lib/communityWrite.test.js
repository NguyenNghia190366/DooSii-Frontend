import test from 'node:test';
import assert from 'node:assert/strict';
import { communityPostForm, validateCommunityImages, communityCommentPayload, communityReturnPath, communityDraftSignature } from './communityWrite.js';
import { communityApi } from '../api/communityApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';
const requestId = 'c064c235-552a-46b8-a70c-e59fd4e4c435';
const photo = () => ({ key: 'front', file: new File(['png-test'], 'front.png', { type: 'image/png' }), mediaType: 'IMAGE', caption: 'Mặt trước' });
const pass = { title: ' Mình muốn pass đồ ', postDescription: ' Nội dung bài ', productName: ' Áo denim ', productDescription: ' Mô tả áo ', price: '100000.50', size: ' M ', conditionPercent: '0', tags: ['basic'], defectsMode: 'none', measurements: [{ name: 'Vai', unit: 'cm', value: '44' }] };
const options = { requestId, role: 'CasualUser' };
test('PASS shipping draft retains zero fees and sends sender configuration with the post', () => {
  const values = { ...pass, senderProvinceCode: '79', senderAddress: ' Sender ', sameProvinceFee: '0', otherProvinceFee: '40000' };
  const info = JSON.parse(communityPostForm('PASS', values, [photo()], options).get('payload')).passInfo;
  assert.equal(info.senderAddress, 'Sender'); assert.equal(info.sameProvinceFee, 0); assert.equal(info.otherProvinceFee, 40000);
  for (const patch of [{ sameProvinceFee: '-1' }, { otherProvinceFee: '1.5' }, { senderAddress: '' }, { senderProvinceCode: '' }]) assert.throws(() => communityPostForm('PASS', { ...values, ...patch }, [photo()], options), /phí ship/);
});
test('PASS multipart has separate product data and no client authority or legacy escrow/deposit fields', () => {
  const body = communityPostForm('PASS', { ...pass, authorId: 999, status: 'SOLD' }, [photo()], options);
  const r = JSON.parse(body.get('payload'));
  assert.equal(r.title, 'Mình muốn pass đồ'); assert.equal(r.postDescription, 'Nội dung bài'); assert.equal(r.passInfo.productName, 'Áo denim');
  assert.equal(r.passInfo.productDescription, 'Mô tả áo'); assert.equal(r.passInfo.defects, 'Không có'); assert.equal(r.passInfo.measurements[0].value, 44);
  assert.equal(r.clientRequestId, requestId); assert.equal(r.media[0].uploadKey, 'front'); assert.equal(body.get('front').name, 'front.png');
  assert.equal(r.media[0].storeId, null); assert.equal(r.media[0].productId, null);
  for (const key of ['authorId', 'status', 'saleStatus', 'allowEscrow', 'depositAmount']) assert.equal(key in r, false);
  assert.throws(() => communityPostForm('PASS', pass, [photo()], { ...options, role: 'Shopper' }), /CasualUser/);
  assert.throws(() => communityPostForm('PASS', pass, [{ ...photo(), store: { id: 1 } }], options), /không được gắn/);
});
test('OTHER supports text-only and mixed media; editing sends IDs/version and uploads only new files', () => {
  assert.equal(JSON.parse(communityPostForm('OTHER', pass, [], options).get('payload')).passInfo, null);
  const media = [{ id: 7, key: 'old', mediaType: 'VIDEO', store: { id: 9 }, product: { id: 2 } }, photo()];
  const body = communityPostForm('OTHER', pass, media, { version: 'AAAAAAAAAAE=', role: 'Shopper', ownedStoreIds: [9] });
  const r = JSON.parse(body.get('payload'));
  assert.equal(r.version, 'AAAAAAAAAAE='); assert.equal('clientRequestId' in r, false); assert.equal(r.media[0].id, 7); assert.equal(r.media[1].displayOrder, 1);
  assert.deepEqual([...body.keys()], ['payload', 'front']);
  assert.throws(() => communityPostForm('OTHER', pass, media, { ...options, role: 'Shopper', ownedStoreIds: [10] }), /của mình/);
  assert.throws(() => communityPostForm('OTHER', pass, [{ ...media[0], store: null, product: null, attachmentUnavailable: true }], options), /ngừng công khai/);
});
test('validate media limits, field precision and required PASS data before upload', () => {
  assert.equal(validateCommunityImages([]), '');
  for (const files of [Array.from({ length: 11 }, photo), [{ file: { name: 'fake.exe', type: 'image/png', size: 1 } }], [{ file: { name: 'x.png', type: 'image/png', size: 5242881 } }], Array.from({ length: 3 }, () => ({ id: 1, mediaType: 'VIDEO' }))]) assert.ok(validateCommunityImages(files));
  for (const patch of [{ price: '-1' }, { price: '1.001' }, { conditionPercent: '' }, { conditionPercent: 101 }, { size: '' }, { productName: '' }, { tags: [] }, { defectsMode: '' }, { defectsMode: 'has', defects: ' ' }, { measurements: [{ name: 'Vai', unit: 'cm', value: 0 }] }]) assert.throws(() => communityPostForm('PASS', { ...pass, ...patch }, [photo()], options));
  assert.throws(() => communityPostForm('PASS', pass, [], options), /ít nhất một ảnh/);
});
test('retry signature changes with content, media order and attachments; return paths are local', () => {
  const media = [photo()]; const original = communityDraftSignature('PASS', pass, media);
  assert.equal(communityDraftSignature('PASS', { ...pass }, [...media]), original);
  assert.notEqual(communityDraftSignature('PASS', { ...pass, title: 'Khác' }, media), original);
  assert.notEqual(communityDraftSignature('OTHER', pass, [{ ...media[0], store: { id: 5 } }]), communityDraftSignature('OTHER', pass, media));
  assert.deepEqual(communityCommentPayload(' Hi ', 2, requestId), { content: 'Hi', parentCommentId: 2, clientRequestId: requestId });
  for (const path of ['/community', '/community/new?type=other', '/community/posts/7#comments', '/community/posts/7/edit', '/community/posts/spot/7', '/admin/community-reports']) assert.equal(communityReturnPath(path), path);
  for (const bad of ['//evil.test', '/community/../login', '/community\\evil', '/community\n']) assert.equal(communityReturnPath(bad), null);
});
test('mutations use unified endpoints, versioned patches and session epochs', async () => {
  const original = axiosClient.defaults.adapter, calls = [], epoch = tokenStorage.epoch();
  axiosClient.defaults.adapter = async config => { calls.push(config); return { status: 200, config, data: { success: true, data: { id: 7, type: 'OTHER', media: [] } } }; };
  try {
    const config = { sessionEpoch: epoch };
    await communityApi.like('PASS', 7, true, config); await communityApi.like('OTHER', 7, false, config);
    await communityApi.comment('OTHER', 7, communityCommentPayload('Hi', null, requestId), config);
    await communityApi.deleteComment('OTHER', 7, 19, config); await communityApi.report('PASS', 7, { reason: 'SCAM' }, config);
    await communityApi.visibility(7, { visibilityStatus: 'HIDDEN', version: 'v' }, config); await communityApi.sale(7, { saleStatus: 'SOLD', version: 'v' }, config);
    await communityApi.resolveReport(3, { action: 'HIDE_POST' }, config);
    assert.deepEqual(calls.map(c => [c.method, c.url]), [['put', '/community/posts/7/reaction'], ['delete', '/community/posts/7/reaction'], ['post', '/community/posts/7/comments'], ['delete', '/community/posts/7/comments/19'], ['post', '/community/posts/7/reports'], ['patch', '/community/posts/7/visibility'], ['patch', '/community/posts/7/sale-status'], ['put', '/community/moderation/reports/3/resolve']]);
    tokenStorage.clear(); await assert.rejects(communityApi.like('PASS', 7, true, config), /Phiên đăng nhập/); assert.equal(calls.length, 8);
  } finally { axiosClient.defaults.adapter = original; }
});
