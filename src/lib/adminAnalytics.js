import { orderStatusLabels, serverDate } from './orderAdapter.js';
const amounts = ['totalGmv', 'totalPaidAmount', 'platformEscrowRevenue', 'escrowHoldingBalance', 'pendingWithdrawalAmount'];
const counts = ['totalOrders', 'completedOrders', 'disputedOrders', 'pendingDisputes', 'pendingWithdrawalCount', 'totalVerifiedSellers', 'totalCustomers', 'totalActiveStores'];
export function adaptAnalytics(data) {
  const invalid = () => { throw new Error('Dữ liệu thống kê chưa đầy đủ hoặc không hợp lệ. Vui lòng tải lại hoặc cập nhật API.'); };
  if (!data || amounts.some(key => typeof data[key] !== 'number' || !Number.isFinite(data[key]) || data[key] < 0)
    || counts.some(key => !Number.isSafeInteger(data[key]) || data[key] < 0) || !serverDate(data.generatedAt) || !Array.isArray(data.orderStatusCounts)) invalid();
  const seen = new Set();
  for (const row of data.orderStatusCounts) {
    if (!row || typeof row.status !== 'string' || !row.status || seen.has(row.status) || !Number.isSafeInteger(row.count) || row.count < 0) invalid();
    seen.add(row.status);
  }
  if (data.orderStatusCounts.reduce((sum, row) => sum + row.count, 0) !== data.totalOrders) invalid();
  return data;
}
export function analyticsStatusRows(data) {
  const lookup = new Map(data.orderStatusCounts.map(row => [row.status, row.count]));
  const keys = [...Object.keys(orderStatusLabels), ...lookup.keys()].filter((key, index, all) => all.indexOf(key) === index);
  return keys.map(status => ({ status, label: orderStatusLabels[status] || status, count: lookup.get(status) ?? 0,
    percent: data.totalOrders ? (lookup.get(status) ?? 0) / data.totalOrders * 100 : 0 }));
}
