import { Link } from 'react-router-dom';
import { ArrowUpRight, PackageSearch } from 'lucide-react';
import ProductMedia from './ProductMedia';
import ApiResourceState from './ApiResourceState';

const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

export default function ShopHighlights({ resource }) {
  return <section className="guest-highlights" aria-labelledby="guest-products-title">
    <div className="guest-section-heading"><div><p className="guest-eyebrow">TỪ NHỮNG SHOP TRÊN DOOSII</p><h2 id="guest-products-title">Món hay đang chờ bạn</h2></div><Link to="/discover">Xem tất cả <ArrowUpRight size={17} /></Link></div>
    <ApiResourceState resource={resource} />
    {!resource.loading && !resource.error && (resource.data?.items.length ? <div className="guest-product-grid" data-count={resource.data.items.length}>
      {resource.data.items.map(product => <article key={product.id} className="guest-product-card">
        <Link to={`/product/${product.id}`} className="guest-product-link"><ProductMedia product={product} loading="lazy" className="guest-product-image" /><div className="guest-product-info"><span className="guest-source">SHOP</span><h3>{product.name}</h3><p className="guest-product-price">{money(product.price)}</p></div></Link>
        <Link to={`/shop/${product.shopId}`} className="guest-product-shop">{product.shop?.name || 'Xem shop'} <ArrowUpRight size={13} /></Link>
      </article>)}
    </div> : <div className="guest-empty"><PackageSearch size={32} /><h3>Những món hay đang trên đường đến.</h3><p>Hiện chưa có sản phẩm shop đang bán. Cậu có thể khám phá bản đồ hoặc ghé cộng đồng trước nhé.</p><Link to="/map">Khám phá shop <ArrowUpRight size={15} /></Link></div>)}
  </section>;
}
