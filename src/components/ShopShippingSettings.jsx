import { useCallback, useEffect, useRef, useState } from 'react';
import { shippingSettingsApi } from '../api/shippingSettingsApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { useApiResource } from '../lib/useApiResource';
import { shippingSettingsPayload } from '../lib/shippingSettings';
import ApiResourceState from './ApiResourceState';

export default function ShopShippingSettings({ shopId }) {
  const load = useCallback(async signal => {
    const [settings, provinces] = await Promise.all([shippingSettingsApi.get(shopId, signal), shippingSettingsApi.provinces(signal)]);
    return { settings, provinces };
  }, [shopId]);
  const resource = useApiResource(load);
  return <section className="space-y-4 rounded-2xl border bg-white p-6"><h2 className="text-xl font-bold">Cấu hình giao hàng</h2>
    <p>Shop trả cước cho hãng và chịu chênh lệch với phí đã niêm yết. Không thu thêm phí ship của khách khi nhận hàng.</p>
    <ApiResourceState resource={resource} />
    {resource.data && <ShopShippingEditor key={`${shopId}:${resource.data.settings.version}`} shopId={shopId} data={resource.data} onSaved={resource.reload} />}
    <button type="button" onClick={resource.reload} className="font-semibold text-indigo-600">Tải lại cấu hình</button>
  </section>;
}
export function ShopShippingEditor({ shopId, data, onSaved }) {
  const [values, setValues] = useState({ enabled: data.settings.enabled, provinceCode: data.settings.provinceCode || '', senderAddress: data.settings.senderAddress || '', carriers: data.settings.carriers ?? [{ code: 'SHOP', enabled: true, sameProvinceFee: data.settings.sameProvinceFee ?? '', otherProvinceFee: data.settings.otherProvinceFee ?? '' }] });
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(false);
  const lock = useRef(false), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function submit(event) {
    event.preventDefault(); if (lock.current) return;
    setError(''); setSaved(false);
    let body; try { body = shippingSettingsPayload(values, data.settings.version); } catch (failure) { setError(failure.message); return; }
    const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true);
    try { await shippingSettingsApi.save(shopId, body, { sessionEpoch: epoch }); if (active.current && epoch === tokenStorage.epoch()) { setSaved(true); onSaved(); } }
    catch (failure) { if (active.current && epoch === tokenStorage.epoch()) setError(getApiError(failure)); }
    finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  const update = (key, value) => setValues(v => ({ ...v, [key]: value }));
  const available = data.settings.availableCarriers ?? [{ code: 'SHOP', name: 'Shop tự sắp xếp vận chuyển' }];
  const changeCarrier = (index, key, value) => setValues(v => ({ ...v, carriers: v.carriers.map((c, i) => i === index ? { ...c, [key]: value } : c) }));
  return <form onSubmit={submit}><fieldset disabled={busy} className="space-y-4">
    <label className="flex gap-2"><input type="checkbox" checked={values.enabled} onChange={e => update('enabled', e.target.checked)} /> Cho phép đặt hàng giao tận nơi</label>
    <label className="block">Tỉnh/thành gửi hàng<select required value={values.provinceCode} onChange={e => update('provinceCode', e.target.value)} className="block w-full rounded-xl border p-3"><option value="">Chọn tỉnh/thành</option>{data.provinces.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
    <label className="block">Địa chỉ gửi chi tiết (số nhà, đường, phường/xã)<textarea required maxLength={500} value={values.senderAddress} onChange={e => update('senderAddress', e.target.value)} className="block w-full rounded-xl border p-3" /></label>
    {values.carriers.map((carrier, index) => <div key={index} className="space-y-3 rounded-xl border p-4">
      <label className="block">Đơn vị vận chuyển<select required value={carrier.code} onChange={e => changeCarrier(index, 'code', e.target.value)} className="block w-full rounded-xl border p-3"><option value="">Chọn đơn vị</option>{available.map(c => <option key={c.code} value={c.code} disabled={values.carriers.some((r, i) => i !== index && r.code === c.code)}>{c.name}</option>)}</select></label>
      <label className="flex gap-2"><input type="checkbox" checked={carrier.enabled} onChange={e => changeCarrier(index, 'enabled', e.target.checked)} /> Cho phép khách chọn hãng này</label>
      {[['sameProvinceFee', 'Phí cùng tỉnh/thành (đ)'], ['otherProvinceFee', 'Phí khác tỉnh/thành (đ)']].map(([key, label]) => <label key={key} className="block">{label}<input required type="number" min="0" max="1000000" step="1" value={carrier[key]} onChange={e => changeCarrier(index, key, e.target.value)} className="block w-full rounded-xl border p-3" /></label>)}
      <button type="button" onClick={() => update('carriers', values.carriers.filter((_, i) => i !== index))} className="text-red-700">Xóa bảng phí này</button>
    </div>)}
    <button type="button" disabled={values.carriers.length >= available.length} onClick={() => update('carriers', [...values.carriers, { code: '', enabled: true, sameProvinceFee: '', otherProvinceFee: '' }])} className="rounded-xl border px-4 py-2">Thêm đơn vị vận chuyển</button>
    <p className="text-sm text-slate-500">Đây là phí do shop niêm yết cho từng hãng, chưa kết nối API hãng. Các hãng dùng chung địa chỉ gửi phía trên.</p>
    <p className="text-sm text-slate-500">Nhập 0đ nếu shop miễn phí ship. Cấu hình mới chỉ áp dụng cho đơn tạo sau khi lưu; đơn cũ giữ nguyên phí.</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}{saved && <p role="status">Đã lưu cấu hình giao hàng.</p>}
    <button className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white">{busy ? 'Đang lưu…' : 'Lưu cấu hình giao hàng'}</button>
  </fieldset></form>;
}
