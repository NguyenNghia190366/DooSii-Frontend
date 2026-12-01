import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptAnalytics, analyticsStatusRows } from './adminAnalytics.js';
import { adminApi } from '../api/adminApi.js';
import { axiosClient } from '../api/axiosClient.js';
import { tokenStorage } from '../api/tokenStorage.js';
const data = () => ({ totalGmv: 200000, totalPaidAmount: 225000, platformEscrowRevenue: 5000, escrowHoldingBalance: 75000, pendingWithdrawalAmount: 50000, totalOrders: 4, completedOrders: 1, disputedOrders: 1, pendingDisputes: 0, pendingWithdrawalCount: 1, totalVerifiedSellers: 2, totalCustomers: 3, totalActiveStores: 1, generatedAt: '2026-10-15T12:00:00Z', orderStatusCounts: [{status:'COMPLETED_RELEASED',count:1},{status:'PENDING_PAYMENT',count:2},{status:'FUTURE_STATE',count:1}] });
test('analytics keeps independently calculated server money and counts without inventing missing metrics', () => {
 const source=data();assert.equal(adaptAnalytics(source),source);assert.equal(source.platformEscrowRevenue,5000);
 for(const key of ['totalGmv','totalOrders','generatedAt','orderStatusCounts']){const invalid=data();delete invalid[key];assert.throws(()=>adaptAnalytics(invalid));}
 for(const patch of [{totalGmv:NaN},{totalPaidAmount:-1},{totalOrders:4.5},{pendingDisputes:null},{generatedAt:'bad'},{orderStatusCounts:[{status:'PENDING_PAYMENT',count:1}]}]) assert.throws(()=>adaptAnalytics({...data(),...patch}));
 assert.throws(()=>adaptAnalytics({...data(),orderStatusCounts:[{status:'X',count:2},{status:'X',count:2}]}));
});
test('status distribution retains unknown states, fills known zero counts and supports an empty database',()=>{
 const rows=analyticsStatusRows(adaptAnalytics(data()));assert.equal(rows.find(r=>r.status==='FUTURE_STATE').percent,25);assert.equal(rows.find(r=>r.status==='PENDING_PAYMENT').percent,50);assert.equal(rows.find(r=>r.status==='REFUNDED').count,0);assert.equal(rows.reduce((sum,r)=>sum+r.count,0),4);
 const empty=Object.fromEntries(Object.entries(data()).map(([key,value])=>[key,typeof value==='number'?0:value]));empty.orderStatusCounts=[];assert.doesNotThrow(()=>adaptAnalytics(empty));assert.ok(analyticsStatusRows(empty).every(r=>r.count===0&&r.percent===0));
});
test('admin analytics GET uses private cancellable Axios request and propagates API failures',async()=>{
 const original=axiosClient.defaults.adapter,calls=[],signal=new AbortController().signal;
 axiosClient.defaults.adapter=async config=>{calls.push(config);return {status:200,headers:{},config,data:{success:true,data:data()}};};
 try{assert.deepEqual(await adminApi.analytics(signal),data());assert.equal(calls[0].url,'/admin/analytics');assert.equal(calls[0].method,'get');assert.equal(calls[0].signal,signal);assert.ok(!calls[0].publicRequest);assert.equal(calls[0].sessionEpoch,tokenStorage.epoch());
 const controller=new AbortController();controller.abort();await assert.rejects(adminApi.analytics(controller.signal));assert.equal(calls.length,1);
 axiosClient.defaults.adapter=async config=>({status:200,headers:{},config,data:{success:false,message:'Không tải được thống kê'}});await assert.rejects(adminApi.analytics(signal),/Không tải được thống kê/);
 }finally{axiosClient.defaults.adapter=original;}
});

