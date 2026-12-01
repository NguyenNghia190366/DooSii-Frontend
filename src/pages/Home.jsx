import { useCallback } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShoppingBag, RefreshCw, Store, ArrowUpRight, MapPin, Users } from 'lucide-react';
import useStore from '../store/useStore';
import { productApi } from '../api/productApi';
import { adaptApiProductPage } from '../lib/productAdapter';
import { useApiResource } from '../lib/useApiResource';
import ShopHighlights from '../components/ShopHighlights';
import DiscoveryHero from '../components/DiscoveryHero';


const discovery = [
  ['/discover', ShoppingBag, 'Mua từ shop', 'Khám phá những món đồ đang được các shop đăng bán.'],
  ['/community', RefreshCw, 'PASS cá nhân', 'Ghé cộng đồng, tìm chủ mới cho món đồ còn chất, còn gu.'],
  ['/map', Store, 'Đến shop lấy', 'Tìm shop gần bạn, xem món và đặt giữ trước khi ghé.'],
];

export function GuestHome({ resource }) {
  return <div className="guest-home">
    <DiscoveryHero />
    <nav aria-label="Chọn cách khám phá" className="guest-discovery">{discovery.map(([path, Icon, title, description]) => <Link key={title} to={path}><Icon size={36} strokeWidth={1.35} /><div><h2>{title}</h2><p>{description}</p></div><ArrowUpRight className="guest-discovery-arrow" size={17} /></Link>)}</nav>
    <ShopHighlights resource={resource} />
    <div className="guest-stories">
      <section className="guest-story guest-map-story"><p className="guest-eyebrow">KHÁM PHÁ QUANH MÌNH</p><h2>Ghé một shop,<br />gặp một gu mới</h2><p>Khám phá các shop đồ si trên bản đồ.<br />Dễ tìm, dễ ghé, nhiều phong cách.</p><Link to="/map" className="guest-map-preview" aria-label="Mở bản đồ shop"><div className="guest-map-river" /><span className="guest-map-road" /><MapPin className="guest-map-pin pin-one" size={35} /><MapPin className="guest-map-pin pin-two" size={30} /><MapPin className="guest-map-pin pin-three" size={34} /><span className="guest-map-caption">Mỗi góc phố, một điểm hẹn.</span></Link><Link to="/map" className="guest-button">Xem bản đồ shop <ArrowUpRight size={15} /></Link></section>
      <section className="guest-story guest-community-story"><p className="guest-eyebrow">CÙNG NHAU KỂ TIẾP</p><h2>Chuyện đồ si<br />của chúng mình</h2><p>Góc chia sẻ, cảm hứng phối đồ và những câu chuyện thú vị xoay quanh đồ si.</p><div className="guest-community-art" aria-hidden="true"><div className="guest-note"><Users size={32} strokeWidth={1.2} /><span>Còn chất.<br />Còn gu.<br /><em>Còn câu chuyện.</em></span></div><div className="guest-note guest-note-small"><RefreshCw size={23} /><span>MÓN CŨ<br />CHỦ MỚI</span></div></div><Link to="/community" className="guest-button guest-button-outline">Ghé cộng đồng <ArrowUpRight size={15} /></Link></section>
    </div>
    <section className="guest-join"><div><p className="guest-eyebrow">MỘT VÒNG ĐỜI MỚI BẮT ĐẦU TỪ CẬU</p><h2>Có món đồ muốn tìm chủ mới?</h2></div><Link to="/register" className="guest-button">Tham gia DooSii <ArrowUpRight size={16} /></Link></section>
  </div>;
}

function PublicHome() {
  const load = useCallback(signal => productApi.catalog({ page: 1, pageSize: 4, sort: 'newest' }, signal).then(adaptApiProductPage), []);
  const resource = useApiResource(load);
  return <GuestHome resource={resource} />;
}

export default function Home() {
  const user = useStore(state => state.currentUser);
  const location = useLocation();
  if (user) return <Navigate to={{ pathname: '/dashboard', search: location.search }} replace />;
  // Preserve old bookmarks into the catalogue previously embedded on the home page.
  if (['q', 'categoryId', 'minPrice', 'maxPrice', 'sort', 'page'].some(key => new URLSearchParams(location.search).has(key))) return <Navigate to={{ pathname: '/discover', search: location.search }} replace />;
  return <PublicHome />;
}
