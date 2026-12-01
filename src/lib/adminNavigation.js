export const adminNavigationGroups = [
  { label: 'Tổng quan', items: [
    { path: '/dashboard', label: 'Tổng quan', icon: 'Home' },
    { path: '/admin/analytics', label: 'Thống kê quản trị', icon: 'ChartNoAxesCombined' },
  ] },
  { label: 'Hồ sơ và xét duyệt', items: [
    { path: '/admin/shop-applications', label: 'Hồ sơ mở shop', icon: 'Store', detail: 'Chi tiết hồ sơ' },
    { path: '/admin/seller-verifications', label: 'Xác thực người PASS', icon: 'UserRoundCheck' },
    { path: '/admin/shop-relocations', label: 'Đổi địa chỉ shop', icon: 'MapPin', detail: 'Chi tiết yêu cầu' },
  ] },
  { label: 'Vận hành và cộng đồng', items: [
    { path: '/admin/disputes', label: 'Khiếu nại đơn hàng', icon: 'ShieldCheck', detail: 'Khiếu nại đơn' },
    { path: '/admin/returns', label: 'Trả hàng cần xử lý', icon: 'PackageOpen' },
    { path: '/admin/community-reports', label: 'Báo cáo cộng đồng', icon: 'Flag' },
  ] },
  { label: 'Tài chính và đối soát', items: [
    { path: '/admin/withdrawals', label: 'Yêu cầu rút tiền', icon: 'Wallet' },
    { path: '/admin/bank-transfers', label: 'Hoàn tiền và lệnh chi', icon: 'Landmark' },
    { path: '/admin/payment-reviews', label: 'Đối soát thanh toán', icon: 'ReceiptText' },
    { path: '/admin/cod-fee-top-ups', label: 'Đối soát nạp phí COD', icon: 'Wallet' },
  ] },
];

export const isAdminPath = pathname => pathname === '/admin' || pathname.startsWith('/admin/');

// Match complete path segments so detail screens keep their parent selected.
export function adminPage(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  const item = adminNavigationGroups.flatMap(group => group.items).find(item =>
    path === item.path || (item.detail && path.startsWith(`${item.path}/`)));
  if (!item) return isAdminPath(path) ? { title: 'Quản trị hệ thống', activePath: null } : null;
  const detail = path !== item.path;
  const id = path.slice(item.path.length + 1).split('/')[0];
  return { activePath: item.path, title: detail ? `${item.detail}${/^\d+$/.test(id) ? ` #${id}` : ''}` : item.label,
    parent: detail ? { path: item.path, label: item.label } : null };
}
