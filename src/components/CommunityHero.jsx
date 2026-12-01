import { Heart, MapPin, Shirt } from 'lucide-react';
import CommunitySocialIllustration from './CommunitySocialIllustration';

export default function CommunityHero() {
  return <header className="denim-community-hero">
    <div className="community-hero-copy">
      <p className="denim-community-eyebrow">GÓC CHIA SẺ CỦA DOOSII</p>
      <h1>Cộng đồng</h1>
      <p className="community-hero-motto">Cùng gu, cùng chuyện.</p>
      <p className="community-hero-description">Pass đồ yêu thích, chia sẻ phong cách và khám phá shop mới.</p>
      <ul className="community-hero-topics" aria-label="Chủ đề trong cộng đồng"><li><Shirt size={16} />Chia sẻ phong cách</li><li><Heart size={16} />PASS đồ</li><li><MapPin size={16} />Khám phá shop</li></ul>
    </div>
    <CommunitySocialIllustration />
  </header>;
}
