import { useState } from 'react';
import { Link } from 'react-router-dom';
import ProductMedia from './ProductMedia';
import UserAvatar from './UserAvatar';
import { styleTags } from '../data/productOptions.js';
import { dateLabel, money } from '../lib/orderAdapter.js';

export function CommunityPostContent({ post, detail = false }) {
  return <>
    <div className="flex items-center gap-3"><UserAvatar src={post.author?.avatarUrl} name={post.author?.fullName} className="h-11 w-11 rounded-full" /><div><p className="font-semibold">{post.author?.fullName || 'Thành viên'}</p><time className="text-xs text-slate-500" dateTime={post.createdAt}>{dateLabel(post.createdAt)}</time></div><span className="ml-auto rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">{post.postType === 'PASS' ? 'Pass đồ' : 'Chia sẻ'}</span></div>
    <h2 className="break-words text-xl font-bold">{post.title}</h2>
    {post.status === 'HIDDEN' && <p className="rounded-xl bg-amber-50 p-3 text-sm">{post.hiddenByAdmin ? 'Bài đang bị quản trị viên ẩn.' : 'Bài đang được ẩn khỏi cộng đồng.'}</p>}
    <p className={`whitespace-pre-wrap break-words text-slate-700 ${detail ? '' : 'line-clamp-4'}`}>{post.content}</p>
    {post.postType === 'PASS' && post.passInfo && <section className="space-y-2 rounded-xl bg-slate-50 p-4"><h3 className="font-bold">{post.passInfo.productName}</h3><div className="flex flex-wrap gap-3 text-sm"><strong className="text-lg text-indigo-700">{money(post.price)}</strong><span>Size: {post.size}</span><span>Độ mới: {post.conditionPercent}%</span><span className="font-semibold">{post.saleStatus === 'SOLD' ? 'Đã bán' : 'Còn bán'}</span></div>{detail && <><p className="whitespace-pre-wrap break-words">{post.passInfo.productDescription}</p><p className="whitespace-pre-wrap break-words"><strong>Khuyết điểm:</strong> {post.passInfo.defects}</p>{!!post.passInfo.measurements?.length && <dl className="grid grid-cols-2 gap-2 text-sm">{post.passInfo.measurements.map((row, i) => <div key={i}><dt className="font-semibold">{row.name}</dt><dd>{row.value} {row.unit}</dd></div>)}</dl>}</>}</section>}
    {!!post.tags.length && <div className="flex flex-wrap gap-2">{post.tags.map(tag => <span key={tag} className="rounded-full bg-slate-100 px-3 py-1 text-xs">#{styleTags.find(style => style.id === tag)?.label || tag}</span>)}</div>}
    {post.distanceKm != null && <p className="text-sm text-emerald-700">Shop được nhắc gần nhất cách vị trí tìm kiếm {Number(post.distanceKm).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} km</p>}
  </>;
}
export default function CommunityPostMedia({ post, compact = false }) {
  const [selected, setSelected] = useState(null);
  const media = post.media || [];
  const current = media.find(m => m.id === selected) || media[0];
  if (!current) return null;
  return <section className="space-y-3" aria-label="Ảnh và video bài viết">
    <ProductMedia key={`${post.id}:${current.id}`} src={current.sourceUrl} type={current.mediaType === 'VIDEO' ? 'video/mp4' : 'image/jpeg'} poster={current.mediaType === 'VIDEO' ? current.thumbnailUrl : undefined} alt={`Ảnh ${media.indexOf(current) + 1} của ${post.title}`} className={`${compact ? 'max-h-80' : 'max-h-[65vh]'} w-full rounded-xl bg-slate-100 object-contain`} />
    {current.caption && <p className="whitespace-pre-wrap break-words text-sm text-slate-600">{current.caption}</p>}
    {post.postType === 'OTHER' && <div className="space-y-1 text-sm">{current.attachmentUnavailable ? <p className="text-slate-500">Shop/sản phẩm được nhắc không còn công khai.</p> : <>{current.store && <p>Shop: <Link to={`/shop/${current.store.id}`} className="font-semibold text-indigo-700 underline">{current.store.name}</Link></p>}{current.product && <p>Sản phẩm: <Link to={`/product/${current.product.id}`} className="font-semibold text-indigo-700 underline">{current.product.title}</Link> · {money(current.product.price)}{current.product.status === 'SOLD' && ' · Đã bán'}</p>}</>}</div>}
    {!compact && media.length > 1 && <div className="flex gap-2 overflow-x-auto pb-1">{media.map((m, i) => <button key={m.id} type="button" aria-label={`Xem ${m.mediaType === 'VIDEO' ? 'video' : 'ảnh'} ${i + 1}`} aria-pressed={current.id === m.id} onClick={() => setSelected(m.id)} className={`w-20 shrink-0 overflow-hidden rounded-xl border-2 ${current.id === m.id ? 'border-indigo-600' : 'border-slate-200'}`}>{m.mediaType === 'VIDEO' ? <span className="flex aspect-square items-center justify-center bg-slate-100 text-sm text-indigo-700">▶ Video {i + 1}</span> : <ProductMedia src={m.sourceUrl} alt={`Ảnh nhỏ ${i + 1}`} className="aspect-square w-full object-cover" />}</button>)}</div>}
    {compact && media.length > 1 && <p className="text-xs text-slate-500">{media.length} ảnh/video trong bài</p>}
  </section>;
}
