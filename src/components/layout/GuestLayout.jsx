import { Link, NavLink, Outlet } from 'react-router-dom';
import { Search, ArrowUpRight } from 'lucide-react';
import './guest-layout.css';

export default function GuestLayout() {
  return <div className="guest-site">
    <a className="guest-skip" href="#guest-main">Đến nội dung chính</a>
    <header className="guest-header">
      <div className="guest-header-inner">
        <Link to="/" className="guest-brand" aria-label="DooSii — Trang chủ">DooSii<span>ĐỒ SI CÓ CHUYỆN</span></Link>
        <nav aria-label="Điều hướng chính" className="guest-nav">
          <NavLink to="/discover">Khám phá</NavLink><NavLink to="/map">Bản đồ shop</NavLink><NavLink to="/community">Cộng đồng</NavLink>
        </nav>
        <div className="guest-account"><Link to="/discover#catalog-search" className="guest-search-link" aria-label="Tìm sản phẩm"><Search size={21} /></Link><Link to="/login" className="guest-login">Đăng nhập</Link></div>
      </div>
    </header>
    <main id="guest-main" className="guest-main" tabIndex={-1}><Outlet /></main>
    <footer className="guest-footer"><Link to="/" className="guest-footer-brand">DooSii</Link><p>Thêm một vòng đời cho món đồ bạn yêu.</p><div><Link to="/events">Sự kiện khui kiện</Link><Link to="/register">Tham gia DooSii <ArrowUpRight size={14} /></Link></div></footer>
  </div>;
}
