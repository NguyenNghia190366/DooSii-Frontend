import { useCallback, useEffect, useRef, useState } from 'react';
import { shipmentApi } from '../api/shipmentApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { useApiResource } from '../lib/useApiResource';
import { shipmentLabel } from '../lib/shipment';
import { dateLabel } from '../lib/orderAdapter';
import ApiResourceState from './ApiResourceState';

export default function OrderShipment({ order, onChanged }) {
  if (!order.trackingCode) return null;
  return <Shipment key={`${order.id}:${tokenStorage.epoch()}`} order={order} onChanged={onChanged} />;
}
function Shipment({ order, onChanged }) {
  const load = useCallback(signal => shipmentApi.get(order.id, signal), [order.id]);
  const resource = useApiResource(load);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const locked = useRef(false), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function sync() {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError('');
    const epoch = tokenStorage.epoch();
    try {
      await shipmentApi.sync(order.id, { sessionEpoch: epoch });
      if (active.current && epoch === tokenStorage.epoch()) { resource.reload(); onChanged?.(); }
    } catch (failure) { if (active.current && epoch === tokenStorage.epoch()) setError(getApiError(failure)); }
    finally { locked.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  const data = resource.data;
  return <section className="space-y-3 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">Hành trình vận chuyển</h2><ApiResourceState resource={resource} />
    {data && <><p className="font-semibold">{shipmentLabel(data.status, data.mode)}</p>
      {!data.enabled && <p>Hãng vận chuyển chưa được kết nối. Mã vận đơn hiện do người bán cung cấp.</p>}
      {data.errorCode && <p role="status" className="text-amber-800">Chưa xác minh được cập nhật mới. Trạng thái hiển thị là thông tin đã lưu gần nhất.</p>}
      {data.lastSyncedAt && <p className="text-sm text-slate-500">Lần kiểm tra gần nhất: {dateLabel(data.lastSyncedAt)}</p>}
      <ol className="space-y-2">{data.events?.map((event, index) => <li key={`${event.occurredAt}:${index}`}>{shipmentLabel(event.status, data.mode)} · {dateLabel(event.occurredAt)}</li>)}</ol>
      <button disabled={busy} onClick={data.enabled ? sync : resource.reload} className="rounded-xl border px-4 py-2">{busy ? 'Đang đồng bộ…' : data.enabled ? 'Đồng bộ với hãng' : 'Tải lại thông tin'}</button>
    </>}{error && <p role="alert" className="text-red-700">{error}</p>}
  </section>;
}
