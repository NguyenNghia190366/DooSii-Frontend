import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useStore from '../store/useStore';
import { productGroupApi } from '../api/productGroupApi';
import { useApiResource } from '../lib/useApiResource';
import { groupPath, manageGroupPath, money } from '../lib/productGroup';
import ApiResourceState from './ApiResourceState';

export default function ProductGroups({ shopId, owner = false }) {
  const user = useStore(s => s.currentUser);
  const [page, setPage] = useState(1);
  const load = useCallback(signal => owner ? productGroupApi.mine({ page, pageSize: 6 }, signal) : productGroupApi.listForShop(shopId, { page, pageSize: 6 }, signal), [owner, shopId, page]);
  const resource = useApiResource(load, !owner || user?.role === 'Shopper', owner ? user?.id : shopId);
  const data = resource.data;
  useEffect(() => { if (data && page > Math.max(1, data.totalPages)) setPage(Math.max(1, data.totalPages)); }, [data, page]);
  return <section id={owner ? 'shop-groups' : undefined} className={`space-y-4 py-6 ${owner ? 'denim-groups' : ''}`}>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-bold">Bài nhiều món {owner ? 'của shop' : ''}</h2><div className="flex gap-4"><button onClick={resource.reload} className="font-semibold text-indigo-600">Tải lại bài</button>{owner && <Link to="/shop-management/products/batch" className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white">Đăng nhiều món</Link>}</div></div>
    <p className="text-sm text-slate-500">Mỗi món được bán riêng. Danh sách bài và danh sách sản phẩm được phân trang riêng.</p>
    {!data ? <ApiResourceState resource={resource} missing="Không tìm thấy shop đang hoạt động." /> : <>
      <p className="text-sm text-slate-500">{data.totalCount} bài</p>
      {!data.items.length && <p className="rounded-xl bg-slate-50 p-6 text-slate-500">{owner ? 'Chưa có bài nhiều món.' : 'Chưa có bài nhiều món đang bán.'}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.items.map(g => <article key={g.id} className="overflow-hidden rounded-2xl border bg-white">
        <Link to={owner ? manageGroupPath(g.id) : groupPath(g.id)}>{g.coverImageUrl && <img alt={g.title} src={g.coverImageUrl} loading="lazy" className="aspect-video w-full bg-slate-100 object-cover" />}<div className="space-y-2 p-4"><h3 className="font-bold">{g.title}</h3><p className="text-sm text-slate-500">{g.availableCount} món đang bán{owner ? ` · ${g.products.length} món trong bài` : ` · ${g.visibleProductCount} món hiển thị`}</p>{g.minAvailablePrice != null && <p className="font-bold text-pink-600">Từ {money(g.minAvailablePrice)}</p>}{owner && <p className="text-sm font-semibold text-indigo-600">{g.isPublished ? 'Bài đang hiển thị' : 'Đã ẩn bài'}</p>}</div></Link>
        {owner && g.isPublished && g.visibleProductCount > 0 && <Link to={groupPath(g.id)} className="block border-t px-4 py-3 text-sm font-semibold text-indigo-600">Xem bài công khai</Link>}
      </article>)}</div>
      {data.totalPages > 1 && <nav aria-label="Phân trang bài nhiều món" className="flex justify-center gap-4"><button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="disabled:opacity-40">Trang trước</button><span>{page}/{data.totalPages}</span><button disabled={page >= data.totalPages} onClick={() => setPage(p => p + 1)} className="disabled:opacity-40">Trang sau</button></nav>}
    </>}
  </section>;
}
