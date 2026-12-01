import { useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import useStore from '../store/useStore';
import { tokenStorage } from '../api/tokenStorage';
import { returnApi } from '../api/returnApi';
import { useApiResource } from '../lib/useApiResource';
import { dateLabel } from '../lib/orderAdapter';
import { AdminPageHeader, AdminButton, AdminLink, AdminPanel, AdminDataList, AdminNotice, AdminResourceState } from '../components/admin/AdminUI';

export default function AdminReturns() {
  const user = useStore(state => state.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  return <ReturnQueue key={`${user.id}:${tokenStorage.epoch()}`} />;
}
function ReturnQueue() {
  const load = useCallback(signal => returnApi.pending(signal), []);
  const resource = useApiResource(load, true);
  return <div className="admin-page"><AdminPageHeader title="Bất đồng trả hàng" eyebrow="Vận hành và cộng đồng" description="Các yêu cầu cần Admin xem xét. Mở chi tiết đơn để đối chiếu và xử lý." actions={<AdminButton onClick={resource.reload} disabled={resource.loading}>Tải lại danh sách</AdminButton>} />
    <AdminNotice>Kiểm tra nội dung yêu cầu, bằng chứng và tình trạng nhận lại hàng trong chi tiết đơn trước khi ra quyết định.</AdminNotice>
    <AdminResourceState resource={resource} empty={resource.data?.length === 0} emptyTitle="Không có yêu cầu đang chờ." />
    {resource.data && <p className="admin-muted">{resource.data.length} yêu cầu trong danh sách hiện tại</p>}
    {resource.data?.map(item => <AdminPanel as="article" key={item.id} title={`Đơn #${item.orderId}`} className="space-y-5" actions={<AdminLink to={`/orders/${item.orderId}`}>Mở yêu cầu</AdminLink>}><AdminDataList items={[[ 'Mã yêu cầu', `#${item.id}` ], ['Cập nhật', dateLabel(item.updatedAt)]]} /><AdminNotice tone="warning">{item.reason || 'Chưa có nội dung lý do.'}</AdminNotice></AdminPanel>)}
  </div>;
}
