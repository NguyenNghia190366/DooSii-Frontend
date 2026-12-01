import { Bookmark, Heart, MessageCircle, Share2, Shirt } from 'lucide-react';
import shopImage from '../img/community-hero-shop.png';
import bagImage from '../img/community-hero-bag.png';
import denimImage from '../img/community-hero-denim.png';
import './community-social-hero.css';

function DefaultAvatar() {
  return <span className="social-preview-avatar"><svg viewBox="0 0 32 32" fill="currentColor" focusable="false"><circle cx="16" cy="10" r="5.5" /><path d="M5 28v-3a11 11 0 0 1 22 0v3Z" /></svg></span>;
}

function PostIcons({ compact = false }) {
  return <div className="social-preview-icons"><Heart /><MessageCircle />{!compact && <><Share2 /><Bookmark className="social-preview-bookmark" /></>}</div>;
}

export default function CommunitySocialIllustration() {
  return <div className="community-social-hero" aria-hidden="true">
    <div className="social-preview-card social-preview-extra">
      <div className="social-preview-header"><DefaultAvatar /><span className="social-preview-member">Thành viên</span><span className="social-preview-badge">Phong cách</span></div>
      <picture><source media="(min-width:1700px)" srcSet={denimImage} /><img alt="" width="1024" height="1024" decoding="async" /></picture>
      <p className="social-preview-caption">Một chút denim cho hôm nay</p>
      <PostIcons compact />
    </div>
    <div className="social-preview-card social-preview-back"><div className="social-preview-header"><DefaultAvatar /><div className="social-preview-lines"><i /><i /></div></div><div className="social-preview-placeholder"><Shirt size={60} strokeWidth={1.1} /></div></div>
    <div className="social-preview-card social-preview-main">
      <div className="social-preview-header"><DefaultAvatar /><span className="social-preview-member">Thành viên</span><span className="social-preview-badge">Chia sẻ</span></div>
      <img src={shopImage} alt="" width="1024" height="1024" decoding="async" />
      <p className="social-preview-caption">Một góc shop yêu thích</p>
      <PostIcons />
    </div>
    <div className="social-preview-card social-preview-pass">
      <div className="social-preview-header"><DefaultAvatar /><span className="social-preview-badge">PASS</span></div>
      <img src={bagImage} alt="" width="1024" height="1024" decoding="async" />
      <p className="social-preview-caption">Tìm chủ mới cho chiếc túi yêu thích</p>
      <PostIcons compact />
    </div>
    <svg className="social-preview-floating-heart" viewBox="0 0 52 52" fill="none" focusable="false"><path d="M25 40 9 25C-3 13 12 3 23 14 35 1 48 13 37 25L25 40Z" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" /><path d="m36 5 4-4m3 13 6-2m-7 10 6 1" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" /></svg>
    <svg className="social-preview-floating-chat" viewBox="0 0 56 52" fill="none" focusable="false"><path d="M45 28c0 9-10 16-22 16l-8 5 1-7C-5 37 0 12 23 12c12 0 22 7 22 16Z" fill="#fffdf6" stroke="currentColor" strokeWidth="1.7" /><g fill="currentColor"><circle cx="14" cy="28" r="2" /><circle cx="23" cy="28" r="2" /><circle cx="32" cy="28" r="2" /></g><path d="m39 9 3-6m3 13 7-2" stroke="#b89452" strokeWidth="2.5" strokeLinecap="round" /></svg>
    <span className="social-preview-disclaimer">Bài đăng minh họa</span>
  </div>;
}
