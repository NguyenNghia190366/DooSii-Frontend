import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { communityApi } from '../api/communityApi.js';
import { communityIdentity, parseCommunityLocation, readCommunityQuery } from '../lib/communityAdapter.js';
import { useApiResource } from '../lib/useApiResource.js';
import { styleTags } from '../data/productOptions.js';
import ApiResourceState from '../components/ApiResourceState';
import CommunityPostMedia, { CommunityPostContent } from '../components/CommunityPostMedia';
import CommunityPostActions from '../components/CommunityPostActions';
import { communityCanPost } from '../lib/communityWrite.js';

import CommunityInteractions from '../components/CommunityInteractions';
import CommunityHero from '../components/CommunityHero';
import CommunityFeedCards from '../components/CommunityFeedCards';
import useStore from '../store/useStore';
import { tokenStorage } from '../api/tokenStorage.js';
import { shopSpotReturnPath } from '../lib/shopSpot';
import './community-denim.css';

const tabs = [['newest', 'Mới nhất'], ['by-style', 'Theo phong cách'], ['near-you', 'Gần bạn']];
const button = 'rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold disabled:opacity-40';
const input = 'rounded-xl border border-slate-300 bg-white px-3 py-2';
export default function ApiCommunity() {
  const user = useStore(state => state.currentUser);
  const location = useLocation();
  const [search, setSearch] = useSearchParams();
  const { tab, page, pageSize, style, radiusKm } = readCommunityQuery(search);
  const [point, setPoint] = useState(() => parseCommunityLocation(location.state?.point?.lat, location.state?.point?.lng));
  const [locationError, setLocationError] = useState('');
  const [locating, setLocating] = useState(false);
  const locationRequest = useRef({ generation: 0 });
  useEffect(() => {
    setLocating(false);
    const requestState = locationRequest.current;
    return () => { requestState.generation++; };
  }, [tab]);
  const ready = (tab !== 'by-style' || !!style) && (tab !== 'near-you' || !!point);
  const load = useCallback(signal => communityApi.feed({ tab, page, pageSize,
    ...(tab === 'by-style' ? { style } : {}), ...(tab === 'near-you' && point ? { latitude: point.lat, longitude: point.lng, radiusKm } : {}) }, signal), [tab, page, pageSize, style, radiusKm, point]);
  const resource = useApiResource(load, ready, `${user?.id || "guest"}:${tokenStorage.epoch()}`);
  function change(values) {
    const next = new URLSearchParams(search);
    next.set('page', '1');
    Object.entries(values).forEach(([key, value]) => value ? next.set(key, String(value)) : next.delete(key));
    setSearch(next);
  }
  function chooseLocation(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = parseCommunityLocation(data.get('latitude'), data.get('longitude'));
    setLocationError(next ? '' : 'Nhập vĩ độ từ -90 đến 90 và kinh độ từ -180 đến 180.');
    if (next) { locationRequest.current.generation++; setLocating(false); setPoint(next); change({}); }
  }
  function locate() {
    if (!navigator.geolocation) { setLocationError('Trình duyệt không hỗ trợ lấy vị trí. Hãy nhập tọa độ.'); return; }
    setLocating(true); setLocationError('');
    const request = ++locationRequest.current.generation;
    navigator.geolocation.getCurrentPosition(position => {
      if (request !== locationRequest.current.generation) return;
      setLocating(false); setPoint({ lat: position.coords.latitude, lng: position.coords.longitude }); change({});
    }, () => { if (request !== locationRequest.current.generation) return; setLocating(false); setLocationError('Không lấy được vị trí. Cậu có thể nhập tọa độ bên dưới.'); }, { timeout: 10000, maximumAge: 60000 });
  }
  return <div className="denim-community space-y-6">
    <CommunityHero />
    <div className="denim-community-toolbar"><div><p className="denim-community-eyebrow">KHÁM PHÁ BÀI VIẾT</p><h2>Bảng tin cộng đồng</h2></div><div className="flex flex-wrap gap-3">{communityCanPost(user) && <Link className="denim-primary" to="/community/new?type=other">+ Đăng bài</Link>}{user?.role === 'Admin' && <Link className={button} to="/admin/community-reports">Xử lý báo cáo</Link>}</div></div>
    <nav aria-label="Bộ lọc cộng đồng" className="denim-filters">{tabs.map(([key, label]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => change({ tab: key })}>{label}</button>)}</nav>
    {tab === 'by-style' && <div className="space-y-2"><label className="flex flex-wrap items-center gap-3">Phong cách <select className={input} value={style} onChange={event => change({ style: event.target.value })}><option value="">Chọn phong cách</option>{style && !styleTags.some(item => item.id === style) && <option value={style}>{style}</option>}{styleTags.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><p className="text-sm text-slate-500">Hiển thị bài pass đồ theo phong cách đã chọn.</p></div>}
    {tab === 'near-you' && <section className="denim-community-filter space-y-3 rounded-2xl border border-slate-200 p-4">
      <p className="text-sm text-slate-600">Khám phá bài chia sẻ có gắn shop quanh vị trí tìm kiếm. Cậu có thể dùng vị trí hiện tại hoặc nhập tọa độ bên dưới.</p>
      <div className="flex flex-wrap items-center gap-3"><button type="button" className={button} disabled={locating} onClick={locate}>{locating ? 'Đang lấy vị trí…' : 'Dùng vị trí của tôi'}</button><label>Bán kính <select value={radiusKm} className={input} onChange={event => change({ radius: event.target.value })}>{[1, 3, 5, 10].map(radius => <option key={radius} value={radius}>{radius} km</option>)}</select></label></div>
      <form onSubmit={chooseLocation} className="flex flex-wrap items-end gap-3"><label className="grid gap-1 text-sm">Vĩ độ<input className={`${input} w-40`} name="latitude" type="number" min="-90" max="90" step="any" required /></label><label className="grid gap-1 text-sm">Kinh độ<input className={`${input} w-40`} name="longitude" type="number" min="-180" max="180" step="any" required /></label><button className={button}>Áp dụng tọa độ</button></form>
      {point && <p role="status" className="text-sm text-emerald-700">Đang tìm quanh {point.lat.toFixed(5)}, {point.lng.toFixed(5)}</p>}
      {locationError && <p role="alert" className="text-sm text-red-700">{locationError}</p>}
    </section>}
    {!ready ? <p className="rounded-xl bg-slate-50 p-5">{tab === 'near-you' ? 'Chọn vị trí để xem các địa điểm gần bạn.' : 'Chọn phong cách để xem bài pass đồ.'}</p> : <>
      <ApiResourceState resource={resource} />
      {resource.data && <><p className="text-sm text-slate-500">{resource.data.totalItems} bài viết</p>
        {!resource.data.items.length && <div className="space-y-3 rounded-xl bg-slate-50 p-5"><p>{page > 1 ? 'Trang này không có bài viết.' : 'Chưa có bài viết phù hợp.'}</p>{page > 1 && <button className={button} onClick={() => change({ page: 1 })}>Về trang đầu</button>}</div>}
        <CommunityFeedCards posts={resource.data.items} returnPath={`/community?${search}`} point={point} />
        {resource.data.totalPages > 1 && <nav aria-label="Phân trang cộng đồng" className="flex items-center justify-center gap-3"><button className={button} disabled={page <= 1} onClick={() => change({ page: page - 1 })}>Trang trước</button><span>Trang {page} / {resource.data.totalPages}</span><button className={button} disabled={page >= resource.data.totalPages} onClick={() => change({ page: page + 1 })}>Trang sau</button></nav>}
      </>}
    </>}
  </div>;
}

export function ApiCommunityPostDetail() {
  const user = useStore(state => state.currentUser);
  const { postType, id } = useParams();
  const location = useLocation();
  const identity = communityIdentity(postType, id);
  const load = useCallback(signal => communityApi.detail(postType, id, signal), [postType, id]);
  const resource = useApiResource(load, !!identity && !postType, `${user?.id || "guest"}:${tokenStorage.epoch()}`);
  useEffect(() => {
    if (location.hash === '#comments' && resource.data) document.getElementById('comments')?.scrollIntoView({ block: 'start' });
  }, [location.hash, resource.data]);
  if (postType && identity) return <Navigate to={identity.path + location.hash} state={location.state} replace />;
  const back = shopSpotReturnPath(location.state?.from) || (typeof location.state?.from === 'string' && /^\/community\?/.test(location.state.from) ? location.state.from : '/community');
  return <main className="community-post-detail mx-auto max-w-3xl space-y-6 px-4 py-8"><Link to={back} state={{ point: location.state?.point }} className="font-semibold text-indigo-700">{back.startsWith('/shop/') ? '← Về shop' : '← Về cộng đồng'}</Link>
    <h1 className="text-2xl font-bold">Chi tiết bài viết</h1>
    {!identity ? <p role="alert" className="rounded-xl bg-slate-50 p-5">ID bài viết không hợp lệ. Hãy mở lại bài từ cộng đồng.</p> : <><ApiResourceState resource={resource} missing="Bài viết không tồn tại hoặc không còn công khai." />{resource.data && <article className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5"><CommunityPostContent post={resource.data} detail /><CommunityPostMedia post={resource.data} />{resource.data.postType === 'PASS' && resource.data.status === 'ACTIVE' && resource.data.saleStatus === 'AVAILABLE' && !resource.data.isPassReserved && (!user || (['CasualUser', 'Shopper'].includes(user.role) && Number(user.id) !== Number(resource.data.author?.id))) && <Link to={user ? `/checkout/pass/${resource.data.id}` : '/login'} state={!user ? { from: resource.data.path } : undefined} className="inline-block rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white">{user ? 'Đặt mua' : 'Đăng nhập để mua'}</Link>}{resource.data.postType === 'PASS' && resource.data.isPassReserved && <p className="rounded-xl bg-amber-50 p-3 text-amber-800">Món PASS đang được giữ cho một đơn hàng.</p>}<CommunityPostActions key={`${resource.data.version}:${tokenStorage.epoch()}`} post={resource.data} user={user} onChanged={resource.reload} />{resource.data.status === 'ACTIVE' && <CommunityInteractions post={resource.data} detail />}</article>}</>}
  </main>;
}


