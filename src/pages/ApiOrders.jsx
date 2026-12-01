import { useCallback, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import useStore from '../store/useStore';
import { orderApi } from '../api/orderApi';
import { adaptOrder, orderStatusLabels, dateLabel, money } from '../lib/orderAdapter';
import { useApiResource } from '../lib/useApiResource';
import ApiResourceState from '../components/ApiResourceState';
import ProductMedia from '../components/ProductMedia';

export default function ApiOrders() {
  const user = useStore(state => state.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  return <OrderList key={user.id} user={user} />;
}
function OrderList({ user }) {
  const [tab, setTab] = useState('purchases');
  const [status, setStatus] = useState('');
  const load = useCallback(signal => orderApi[tab](signal).then(items => items.map(adaptOrder)), [tab]);
  const resource = useApiResource(load, true, user.id);
  const items = resource.data?.filter(order => !status || order.status === status);
  return <div className="mx-auto max-w-5xl space-y-6">
    <h1 className="text-3xl font-bold">Đơn hàng của tôi</h1>
    <div className="flex flex-wrap items-center gap-3"><button onClick={() => { setTab('purchases'); setStatus(''); }} aria-pressed={tab === 'purchases'} className={`rounded-xl border px-4 py-3 ${tab === 'purchases' ? 'bg-indigo-600 text-white' : 'bg-white'}`}>Đơn mua</button><button onClick={() => { setTab('sales'); setStatus(''); }} aria-pressed={tab === 'sales'} className={`rounded-xl border px-4 py-3 ${tab === 'sales' ? 'bg-indigo-600 text-white' : 'bg-white'}`}>Đơn bán</button>
      <label className="text-sm">Trạng thái <select value={status} onChange={e => setStatus(e.target.value)} className="ml-2 rounded-xl border p-2"><option value="">Tất cả</option>{Object.entries(orderStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button onClick={resource.reload} className="font-semibold text-indigo-600">Tải lại</button>
    </div>
    {!items ? <ApiResourceState resource={resource} /> : !items.length ? <p className="rounded-xl bg-white p-6 text-slate-500">Chưa có đơn hàng trong danh sách này.</p> : <div className="space-y-4">{items.map(order => <Link key={order.id} to={`/orders/${order.id}`} className="denim-order-card flex items-start gap-4 rounded-2xl border bg-white p-5"><ProductMedia src={order.items[0]?.thumbnailSnapshot} alt={order.items[0]?.productNameSnapshot} className="h-20 w-20 shrink-0 rounded-xl object-contain" /><div className="min-w-0 flex-1"><h2 className="font-bold">Đơn #{order.id} · {order.items[0]?.productNameSnapshot}</h2><p className="mt-2 text-sm text-indigo-600">{order.statusLabel}</p><p className="mt-1 text-sm text-slate-500">{dateLabel(order.createdAt)}</p></div><p className="font-bold text-pink-600">{money(order.totalAmount)}</p></Link>)}</div>}
  </div>;
}
