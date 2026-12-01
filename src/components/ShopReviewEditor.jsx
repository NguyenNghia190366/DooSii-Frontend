import { useCallback, useEffect, useRef, useState } from 'react';
import { storeReviewApi } from '../api/storeReviewApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { useApiResource } from '../lib/useApiResource';
import { storeReviewBody, validateStoreReview } from '../lib/storeReview';
import { dateLabel } from '../lib/orderAdapter';
import ApiResourceState from './ApiResourceState';
import RatingStar from './RatingStar';

export default function ShopReviewEditor({ storeId, orderId, user, onChanged }) {
  const load = useCallback(signal => storeReviewApi.mine(storeId, orderId, signal), [storeId, orderId]);
  const resource = useApiResource(load, true, user.id);
  const [draft, setDraft] = useState({ rating: 5, comment: '' });
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const state = resource.data;
  const review = state?.review;
  const startEdit = () => { setDraft({ rating: review.rating, comment: review.comment || '' }); setEditing(true); setError(''); setDeleting(false); };
  async function mutate(action) {
    if (pending.current) return;
    const validation = action === 'remove' ? '' : validateStoreReview(draft);
    if (validation) { setError(validation); return; }
    const epoch = tokenStorage.epoch();
    pending.current = true; setBusy(true); setError('');
    try {
      const config = { sessionEpoch: epoch };
      if (action === 'remove') await storeReviewApi.remove(storeId, review.reviewId, config);
      else if (review) await storeReviewApi.update(storeId, review.reviewId, storeReviewBody(draft, review), config);
      else await storeReviewApi.create(storeId, storeReviewBody(draft, null, orderId || state.eligibleOrderId), config);
      if (mounted.current && tokenStorage.epoch() === epoch) {
        setEditing(false); setDeleting(false); setDraft({ rating: 5, comment: '' }); resource.reload(); onChanged?.();
      }
    } catch (failure) {
      if (mounted.current && tokenStorage.epoch() === epoch) {
        setError(failure.response?.data?.message || getApiError(failure));
        if (failure.response?.data?.errors?.includes('REVIEW_ALREADY_EXISTS') || failure.response?.status === 404) { resource.reload(); onChanged?.(); }
      }
    } finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  return <section className="space-y-4 rounded-2xl border bg-slate-50 p-5">
    <h3 className="text-lg font-bold">Đánh giá của bạn</h3>
    <p className="text-sm text-slate-600">Bạn có thể đánh giá shop sau khi hoàn tất đơn hàng online. Hãy đánh giá trung thực và phù hợp. Bạn có một đánh giá cho mỗi shop và có thể chỉnh sửa hoặc xóa đánh giá đó; sau khi xóa, bạn có thể đánh giá lại nếu còn đủ điều kiện.</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <ApiResourceState resource={resource} />
    {state && (review && !editing ? <div className="space-y-3">
      <p className="font-semibold text-amber-700">{review.rating}/5 sao</p>
      <p className="whitespace-pre-wrap break-words text-slate-700">{review.comment || 'Không có nhận xét.'}</p>
      <p className="text-xs text-slate-500">{dateLabel(review.updatedAt || review.createdAt)}</p>
      {deleting ? <div className="flex flex-wrap items-center gap-3"><p className="text-sm">Xóa đánh giá này?</p><button disabled={busy} onClick={() => mutate('remove')} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white">{busy ? 'Đang xóa…' : 'Xác nhận xóa'}</button><button disabled={busy} onClick={() => setDeleting(false)} className="rounded-lg border px-4 py-2 text-sm">Hủy</button></div> : <div className="flex gap-3"><button disabled={busy} onClick={startEdit} className="font-semibold text-indigo-600">Sửa đánh giá</button><button disabled={busy} onClick={() => { setDeleting(true); setError(''); }} className="font-semibold text-red-700">Xóa đánh giá</button></div>}
    </div> : review || state.canCreate ? <form onSubmit={event => { event.preventDefault(); mutate('save'); }}>
      <fieldset disabled={busy} className="space-y-4">
        <fieldset><legend className="text-sm font-semibold">Điểm đánh giá</legend><div className="mt-2 flex flex-wrap items-center gap-1">{[1, 2, 3, 4, 5].map(rating => <label key={rating} className="cursor-pointer rounded-md p-1 focus-within:ring-2 focus-within:ring-blue-600"><input className="sr-only" type="radio" name="rating" value={rating} checked={draft.rating === rating} onChange={() => setDraft(value => ({ ...value, rating }))} aria-label={`${rating} sao`} /><RatingStar selected={rating <= draft.rating} /></label>)}<span className="ml-2 text-sm text-slate-600">{draft.rating}/5 sao</span></div></fieldset>
        <label className="block text-sm font-semibold">Nhận xét<textarea maxLength={2000} rows={4} value={draft.comment} onChange={event => setDraft(value => ({ ...value, comment: event.target.value }))} placeholder="Chia sẻ trải nghiệm mua hàng tại shop..." className="mt-2 w-full rounded-xl border bg-white px-4 py-3" /></label>
        <p className="text-xs text-slate-500">{draft.comment.length}/2000 ký tự</p>
        <div className="flex gap-3"><button className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white">{busy ? 'Đang lưu…' : review ? 'Lưu đánh giá' : 'Gửi đánh giá'}</button>{review && <button type="button" onClick={() => { setEditing(false); setError(''); }} className="rounded-xl border px-4 py-2">Hủy sửa</button>}</div>
      </fieldset>
    </form> : <p className="text-sm text-slate-600">{state.reason}</p>)}
  </section>;
}
