import { useRef, useState } from 'react';
import { shopApi } from '../api/shopApi';
import { getApiError } from '../api/axiosClient';
import useStore from '../store/useStore';

export default function ShopInformationEditor({ shop, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const pending = useRef(false);
  async function save(event) {
    event.preventDefault();
    if (pending.current) return;
    const actor = useStore.getState().currentUser;
    if (!actor || actor.role !== 'Shopper' || actor.id !== shop.ownerId) {
      setError('Tài khoản không có quyền sửa shop này.'); return;
    }
    const data = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]));
    if (!data.name || data.name.length > 200 || data.description.length > 2000 || data.phone.length > 20 || data.openingHours.length > 500) {
      setError('Vui lòng kiểm tra độ dài các trường thông tin.'); return;
    }
    if (data.phone && !/^\+?[0-9 ()-]{7,20}$/.test(data.phone)) {
      setError('Số điện thoại phải có 7–20 ký tự, gồm chữ số và các dấu +, khoảng trắng, (, ), -.'); return;
    }
    pending.current = true; setBusy(true); setError(''); setSuccess('');
    try {
      await shopApi.update(shop.id, data);
      if (useStore.getState().currentUser?.id !== actor.id) return;
      setEditing(false); setSuccess('Đã lưu thông tin shop.'); onSaved();
    } catch (failure) {
      if (useStore.getState().currentUser?.id === actor.id) setError(getApiError(failure));
    } finally { pending.current = false; setBusy(false); }
  }
  if (!editing) return <div className="mt-5 space-y-3">
    {success && <p role="status" className="text-green-700">{success}</p>}
    <button type="button" className="rounded-xl bg-indigo-600 px-5 py-2 font-semibold text-white" onClick={() => {
      setForm({ name: shop.name || '', description: shop.description || '', phone: shop.phone || '', openingHours: shop.openingHours || '' });
      setError(''); setSuccess(''); setEditing(true);
    }}>Sửa thông tin shop</button>
  </div>;
  return <form onSubmit={save} className="mt-6 space-y-4 border-t pt-5">
    <h3 className="text-lg font-bold">Sửa thông tin shop</h3>
    {[
      ['name', 'Tên shop', 200], ['description', 'Giới thiệu shop', 2000],
      ['phone', 'Số điện thoại liên hệ', 20], ['openingHours', 'Giờ mở cửa', 500],
    ].map(([key, label, limit]) => <label key={key} className="block space-y-1 text-sm font-semibold">
      <span>{label}{key === 'name' ? ' *' : ''}</span>
      {key === 'description'
        ? <textarea rows={4} disabled={busy} maxLength={limit} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} className="w-full rounded-xl border p-3 font-normal" />
        : <input required={key === 'name'} type={key === 'phone' ? 'tel' : 'text'} disabled={busy} maxLength={limit} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} className="w-full rounded-xl border p-3 font-normal" />}
    </label>)}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <div className="flex gap-3">
      <button disabled={busy} className="rounded-xl bg-indigo-600 px-5 py-2 font-semibold text-white disabled:opacity-50">{busy ? 'Đang lưu...' : 'Lưu thay đổi'}</button>
      <button type="button" disabled={busy} onClick={() => setEditing(false)} className="rounded-xl border px-5 py-2">Hủy</button>
    </div>
  </form>;
}
