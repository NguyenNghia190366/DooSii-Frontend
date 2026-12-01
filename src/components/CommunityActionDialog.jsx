import { useState } from 'react';

export default function CommunityActionDialog({ action, close }) {
  const [reason, setReason] = useState(''); const [error, setError] = useState('');
  return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4"><form role="dialog" aria-modal="true" aria-label={action.title} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl" onSubmit={e => { e.preventDefault(); if (action.onConfirm(reason) !== false) close(); else setError('Không thực hiện được. Kiểm tra quyền hoặc thử lại.'); }}>
    <h2 className="text-xl font-bold text-slate-900">{action.title}</h2>
    {action.requireReason ? <label className="block text-sm font-semibold">Lý do<textarea autoFocus required maxLength={500} rows={4} value={reason} onChange={e => setReason(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 p-3" /></label> : <p className="text-sm text-slate-600">{action.description || 'Nội dung sẽ không còn hiển thị. Cậu muốn tiếp tục?'}</p>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <div className="flex justify-end gap-3"><button type="button" onClick={close} className="rounded-xl border px-4 py-2">Hủy</button><button type="submit" className="rounded-xl bg-doosii-primary px-4 py-2 font-semibold text-white">Xác nhận</button></div>
  </form></div>;
}
