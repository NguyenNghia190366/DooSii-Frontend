import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Store, Shirt, Layers, ShoppingBag, Wallet, Map, MessageCircle, LogOut, Users, Tag, UserRound, ChartNoAxesCombined, ShieldCheck, Flag, MapPin, UserRoundCheck, PackageOpen, Landmark, ReceiptText, Menu, ChevronDown } from 'lucide-react';
import NotificationsBell from '../NotificationsBell';
import UserAvatar from '../UserAvatar';
import PickupIcon from '../PickupIcon';
import { usePassVerification } from '../../lib/passVerificationContext';
import { verificationSidebarLabels } from '../../lib/passVerification';
import { adminNavigationGroups, adminPage } from '../../lib/adminNavigation';
import './shopper-dashboard.css';
import '../admin/admin-ui.css';

const shopperNavigation = [
  ['/dashboard', 'Tổng quan', Home],
  ['/shop-management', 'Thông tin shop', Store],
  ['/dashboard#shop-products', 'Sản phẩm', Shirt],
  ['/dashboard#shop-groups', 'Bài nhiều món', Layers],
  ['/orders', 'Đơn hàng', ShoppingBag],
  ['/holds', 'Giữ đồ tại shop', PickupIcon],
  ['/wallet', 'Ví DooSii', Wallet],
  ['/map', 'Khám phá bản đồ', Map],
];

const casualNavigation = [
  ['/wallet', 'Ví DooSii', Wallet],
  ['/dashboard', 'Tổng quan', Home],
  ['/map', 'Khám phá bản đồ', Map],
  ['/orders', 'Đơn hàng của tôi', ShoppingBag],
  ['/holds', 'Lượt giữ tại shop', PickupIcon],
  ['/pass', 'Pass đồ', Tag],
  ['/community', 'Cộng đồng', Users],
  ['/open-shop', 'Mở shop bán', Store],
  ['/user-profile', 'Hồ sơ cá nhân', UserRound],
];
const adminIcons = { Home, Store, Wallet, ChartNoAxesCombined, ShieldCheck, Flag, MapPin, UserRoundCheck, PackageOpen, Landmark, ReceiptText };
const guestNavigation = [
  ['/', 'Trang chủ', Home],
  ['/map', 'Khám phá bản đồ', Map],
  ['/community', 'Cộng đồng', Users],
  ['/login', 'Đăng nhập', UserRound],
];

