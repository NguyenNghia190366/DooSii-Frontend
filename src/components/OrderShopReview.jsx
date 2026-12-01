import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { storeReviewApi } from '../api/storeReviewApi';
import { useApiResource } from '../lib/useApiResource';
import ApiResourceState from './ApiResourceState';
import ShopReviewEditor from './ShopReviewEditor';

export default function OrderShopReview({ orderId, user }) {
  const load = useCallback(signal => storeReviewApi.orderContext(orderId, signal), [orderId]);
  const resource = useApiResource(load, true, user.id);
  return <section className="space-y-4 rounded-2xl border bg-white p-6">
    <h2 className="text-xl font-bold">Đánh giá shop sau mua hàng</h2>
    <ApiResourceState resource={resource} />
    {resource.data?.map(shop => <div key={shop.storeId} className="space-y-5"><Link to={`/shop/${shop.storeId}?tab=reviews`} className="inline-block rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white">Xem các đánh giá về shop <strong>{shop.storeName}</strong></Link><ShopReviewEditor key={`${user.id}-${shop.storeId}-${orderId}`} storeId={shop.storeId} orderId={orderId} user={user} /></div>)}
    {resource.data?.length === 0 && <p className="text-sm text-slate-600">Chưa tìm thấy shop liên kết với sản phẩm của đơn này.</p>}
  </section>;
}
