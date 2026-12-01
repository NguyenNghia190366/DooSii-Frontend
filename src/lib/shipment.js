const labels = {
  AWAITING_SYNC: 'Chưa có cập nhật từ hãng', PICKING_UP: 'Đang lấy hàng',
  IN_TRANSIT: 'Đang vận chuyển', OUT_FOR_DELIVERY: 'Đang giao đến bạn',
  DELIVERED: 'Hãng xác nhận đã giao', DELIVERY_FAILED: 'Giao chưa thành công',
  RETURNING: 'Đang hoàn về', RETURNED: 'Đã hoàn về', CANCELLED: 'Vận đơn đã hủy',
  REVIEW_REQUIRED: 'Cần kiểm tra vận đơn',
};
export function shipmentLabel(status, mode) {
  return `${mode === 'TEST' ? '[MÔ PHỎNG] ' : ''}${labels[status] || 'Chưa xác định trạng thái'}`;
}