export default function ShopperDashboardLayout({ user, onLogout, children }) {
  const verification = usePassVerification();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId(), menuToggle = useRef(null);
  const isAdmin = user?.role === 'Admin';
  const navigation = !user ? guestNavigation : isAdmin ? []
    : user.role === 'Shopper' ? shopperNavigation : casualNavigation;
  const workspaceLabel = !user ? 'Khám phá DooSii' : user.role === 'Admin' ? 'Quản trị hệ thống'
    : user.role === 'Shopper' ? 'Quản lý shop' : 'Góc của bạn';
  const location = useLocation();
  const pathname = location.pathname.replace(/\/$/, '');
  const adminRoute = isAdmin ? adminPage(pathname) : null;
  const isDashboard = pathname === '/dashboard';
  const isPassCreation = user?.role === 'CasualUser' && pathname === '/community/new'
    && !['other', 'spot'].includes(new URLSearchParams(location.search).get('type'));
  const activePath = adminRoute ? adminRoute.activePath : pathname.startsWith('/shop-management/events') ? '/shop-management/events'
    : pathname.startsWith('/shop-management/products/batch') ? '/dashboard#shop-groups'
    : pathname.startsWith('/shop-management/products') ? '/dashboard#shop-products'
    : pathname.startsWith('/shop-management') ? '/shop-management'
    : pathname.startsWith('/orders') ? '/orders'
    : isPassCreation ? '/pass'
    : pathname.startsWith('/community') ? '/community'
    : pathname.startsWith('/holds') ? '/holds'
    : pathname.startsWith('/checkout/') ? '/checkout'
    : pathname.startsWith('/product/') ? '/product'
    : pathname.startsWith('/shop/') ? '/shop' : pathname;
  const sharedTitles = { '/holds': 'Giữ đồ tại shop', '/product': 'Chi tiết sản phẩm', '/shop': 'Thông tin shop', '/chat': 'Tin nhắn', '/user-profile': 'Hồ sơ cá nhân', '/map': 'Khám phá bản đồ', '/orders': 'Đơn hàng', '/community': 'Cộng đồng', '/pass-verification': 'Xác thực cá nhân' };
  const pageTitle = adminRoute ? adminRoute.title : activePath === '/checkout' ? 'Đặt hàng' : activePath === '/shop-management/events' ? 'Sự kiện khui kiện'
    : sharedTitles[activePath] || navigation.find(([to]) => to === activePath)?.[1] || 'Tổng quan';
  const isActive = to => to === (!isAdmin && isDashboard && location.hash ? `/dashboard${location.hash}` : activePath);
  useEffect(() => {
    if (isDashboard && location.hash) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' });
    }
  }, [isDashboard, location.hash]);
  const scrollToSection = (event, to) => {
    const section = to.split('#')[1];
    if (!section) return;
    const target = document.getElementById(section);
    if (target) {
      event.preventDefault();
      target.scrollIntoView({ block: 'start' });
    }
  };
  return <div className={`shopper-denim${isAdmin ? ' admin-workspace' : ''}`}>
    <aside className="denim-sidebar" aria-label={`Điều hướng ${workspaceLabel.toLowerCase()}`}>
      <Link to="/" className="denim-brand" aria-label="DooSii — Trang chủ">DooSii<span>ĐỒ SI CÓ CHUYỆN</span></Link>
      {isAdmin ? <>
        <button ref={menuToggle} type="button" className="admin-menu-toggle" aria-expanded={menuOpen} aria-controls={menuId} onClick={() => setMenuOpen(open => !open)} onKeyDown={event => { if (event.key === 'Escape') setMenuOpen(false); }}><Menu size={18} aria-hidden="true" /><span>Điều hướng quản trị</span><ChevronDown size={16} aria-hidden="true" /></button>
        <nav id={menuId} className="denim-navigation admin-navigation" aria-label="Menu quản trị" data-open={menuOpen} onKeyDown={event => { if (event.key === 'Escape') { setMenuOpen(false); menuToggle.current?.focus(); } }}>
          {adminNavigationGroups.map(group => <div className="admin-nav-group" key={group.label}><p>{group.label}</p>{group.items.map(item => {
            const Icon = adminIcons[item.icon];
            return <Link key={item.path} to={item.path} onClick={() => setMenuOpen(false)} className={isActive(item.path) ? 'is-active' : ''} aria-current={isActive(item.path) ? 'page' : undefined}><Icon size={19} strokeWidth={1.6} aria-hidden="true" /><span>{item.label}</span></Link>;
          })}</div>)}
        </nav>
      </> : <nav className="denim-navigation">{navigation.map(([to, label, Icon]) => <Link key={to} to={to} onClick={event => scrollToSection(event, to)} className={isActive(to) ? 'is-active' : ''} aria-current={isActive(to) ? 'page' : undefined}><Icon size={21} strokeWidth={1.6} /><span>{label}</span></Link>)}</nav>}
      {user?.role === 'CasualUser' && verification.status !== 'APPROVED' && <nav className="denim-verification-navigation" aria-label="Xác thực cá nhân">
        <Link to="/pass-verification" data-status={verification.status} className={isActive('/pass-verification') ? 'is-active' : ''} aria-current={isActive('/pass-verification') ? 'page' : undefined}>
          <ShieldCheck size={22} strokeWidth={1.6} aria-hidden="true" />
          <span><strong>Xác thực cá nhân</strong><small role="status" aria-live="polite">{verificationSidebarLabels[verification.status]}</small></span>
        </Link>
      </nav>}
    </aside>
    <div className="denim-workspace">
      <header className="denim-topbar"><div className="denim-breadcrumb" role="navigation" aria-label="Đường dẫn trang"><Link to={user ? "/dashboard" : "/"} aria-label="Về tổng quan"><Home size={19} /></Link><span>{workspaceLabel}</span><span aria-hidden="true">/</span>{adminRoute?.parent && <><Link to={adminRoute.parent.path}>{adminRoute.parent.label}</Link><span aria-hidden="true">/</span></>}<strong aria-current="page">{pageTitle}</strong></div><div className="denim-account">{user ? <><NotificationsBell key={user.id} userId={user.id} />{user.role !== 'Admin' && <Link to="/chat" aria-label="Tin nhắn"><MessageCircle size={21} /></Link>}<Link to="/user-profile" className="denim-profile"><UserAvatar src={user.avatar} name={user.fullname} className="h-9 w-9 rounded-full text-xs" /><span>{user.fullname}</span></Link><button type="button" onClick={onLogout} aria-label="Đăng xuất"><LogOut size={19} /></button></> : <><Link to="/login">Đăng nhập</Link><Link to="/register" className="denim-primary">Đăng ký</Link></>}</div></header>
      <main className={`denim-main${isDashboard ? '' : ' denim-page'} denim-route-${(activePath || 'admin').replace(/^\//, '').replaceAll('/', '-')}`}>{children}</main>
      <footer className="denim-footer">DooSii · Thêm một vòng đời cho món đồ bạn yêu.</footer>
    </div>
  </div>;
}
