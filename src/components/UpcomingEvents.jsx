import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { announcementApi } from '../api/announcementApi.js';
import { useApiResource } from '../lib/useApiResource.js';
import { dateLabel, money } from '../lib/orderAdapter.js';
import { bannerUrl, eventStatus } from '../lib/announcement.js';
import ApiResourceState from './ApiResourceState';
import ProductMedia from './ProductMedia';

export function EventCard({ item, own = false }) {
  let banner; try { banner = bannerUrl(item.bannerUrl); } catch { banner = null; }
  return <article className="overflow-hidden rounded-2xl border bg-white"><div className="p-5 space-y-3">{banner && <ProductMedia src={banner} alt={`Banner ${item.title}`} className="h-48 w-full rounded-xl object-cover" />}<p className="text-sm font-semibold text-indigo-700">{eventStatus(item)}</p><h3 className="break-words text-xl font-bold">{item.title}</h3><p className="font-semibold">{dateLabel(item.eventTime)}</p><p className="break-words">{item.storeName} · {item.storeAddress || 'Shop chưa bổ sung địa chỉ'}</p>{item.description && <p className="whitespace-pre-wrap break-words text-slate-600">{item.description}</p>}{own && <p className="text-sm text-slate-500">Đăng: {dateLabel(item.createdAt)} · Phí {money(item.broadcastFee)} · {item.paymentMethod}</p>}<div className="flex flex-wrap gap-4"><Link to={`/shop/${item.storeId}`} className="font-semibold text-indigo-700 underline">Xem shop</Link><Link to="/map" state={{ shopId: item.storeId }} className="text-indigo-700 underline">Xem trên bản đồ</Link></div></div></article>;
}
export default function UpcomingEvents({ storeId, compact = false }) {
  const load = useCallback(signal => announcementApi.upcoming(storeId, signal), [storeId]);
  const resource = useApiResource(load);
  return <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-bold">Khui kiện sắp diễn ra</h2><div className="flex gap-4"><button onClick={resource.reload} disabled={resource.loading} className="font-semibold text-indigo-700 disabled:opacity-40">Tải lại</button>{compact && <Link to="/events" className="text-indigo-700 underline">Xem tất cả</Link>}</div></div><ApiResourceState resource={resource} />{resource.data && <>{!resource.data.length ? <p className="rounded-xl bg-slate-50 p-5 text-slate-600">Chưa có sự kiện sắp diễn ra{storeId ? ' của shop này' : ''}.</p> : <><p className="text-sm text-slate-500">{compact ? 'Các sự kiện gần nhất.' : 'Tối đa 20 sự kiện gần nhất.'} Giờ hiển thị theo múi giờ thiết bị của bạn.</p><div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{(compact ? resource.data.slice(0, 3) : resource.data).map(item => <EventCard key={item.id} item={item} />)}</div></>}</>}</section>;
}
