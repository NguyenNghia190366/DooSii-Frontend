import { useCallback } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { tokenStorage } from '../api/tokenStorage';
import { shopRelocationApi } from '../api/shopRelocationApi';
import { relocationStatus } from '../lib/shopRelocationRequest';
import { useApiResource } from '../lib/useApiResource';
import { AdminPageHeader, AdminToolbar, AdminButton, AdminStatusBadge, AdminResourceState, AdminTable, AdminPagination } from '../components/admin/AdminUI';

const date = value => value ? new Date(value).toLocaleString('vi-VN') : '—';
export default function AdminShopRelocations() {
  const user = useStore(state => state.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  return <Queue key={`${user.id}:${tokenStorage.epoch()}`} />;
}
function Queue() {
  const [params, setParams] = useSearchParams();
  const statuses = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'ALL'];
  const status = statuses.includes(params.get('status')) ? params.get('status') : 'PENDING';
  const rawPage = Number(params.get('page') || 1);
  const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 100000 ? rawPage : 1;
  const load = useCallback(signal => shopRelocationApi.adminList({ status: status === 'ALL' ? undefined : status, page, pageSize: 10 }, signal), [status, page]);
  const resource = useApiResource(load);
  const change = values => setParams({ status, page: 1, ...values });
  return <div className="admin-page">
    <AdminPageHeader title="Yêu cầu đổi vị trí shop" eyebrow="Hồ sơ và xét duyệt" description="Kiểm tra vị trí đề xuất trước khi duyệt. Vị trí mới được áp dụng ngay khi duyệt thành công." />
    <AdminToolbar actions={<AdminButton disabled={resource.loading} onClick={resource.reload}>Tải lại danh sách</AdminButton>}>
      <label>Trạng thái<select value={status} onChange={event => change({ status: event.target.value })}>{statuses.map(value => <option key={value} value={value}>{value === 'ALL' ? 'Tất cả' : relocationStatus(value)}</option>)}</select></label>
    </AdminToolbar>
    <AdminResourceState resource={resource} empty={resource.data?.items.length === 0} emptyTitle="Không có yêu cầu trên trang này." />
    {resource.data && <>
      <p className="admin-muted">{resource.data.pendingCount} yêu cầu đang chờ · {resource.data.totalCount} kết quả theo bộ lọc</p>
      {resource.data.items.length > 0 && <AdminTable caption="Danh sách yêu cầu đổi vị trí shop" minWidth={760}>
        <thead><tr>{['Shop', 'Địa chỉ đề xuất', 'Ngày gửi', 'Trạng thái', 'Xét duyệt', 'Chi tiết'].map(label => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{resource.data.items.map(item => <tr key={item.request.id}>
            <td className="p-4 font-semibold">{item.storeName}<p className="font-normal text-slate-500">Yêu cầu #{item.request.id} · Shop #{item.request.storeId}</p></td>
            <td className="max-w-xs break-words p-4">{item.request.proposedAddress}</td>
            <td className="p-4">{date(item.request.createdAt)}</td>
            <td><AdminStatusBadge tone={{ PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger' }[item.request.status]}>{relocationStatus(item.request.status)}</AdminStatusBadge></td>
            <td className="p-4">{item.request.reviewedAt ? <>{item.request.reviewedByName || 'Admin'}<p>{date(item.request.reviewedAt)}</p></> : '—'}</td>
            <td className="p-4"><Link to={`/admin/shop-relocations/${item.request.id}`} className="font-semibold text-indigo-600">Xem chi tiết</Link></td>
          </tr>)}</tbody>
      </AdminTable>}
      <AdminPagination page={page} totalPages={Math.max(1, Math.ceil(resource.data.totalCount / resource.data.pageSize))} onPageChange={nextPage => change({ page: nextPage })} loading={resource.loading} />
    </>}
  </div>;
}
