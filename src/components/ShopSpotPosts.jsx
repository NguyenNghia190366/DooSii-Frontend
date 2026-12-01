import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { communityApi } from '../api/communityApi';
import { useApiResource } from '../lib/useApiResource';
import { communityCanPost } from '../lib/communityWrite';
import { spotPage } from '../lib/shopSpot';
import { tokenStorage } from '../api/tokenStorage';
import ApiResourceState from './ApiResourceState';
import CommunityPostMedia, { CommunityPostContent } from './CommunityPostMedia';

export default function ShopSpotPosts({ shopId, ownerId }) {
  const user = useStore(state => state.currentUser);
  const [search, setSearch] = useSearchParams();
  const page = spotPage(search.get('spotPage') || '1');
  const from = `/shop/${shopId}?tab=spot&spotPage=${page}`;
  const load = useCallback(signal => communityApi.shopSpots(shopId, { page, pageSize: 12 }, signal), [shopId, page]);
  const resource = useApiResource(load, true, `${shopId}:${user?.id}:${tokenStorage.epoch()}`);
  const change = value => setSearch(previous => { const next = new URLSearchParams(previous); next.set('tab', 'spot'); next.set('spotPage', String(value)); return next; });
  const canShare = communityCanPost(user) && (user?.role !== 'Shopper' || user.id === ownerId);
  return <div className="space-y-5 py-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Cộng đồng nhắc đến shop</h2><p className="text-sm text-slate-500">Bài chia sẻ có gắn shop hoặc sản phẩm của shop.</p></div>{canShare && <Link to={`/community/new?type=other&storeId=${shopId}`} className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white">Chia sẻ về shop</Link>}</div>
    <ApiResourceState resource={resource} missing="Shop không còn công khai hoặc đã ngừng hoạt động." />
    {resource.data && <><p className="text-sm text-slate-500">{resource.data.totalItems} bài viết</p>
      {!resource.data.items.length && <div className="space-y-2 rounded-xl bg-slate-50 p-5"><p>{page > 1 ? 'Trang này không có bài chia sẻ.' : 'Chưa có bài chia sẻ nhắc đến shop này.'}</p>{page > 1 && <button onClick={() => change(1)} className="font-semibold text-indigo-700">Về trang đầu</button>}</div>}
      <div className="grid items-start gap-5 md:grid-cols-2">{resource.data.items.map(post => <article key={post.key} className="space-y-3 rounded-2xl border p-4"><CommunityPostContent post={post} /><CommunityPostMedia post={post} compact /><Link to={post.path} state={{ from }} className="inline-block font-semibold text-indigo-700 underline">Xem bài viết</Link></article>)}</div>
      {resource.data.totalPages > 1 && <nav aria-label="Phân trang bài cộng đồng của shop" className="flex items-center justify-center gap-3"><button disabled={page <= 1} onClick={() => change(page - 1)}>Trang trước</button><span>Trang {page} / {resource.data.totalPages}</span><button disabled={page >= resource.data.totalPages} onClick={() => change(page + 1)}>Trang sau</button></nav>}
    </>}
    <button onClick={resource.reload} className="font-semibold text-indigo-700">Tải lại bài cộng đồng</button>
  </div>;
}
