import { useCallback, useEffect, useRef, useState } from 'react';
import { pickupApi } from '../api/pickupApi';
import { tokenStorage } from '../api/tokenStorage';
import { pickupError } from '../lib/pickup';
import { useApiResource } from '../lib/useApiResource';
import ApiResourceState from './ApiResourceState';

export default function ShopPickupSettings() {
  const load = useCallback(signal => pickupApi.settings(signal), []);
  const resource = useApiResource(load);
  return <section className="space-y-4 rounded-2xl border bg-white p-6"><h2 className="text-xl font-bold">Cọc giữ đồ tại shop</h2>
    <p>Shop quyết định có yêu cầu cọc hay không. Mức cọc cố định 20% giá web, làm tròn lên đồng; không có phí ship. Cấu hình mới chỉ áp dụng cho lượt giữ mới.</p>
    <p role="status" className="rounded-xl bg-amber-50 p-3 text-amber-900">Bật cọc: sau khi shop duyệt, khách có 15 phút thanh toán PayOS. BE xác nhận đủ cọc mới cho xem mã nhận và hoàn tất. Không thu thêm hoa hồng hoặc giữ phí từ ví trả trước.</p>
    <ApiResourceState resource={resource} />
    {resource.data && <Editor key={resource.data.version} data={resource.data} reload={resource.reload} />}
    <button type="button" onClick={resource.reload} className="font-semibold text-indigo-700">Tải lại cấu hình cọc</button>
  </section>;
}
function Editor({ data, reload }) {
  const [enabled, setEnabled] = useState(data.depositEnabled), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function save(event) {
    event.preventDefault(); if (lock.current) return;
    const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true); setError('');
    try { await pickupApi.saveSettings({ depositEnabled: enabled, version: data.version }, { sessionEpoch: epoch }); if (active.current && epoch === tokenStorage.epoch()) reload(); }
    catch (failure) { if (active.current && epoch === tokenStorage.epoch()) setError(pickupError(failure)); }
    finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  return <form onSubmit={save} className="space-y-3"><label className="flex gap-2"><input type="checkbox" checked={enabled} disabled={busy} onChange={e => setEnabled(e.target.checked)} /> Yêu cầu cọc 20% khi giữ đồ</label>
    <p>Giá web 102.500đ → cọc 20.500đ, trả tại shop 82.000đ. Chính sách: hoàn toàn bộ cọc khi hủy trước nhận hoặc không đến; không tự phạt mất cọc.</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}<button disabled={busy} className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white">{busy ? 'Đang lưu…' : 'Lưu cấu hình cọc'}</button></form>;
}
