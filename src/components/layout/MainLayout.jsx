import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import ShopperDashboardLayout from './ShopperDashboardLayout';
import GuestLayout from './GuestLayout';
import { ShoppingBag, MessageCircle, LogOut } from 'lucide-react';
import useStore from '../../store/useStore';
import UserAvatar from '../UserAvatar';
import NotificationsBell from '../NotificationsBell';
import ImageCleanupNotice from '../ImageCleanupNotice';
import PassVerificationProvider from '../PassVerificationProvider';
import { isAdminPath } from '../../lib/adminNavigation';

const MainLayout = () => {
  const user = useStore(state => state.currentUser);
  return <PassVerificationProvider user={user}><MainLayoutContent /></PassVerificationProvider>;
};

const MainLayoutContent = () => {
  const { currentUser, logout } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const handleLogout = () => {
    if (window.confirm('Bạn có chắc chắn muốn đăng xuất không?')) {
      logout();
      navigate('/');
    }
  };

  if (!currentUser) return <GuestLayout />;

  const shopperPath = location.pathname.replace(/\/$/, '');
  const hasShopperLayout = ['/dashboard', '/wallet', '/cod-fee-wallet', '/map'].includes(shopperPath)
    || shopperPath === '/orders' || shopperPath.startsWith('/orders/')
    || shopperPath === '/shop-management' || shopperPath.startsWith('/shop-management/');
  const hasRoleDashboard = (['CasualUser', 'CasualSeller', 'Admin'].includes(currentUser?.role) && shopperPath === '/dashboard')
    || (currentUser?.role === 'Admin' && isAdminPath(shopperPath));
  const hasSharedDenimLayout = ['/wallet', '/cod-fee-wallet', '/map', '/orders', '/holds', '/user-profile', '/product', '/shop', '/chat', '/checkout', '/community', '/pass', '/pass-verification'].some(path => shopperPath === path || shopperPath.startsWith(`${path}/`));
  if ((currentUser?.role === 'Shopper' && hasShopperLayout) || hasRoleDashboard || hasSharedDenimLayout) {
    return <ShopperDashboardLayout user={currentUser} onLogout={handleLogout}>
      {currentUser && <ImageCleanupNotice key={currentUser.id} userId={currentUser.id} />}
      <Outlet />
    </ShopperDashboardLayout>;
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Navbar with Glassmorphism */}
      <nav className="sticky top-0 z-50 glass px-4 sm:px-6 py-4 flex flex-wrap gap-3 justify-between items-center">
        <Link to="/" className="flex items-center gap-2 text-doosii-primary">
          <ShoppingBag className="w-8 h-8" />
          <span className="text-2xl font-bold tracking-tight">DooSii</span>
        </Link>
        
        <div className="flex flex-wrap items-center gap-3 sm:gap-6">
          <Link to="/events" className="whitespace-nowrap text-sm font-bold text-doosii-primary">Khui kiện</Link>
          <Link to="/community" className="whitespace-nowrap text-sm font-bold text-doosii-primary">Cộng đồng</Link>
          {!currentUser ? (
            // Guest View
            <div className="flex items-center gap-3">
              <Link to="/login" className="px-4 py-2 font-semibold text-slate-600 hover:text-doosii-primary transition">
                Đăng nhập
              </Link>
              <Link to="/register" className="px-4 py-2 bg-doosii-primary text-white font-semibold rounded-full hover:bg-doosii-primary/90 transition shadow-md shadow-doosii-primary/20">
                Đăng ký
              </Link>
            </div>
          ) : (
            // Logged In View
            <div className="flex items-center gap-3 sm:gap-5">
              {['CasualUser', 'CasualSeller'].includes(currentUser.role) && (
                <Link to="/open-shop" className="rounded-full border border-doosii-primary px-4 py-2 text-sm font-bold text-doosii-primary hover:bg-indigo-50 transition whitespace-nowrap">
                  Mở shop bán
                </Link>
              )}

              <NotificationsBell key={currentUser.id} userId={currentUser.id} />

              {currentUser.role !== 'Admin' && (
                <Link to="/chat" className="text-slate-500 hover:text-doosii-primary transition">
                  <MessageCircle className="w-6 h-6" />
                </Link>
              )}

              <Link to="/user-profile" className="flex items-center gap-2 pl-2" title="Hồ sơ cá nhân">
                <UserAvatar key={currentUser.avatar} src={currentUser.avatar} name={currentUser.fullname} className="h-8 w-8 rounded-full border-2 border-white text-xs shadow-sm" />
                <span className="font-bold text-sm hidden md:inline text-slate-700">{currentUser.fullname}</span>
              </Link>

              <button 
                onClick={handleLogout} 
                className="text-slate-400 hover:text-red-500 transition ml-2"
                title="Đăng xuất"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-grow container mx-auto px-4 py-8 max-w-7xl">
        {currentUser && <ImageCleanupNotice key={currentUser.id} userId={currentUser.id} />}
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="glass-dark mt-auto text-white py-8 text-center">
        <p className="opacity-80">© 2026 DooSii. Safe Thrifting Platform.</p>
      </footer>
    </div>
  );
};

export default MainLayout;
