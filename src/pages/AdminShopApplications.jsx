import { useCallback, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, RefreshCw } from 'lucide-react';
import useStore from '../store/useStore';
import { adminApi } from '../api/adminApi';
import { adaptApplication } from '../lib/userAdapter';
import { useApiResource } from '../lib/useApiResource';
import { AdminPageHeader, AdminToolbar, AdminButton, AdminStatusBadge, AdminResourceState, AdminTable } from '../components/admin/AdminUI';

const statusText = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Đã từ chối' };
const statusStyle = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export default function AdminShopApplications() {
  const currentUser = useStore(state => state.currentUser);
  const [filter, setFilter] = useState('');
  const load = useCallback(signal => adminApi.applications(filter, signal).then(items => items.map(adaptApplication)), [filter]);
  const resource = useApiResource(load, currentUser?.role === 'Admin', currentUser?.id);
  const applications = resource.data || [];

  if (!currentUser) return <Navigate to="/login" replace />;
  if (currentUser.role !== 'Admin') return <Navigate to="/dashboard" replace />;

  const sorted = [...applications].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const pendingCount = applications.filter(item => item.status === 'pending').length;

  return <div className="admin-page">
    <AdminPageHeader title="Đơn đăng ký mở shop" eyebrow="Hồ sơ và xét duyệt" description="Theo dõi hồ sơ mở shop, đối chiếu thông tin và xem kết quả xét duyệt." />

    <AdminToolbar actions={<AdminButton onClick={resource.reload} disabled={resource.loading}><RefreshCw size={15} aria-hidden="true" />Tải lại</AdminButton>}>
      <label>Trạng thái <select value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="">Tất cả</option><option value="PENDING">Chờ duyệt</option><option value="APPROVED">Đã duyệt</option><option value="REJECTED">Đã từ chối</option>
      </select></label>
    </AdminToolbar>
    <AdminResourceState resource={resource} empty={sorted.length === 0} emptyTitle="Chưa có đơn đăng ký mở shop." emptyDescription="Thử chọn trạng thái khác hoặc tải lại danh sách." />
    {!resource.loading && !resource.error && sorted.length > 0 && <>
      <p className="admin-muted">{applications.length} đơn trong danh sách · {pendingCount} đơn chờ duyệt.</p>
      <AdminTable caption="Danh sách hồ sơ mở shop" minWidth={760}>
        <thead>
          <tr>
            <th className="px-5 py-4 font-bold">Mã đơn</th>
            <th className="px-5 py-4 font-bold">Tên người dùng</th>
            <th className="px-5 py-4 font-bold">Tên shop</th>
            <th className="px-5 py-4 font-bold">Email</th>
            <th className="px-5 py-4 font-bold">Trạng thái</th>
            <th className="px-5 py-4 font-bold">Chi tiết</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map(item => <tr key={item.id}>
            <td className="px-5 py-4 font-mono text-xs text-slate-600">{item.id}</td>
            <td className="px-5 py-4 font-semibold text-slate-800">{item.fullname}</td>
            <td className="px-5 py-4 text-slate-700">{item.shopName}</td>
            <td className="px-5 py-4 text-slate-600">{item.email}</td>
            <td><AdminStatusBadge tone={statusStyle[item.status]}>{statusText[item.status] || item.status}</AdminStatusBadge></td>
            <td className="px-5 py-4"><Link to={`/admin/shop-applications/${item.id}`} className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:underline">Xem chi tiết <ArrowRight className="h-4 w-4" /></Link></td>
          </tr>)}
        </tbody>
      </AdminTable>
    </>}
  </div>;
}
