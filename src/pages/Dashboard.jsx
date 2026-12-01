import ProductGroups from '../components/ProductGroups';
import AdminAnalytics from './AdminAnalytics';
import { Navigate, Link } from 'react-router-dom';
import useStore from '../store/useStore';
import OwnShopProducts from '../components/OwnShopProducts';
import { 
  Map, ShoppingBag,
  Tag, Users, CheckCircle
} from 'lucide-react';
import ProductCatalog from '../components/ProductCatalog';
import PickupIcon from '../components/PickupIcon';
import DiscoveryHero from '../components/DiscoveryHero';


const Dashboard = () => {
  const { currentUser } = useStore();
  if (!currentUser) {
    return <Navigate to="/login" />;
  }



  const renderCasualUser = () => (
    <div className="denim-casual-dashboard space-y-10">
      {/* 2. Horizontal Action Buttons */}
      <div className="denim-quick-actions flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x">
        <Link to="/map" className="snap-start shrink-0 bg-white border p-4 rounded-2xl min-w-[140px] text-center hover:bg-blue-50 hover:border-blue-200 transition group">
          <Map className="w-8 h-8 mx-auto mb-2 text-blue-500 group-hover:scale-110 transition" />
          <span className="font-bold text-sm text-slate-700">Bản đồ</span>
        </Link>
        <Link to="/orders" className="snap-start shrink-0 bg-white border p-4 rounded-2xl min-w-[140px] text-center hover:bg-indigo-50 hover:border-indigo-200 transition group">
          <ShoppingBag className="w-8 h-8 mx-auto mb-2 text-orange-500 group-hover:scale-110 transition" />
          <span className="font-bold text-sm text-slate-700">Quản lý đơn hàng</span>
        </Link>
        <Link to="/pass" className="snap-start shrink-0 bg-white border p-4 rounded-2xl min-w-[140px] text-center hover:bg-pink-50 hover:border-pink-200 transition group">
          <Tag className="w-8 h-8 mx-auto mb-2 text-pink-500 group-hover:scale-110 transition" />
          <span className="font-bold text-sm text-slate-700">Pass đồ</span>
        </Link>
        {currentUser.role === 'CasualUser' && <Link to="/holds" className="snap-start shrink-0 rounded-2xl border bg-white p-4 text-center font-bold text-indigo-700"><PickupIcon size={32} className="mx-auto mb-2" />Lượt giữ tại shop</Link>}
        <Link to="/community" className="snap-start shrink-0 bg-white border p-4 rounded-2xl min-w-[140px] text-center hover:bg-green-50 hover:border-green-200 transition group">
          <Users className="w-8 h-8 mx-auto mb-2 text-green-500 group-hover:scale-110 transition" />
          <span className="font-bold text-sm text-slate-700">Cộng đồng</span>
        </Link>
        {currentUser.role === 'CasualUser' && <Link to="/pass-verification" className="snap-start shrink-0 bg-white border p-4 rounded-2xl min-w-[140px] text-center hover:bg-purple-50 hover:border-purple-200 transition group">
          <CheckCircle className="w-8 h-8 mx-auto mb-2 text-purple-500 group-hover:scale-110 transition" />
          <span className="font-bold text-sm text-slate-700">Xác thực để bán</span>
        </Link>}
      </div>

      <div id="casual-products" className="scroll-mt-6"><ProductCatalog /></div>
    </div>
  );

  const renderShopper = () => <div className="denim-dashboard">
    <Link to="/holds?view=shop" className="mb-5 inline-block rounded-xl border bg-white px-5 py-3 font-semibold text-indigo-700">Khách giữ tại shop</Link>
    <OwnShopProducts key={currentUser.id} />
    <ProductGroups owner key={`groups-${currentUser.id}`} />
  </div>;

  const renderAdmin = () => <AdminAnalytics embedded />;

  return (
    <div className="denim-dashboard animate-in fade-in">
      {(currentUser.role === 'CasualUser' || currentUser.role === 'CasualSeller') ? <div className="casual-hero-frame"><DiscoveryHero personal name={currentUser.fullname} /></div> : (
      <div className="denim-welcome"><div><p className="denim-eyebrow">{currentUser.role === 'Admin' ? 'GÓC QUẢN TRỊ DOOSII' : currentUser.role === 'Shopper' ? 'GÓC NHỎ CỦA CHỦ TIỆM' : 'GÓC NHỎ CỦA BẠN'}</p><h1>Xin chào, {currentUser.fullname}!</h1><p>{currentUser.role === 'Admin' ? 'Theo dõi hoạt động và chăm sóc cộng đồng DooSii.' : currentUser.role === 'Shopper' ? 'Góc quản lý tiệm đồ si của bạn.' : 'Khám phá món đồ yêu thích và những câu chuyện mới.'}</p></div><span className="denim-shopper-label">{currentUser.role === 'Admin' ? 'ADMIN' : currentUser.role === 'Shopper' ? 'SHOPPER' : 'THÀNH VIÊN'}</span></div>
      )}

      {currentUser.role === 'Admin' && <div className="denim-page denim-role-content denim-admin-dashboard">{renderAdmin()}</div>}
      {currentUser.role === 'Shopper' && renderShopper()}
      {(currentUser.role === 'CasualUser' || currentUser.role === 'CasualSeller') && <div className="denim-page denim-role-content">{renderCasualUser()}</div>}
    </div>
  );
};

export default Dashboard;
