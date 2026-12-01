import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import hero from '../img/guest-hero-collage.png';
import heroWide from '../img/guest-hero-collage-wide.png';
import './layout/guest-layout.css';
import './discovery-hero.css';

function WelcomeOrnament() {
  return <div className="casual-ornament" aria-hidden="true">
    <svg className="casual-ornament-desktop" viewBox="0 0 300 64" fill="none" focusable="false">
      <path className="casual-thread" d="M16 50C38 18 67 21 92 31M151 34c16 9 30 11 43 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="7 7" />
      <g className="casual-hanger" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M111 17c-2-9 11-13 14-5 2 5-4 9-5 12v7" /><path d="m120 31-30 17c-3 2-2 6 2 6h58c4 0 5-4 2-6l-32-17Z" /></g>
      <g className="casual-thread-button" stroke="currentColor" strokeWidth="2"><circle cx="220" cy="40" r="15" /><circle cx="220" cy="40" r="11" strokeWidth="1" /><circle cx="216" cy="36" r="1.3" fill="currentColor" /><circle cx="224" cy="36" r="1.3" fill="currentColor" /><circle cx="216" cy="44" r="1.3" fill="currentColor" /><circle cx="224" cy="44" r="1.3" fill="currentColor" /></g>
      <path className="casual-star casual-star-first" d="m23 7 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" stroke="currentColor" strokeWidth="1.7" />
      <path className="casual-star casual-star-last" d="m265 23 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" stroke="currentColor" strokeWidth="1.7" />
    </svg>
    <svg className="casual-ornament-mobile" viewBox="0 0 80 64" fill="none" focusable="false">
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M48 16c-2-9 11-12 13-5 2 5-5 9-6 12v9" /><path d="M55 32 34 46c-3 2-2 6 1 6h42c3 0 4-4 1-6L55 32Z" /></g>
      <g stroke="#a37c34" strokeWidth="1.6" strokeLinejoin="round"><path d="m24 7 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" /><path d="m10 34 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" /></g>
    </svg>
  </div>;
}

function TasteSignature() {
  return <div className="casual-signature" aria-hidden="true">
    <span className="casual-taste-tag">Gu riêng của bạn</span>
    <svg className="casual-signature-thread" viewBox="0 0 110 46" fill="none" focusable="false"><path d="M2 24c30 23 52 13 71-2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="6 7" /><path d="m88 3 4 10 11 1-8 8 2 11-9-6-10 6 2-11-8-8 11-1Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
  </div>;
}

export default function DiscoveryHero({ personal = false, name }) {
  const titleId = personal ? 'casual-hero-title' : 'guest-hero-title';
  return <section className={`guest-hero${personal ? ' casual-hero' : ''}`} aria-labelledby={titleId}>
    <div className="guest-hero-copy">
      {personal && <WelcomeOrnament />}
      <p className="guest-eyebrow">{personal ? 'GÓC NHỎ CỦA BẠN' : 'MỖI MÓN ĐỒ, MỘT CÂU CHUYỆN'}</p>
      <h1 id={titleId}>{personal ? <>Xin chào, <span className="casual-hero-name">{name?.trim() || 'bạn'}!</span></> : <>Đồ cũ,<br />gu mới.</>}</h1>
      <p className="guest-hero-description">{personal ? 'Khám phá món đồ yêu thích và những câu chuyện mới.' : <>Tìm món hợp gu, khám phá shop thú vị.<br className="guest-desktop-break" /> Thêm một vòng đời cho những điều cậu yêu.</>}</p>
      {personal && <TasteSignature />}
      {!personal && <div className="guest-hero-actions"><Link to="/discover" className="guest-button">Khám phá ngay <ArrowRight size={16} /></Link><Link to="/map" className="guest-button guest-button-outline">Tìm shop gần bạn</Link></div>}
    </div>
    <div className="guest-hero-art"><picture><source media="(min-width: 1051px)" srcSet={heroWide} width="1500" height="1000" /><img src={hero} alt="Bộ ảnh cảm hứng thời trang đồ si" fetchPriority="high" width="1000" height="1000" /></picture><span className="guest-patch">{personal ? 'THÀNH VIÊN' : 'THÊM MỘT VÒNG ĐỜI'}</span></div>
  </section>;
}
