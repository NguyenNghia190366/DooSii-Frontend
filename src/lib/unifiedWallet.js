export const walletFilters = [['ALL', 'Tất cả'], ['SALES', 'Tiền bán hàng'], ['FEES', 'Giữ / thu / trả phí'], ['TOP_UPS', 'Nạp / hoàn tiền nạp'], ['WITHDRAWALS', 'Rút tiền']];
export const walletActivityLabels = {
  ORDER_PAYOUT: 'Tiền bán hàng', PICKUP_PAYOUT: 'Tiền cọc sau hoa hồng', PICKUP_REFUND: 'Hoàn cọc cho khách',
  WITHDRAWAL: 'Yêu cầu rút tiền', ANNOUNCEMENT_FEE: 'Phí sự kiện khui kiện', FEE_TOP_UP: 'Nạp tiền trả phí',
  FEE_REFUND: 'Hoàn tiền nạp', FEE_HOLD: 'Giữ phí', FEE_CHARGE: 'Thu phí đã giữ', FEE_RELEASE: 'Trả khoản phí đang giữ',
};
export function canRequestWithdrawal(wallet, history) {
  return wallet?.canWithdraw === true && wallet.requiresReconciliation === false && Number.isFinite(wallet.availableBalance)
    && wallet.availableBalance >= 50000 && Array.isArray(history) && !history.some(item => item.status === 'PENDING');
}
export function walletActivityLink(row) {
  const id = value => Number.isSafeInteger(value) && value > 0;
  if (id(row.pickupReservationId)) return { to: `/holds/${row.pickupReservationId}`, label: `Lượt giữ #${row.pickupReservationId}` };
  if (id(row.orderId)) return { to: `/orders/${row.orderId}`, label: `Đơn #${row.orderId}` };
  if (id(row.topUpId)) return { to: '#cod-fee-top-up', label: `Yêu cầu nạp #${row.topUpId}` };
  return null;
}
export function walletSourceParts(row) {
  if (row.source === 'CUSTOMER_REFUND') return { label: 'Cọc hoàn cho khách, không phải tiền bán có thể rút', parts: [] };
  if (!['TOP_UP', 'LEGACY_TOP_UP', 'EARNINGS', 'MIXED'].includes(row.source)) return { label: 'Nguồn cần đối soát', parts: [] };
  const valid = value => Number.isFinite(value) && value >= 0;
  if (row.source === 'MIXED' && (!valid(row.topUpAmount) || !valid(row.earningsAmount))) return { label: 'Nguồn cần đối soát', parts: [] };
  const parts = [];
  if (valid(row.topUpAmount) && row.topUpAmount > 0) parts.push({ label: 'Tiền nạp', amount: row.topUpAmount });
  if (valid(row.earningsAmount) && row.earningsAmount > 0) parts.push({ label: 'Tiền bán hàng', amount: row.earningsAmount });
  return { label: row.source === 'MIXED' ? 'Hai nguồn tiền' : row.source === 'EARNINGS' ? 'Tiền bán hàng' : row.source === 'LEGACY_TOP_UP' ? 'Tiền nạp · lịch sử cũ' : 'Tiền nạp', parts };
}
