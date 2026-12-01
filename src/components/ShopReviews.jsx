import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useStore from '../store/useStore';
import { storeReviewApi } from '../api/storeReviewApi';
import { useApiResource } from '../lib/useApiResource';
import { dateLabel } from '../lib/orderAdapter';
import { safeReviewImage } from '../lib/storeReview';
import ApiResourceState from './ApiResourceState';
import UserAvatar from './UserAvatar';
import ShopReviewEditor from './ShopReviewEditor';
import RatingStar from './RatingStar';

export default function ShopReviews({ storeId }) {
  const user = useStore(state => state.currentUser);
  const [query, setQuery] = useState({ page: 1, sortBy: 'newest' });
  const load = useCallback(signal => storeReviewApi.list(storeId, { ...query, pageSize: 10 }, signal), [storeId, query]);
  const resource = useApiResource(load);
  const data = resource.data;
  useEffect(() => {
    if (data && query.page > Math.max(1, data.totalPages)) setQuery(value => ({ ...value, page: Math.max(1, data.totalPages) }));
  }, [data, query.page]);
  return <div className="space-y-5 py-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">Đánh giá shop</h2><label className="text-sm font-semibold">Sắp xếp đánh giá<select value={query.sortBy} onChange={event => setQuery({ page: 1, sortBy: event.target.value })} className="ml-2 rounded-xl border bg-white px-3 py-2"><option value="newest">Mới nhất</option><option value="highest">Điểm cao nhất</option><option value="lowest">Điểm thấp nhất</option></select></label></div>
    <ApiResourceState resource={resource} />
    {data && <>
      <p aria-live="polite" className="text-slate-600"><strong className="text-xl text-amber-700">{Number(data.ratingAverage).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}/5</strong> · {data.totalReviews} đánh giá</p>
      {data.items.length ? <div className="space-y-4">{data.items.map(review => <article key={review.reviewId} className="space-y-3 rounded-2xl border bg-white p-5">
        <div className="flex items-center gap-3"><UserAvatar src={review.userAvatarUrl} name={review.userDisplayName} className="h-10 w-10 rounded-full" /><div><p className="font-semibold">{review.userDisplayName || 'Người mua'}</p><p className="text-xs text-slate-500">{dateLabel(review.createdAt)}{review.updatedAt ? ' · Đã chỉnh sửa' : ''}</p></div></div>
        <p aria-label={`${review.rating} trên 5 sao`} className="flex items-center gap-1 font-semibold text-slate-700">{[1, 2, 3, 4, 5].map(star => <RatingStar key={star} selected={star <= review.rating} size={22} />)} <span className="ml-1 text-sm">{review.rating}/5</span></p>
        <p className="whitespace-pre-wrap break-words text-slate-700">{review.comment || 'Không có nhận xét.'}</p>
        {review.images?.length > 0 && <div className="flex flex-wrap gap-3">{review.images.filter(safeReviewImage).map((url, index) => <a key={`${url}-${index}`} href={url} target="_blank" rel="noreferrer"><img src={url} alt={`Ảnh đánh giá ${index + 1}`} loading="lazy" className="h-24 w-24 rounded-xl object-cover" /></a>)}</div>}
      </article>)}</div> : <p className="rounded-xl bg-slate-50 p-6 text-slate-600">Shop chưa có đánh giá nào.</p>}
      {data.totalReviews > 0 && <nav aria-label="Phân trang đánh giá" className="flex items-center justify-center gap-4"><button disabled={data.page <= 1} onClick={() => setQuery(value => ({ ...value, page: value.page - 1 }))} className="rounded-lg border px-3 py-2 disabled:opacity-40">Trang trước</button><span>Trang {data.page} / {Math.max(1, data.totalPages)}</span><button disabled={data.page >= data.totalPages} onClick={() => setQuery(value => ({ ...value, page: value.page + 1 }))} className="rounded-lg border px-3 py-2 disabled:opacity-40">Trang sau</button></nav>}
    </>}
    {user ? <ShopReviewEditor key={`${storeId}-${user.id}`} storeId={storeId} user={user} onChanged={resource.reload} /> : <p className="text-sm text-slate-600"><Link to="/login" className="font-semibold text-indigo-600">Đăng nhập</Link> để xem điều kiện đánh giá của bạn.</p>}
    <button onClick={resource.reload} className="text-sm font-semibold text-indigo-600">Tải lại đánh giá</button>
  </div>;
}
