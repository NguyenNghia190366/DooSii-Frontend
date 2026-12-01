import { useCallback, useState } from 'react';
import { Navigate } from 'react-router-dom';
import useStore from '../store/useStore';
import { codFeeWalletApi } from '../api/codFeeWalletApi';
import { useApiResource } from '../lib/useApiResource';
import { money, dateLabel } from '../lib/orderAdapter';
import { AdminPageHeader, AdminButton, AdminNotice, AdminResourceState, AdminTable, AdminPagination } from '../components/admin/AdminUI';
export default function AdminCodFeeTopUps() {
  const user = useStore(s => s.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  return <Reviews key={user.id} />;
}
function Reviews() {
  const [page, setPage] = useState(1);
  const load = useCallback(signal => codFeeWalletApi.reviews(page, signal), [page]);
  const resource = useApiResource(load);
  return <div className="admin-page"><AdminPageHeader title="Đối soát nạp ví phí COD" eyebrow="Tài chính và đối soát" description="Các giao dịch nạp phí cần đối chiếu với PayOS/ngân hàng." actions={<AdminButton onClick={resource.reload} disabled={resource.loading}>Tải lại</AdminButton>} /><AdminNotice tone="warning">Giao dịch PayOS hợp lệ nhưng chưa tự cộng ví: tiền muộn, sai số tiền hoặc chuyển thêm. Kiểm tra với ngân hàng/PayOS trước khi xử lý. Trang này chỉ đọc, chưa thực hiện hoàn tiền hay cộng tiền thủ công.</AdminNotice>
    <AdminResourceState resource={resource} empty={resource.data?.items.length === 0} emptyTitle="Chưa có giao dịch cần đối soát." />
    {resource.data && <>{resource.data.items.length > 0 && <AdminTable caption="Giao dịch nạp phí COD cần đối soát" minWidth={820}><thead><tr><th>Mã nạp / tài khoản</th><th>Số tiền yêu cầu</th><th>Số tiền nhận</th><th>Mã ngân hàng</th><th>Thời gian nhận</th></tr></thead><tbody>{resource.data.items.map(row => <tr key={row.id}><td><strong>#{row.topUpId}</strong><p className="admin-muted">Tài khoản #{row.userId}</p></td><td>{money(row.expectedAmount)}</td><td>{money(row.receivedAmount)}</td><td>{row.reference}</td><td>{dateLabel(row.receivedAt)}</td></tr>)}</tbody></AdminTable>}<AdminPagination page={page} totalPages={Math.max(1, Math.ceil(resource.data.totalCount / 20))} onPageChange={setPage} /></>}
  </div>;
}
