import { useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import useStore from '../store/useStore';
import { tokenStorage } from '../api/tokenStorage.js';
import { adminApi } from '../api/adminApi.js';
import { useApiResource } from '../lib/useApiResource.js';
import { adaptAnalytics, analyticsStatusRows } from '../lib/adminAnalytics.js';
import { money, dateLabel } from '../lib/orderAdapter.js';
import { AdminPageHeader, AdminButton, AdminLink, AdminPanel, AdminNotice, AdminResourceState } from '../components/admin/AdminUI';
import { adminNavigationGroups } from '../lib/adminNavigation';
const number = value => new Intl.NumberFormat('vi-VN').format(value);
export default function AdminAnalytics({ embedded = false }) {
  const user = useStore(state => state.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Admin') return <Navigate to="/dashboard" replace />;
  return <AnalyticsContent key={`${user.id}:${tokenStorage.epoch()}`} embedded={embedded} />;
}
function AnalyticsContent({ embedded }) {
  const load = useCallback(signal => adminApi.analytics(signal).then(adaptAnalytics), []);
  const resource = useApiResource(load);
  return <div className="admin-page">
    <AdminPageHeader title="Thống kê quản trị" level={embedded ? 2 : 1} description="Tổng quan toàn bộ dữ liệu hiện có trong hệ thống. Các số liệu được cập nhật khi mở trang hoặc bấm tải lại." actions={<>{embedded && <AdminLink to="/admin/analytics">Mở trang thống kê</AdminLink>}<AdminButton disabled={resource.loading} onClick={resource.reload}>Tải lại thống kê</AdminButton></>} />
    <AdminResourceState resource={resource} missing="Không tìm thấy dữ liệu thống kê." />
    {resource.data && <AnalyticsReport data={resource.data} />}
    <nav aria-label="Tác vụ quản trị" className="admin-shortcuts">{adminNavigationGroups.slice(1).map(group => <div key={group.label}><h2>{group.label}</h2><div className="admin-actions">{group.items.map(item => <AdminLink key={item.path} to={item.path}>{item.label}</AdminLink>)}</div></div>)}</nav>
  </div>;
}
function Metric({ label, value, note }) {
  return <article className="admin-metric"><h3>{label}</h3><p className="admin-metric-value">{value}</p><p className="admin-muted">{note}</p></article>;
}
export function AnalyticsReport({ data }) {
  const financial = [
    ['GMV hàng hóa', data.totalGmv, 'Giá sản phẩm của đơn đã thanh toán còn hiệu lực; không gồm vận chuyển và phí ký quỹ.'],
    ['Tổng giá trị đơn đã thanh toán', data.totalPaidAmount, 'Cùng nhóm đơn GMV, gồm hàng hóa, vận chuyển và phí ký quỹ.'],
    ['Phí ký quỹ từ đơn hoàn tất', data.platformEscrowRevenue, 'Tổng phí đã lưu trên đơn hoàn tất; chưa gồm phí khui kiện và các nguồn thu khác.'],
    ['Ký quỹ đang giữ', data.escrowHoldingBalance, 'Tổng tiền các bản ghi ký quỹ có trạng thái HOLDING.'],
    ['Tiền chờ duyệt rút', data.pendingWithdrawalAmount, `${number(data.pendingWithdrawalCount)} yêu cầu PENDING. Xem danh sách để xử lý.`],
  ];
  const operations = [
    ['Tổng đơn hàng', data.totalOrders, 'Tất cả trạng thái, gồm cả đơn chưa thanh toán hoặc đã hủy.'],
    ['Đơn hoàn tất', data.completedOrders, 'Đơn ký quỹ hoàn tất và đơn COD đã thu tiền.'],
    ['Đơn từng có khiếu nại', data.disputedOrders, 'Gồm khiếu nại đã giải quyết và đơn hiện DISPUTED.'],
    ['Khiếu nại chờ phân xử', data.pendingDisputes, 'Số hồ sơ khiếu nại PENDING_REVIEW.'],
    ['Người bán đã duyệt KYC', data.totalVerifiedSellers, 'Tài khoản Shopper hiện có hồ sơ APPROVED.'],
    ['Shop đang hoạt động', data.totalActiveStores, 'Shop active, chủ là Shopper và đã duyệt KYC.'],
    ['Tài khoản khách hàng', data.totalCustomers, 'CasualUser và tài khoản User cũ; không gồm Shopper/Admin/Banned.'],
  ];
  return <div className="admin-page"><p className="admin-muted">Cập nhật lúc {dateLabel(data.generatedAt)} · Giờ theo thiết bị của bạn.</p>
    <div className="admin-metric-section"><h2>Tài chính</h2><div className="admin-metric-grid">{financial.map(([label,value,note]) => <Metric key={label} label={label} value={money(value)} note={note} />)}</div><AdminNotice>GMV gồm đơn chờ gửi, đang giao, hoàn tất và đang khiếu nại; loại đơn chờ thanh toán, đã hủy và đã hoàn tiền. Đây là số liệu trong hệ thống, chưa phải kết quả đối soát ngân hàng.</AdminNotice></div>
    <div className="admin-metric-section"><h2>Vận hành và tài khoản</h2><div className="admin-metric-grid">{operations.map(([label,value,note]) => <Metric key={label} label={label} value={number(value)} note={note} />)}</div></div>
    <AdminPanel title="Phân bố trạng thái đơn hàng">{data.totalOrders === 0 ? <p className="admin-muted">Chưa có đơn hàng.</p> : <div className="admin-status-distribution">{analyticsStatusRows(data).map(row => <div key={row.status}><div className="admin-distribution-label"><span>{row.label}</span><strong>{number(row.count)} đơn · {row.percent.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</strong></div><div role="img" aria-label={`${row.label}: ${row.count} trên ${data.totalOrders} đơn`} className="admin-distribution-track"><div style={{ width: `${row.percent}%` }} /></div></div>)}</div>}</AdminPanel>
  </div>;
}
