import { Link, Navigate, useSearchParams } from 'react-router-dom';
export default function PaymentReturn() {
  const [params] = useSearchParams();
  const id = params.get('orderCode');
  if (/^[1-9]\d*$/.test(id || '')) return <Navigate to={`/orders/${id}`} replace />;
  return <div className="space-y-4 rounded-xl bg-white p-6"><p>Kiểm tra kết quả thanh toán trong chi tiết đơn hàng.</p><Link to="/orders" className="font-semibold text-indigo-600">Xem đơn hàng của tôi</Link></div>;
}
