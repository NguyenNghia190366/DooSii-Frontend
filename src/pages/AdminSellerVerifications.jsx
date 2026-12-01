import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import useStore from '../store/useStore';
import { getApplicationMedia } from '../lib/shopApplicationMedia';

const statusText = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Đã từ chối' };

function IdImage({ media, label }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!media?.id) return;
    let active = true;
    let objectUrl = '';
    getApplicationMedia(media.id).then(file => {
      if (!active) return;
      if (!file) throw new Error('Ảnh không còn trên trình duyệt này.');
      objectUrl = URL.createObjectURL(file);
      setUrl(objectUrl);
    }).catch(caught => { if (active) setError(caught.message); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [media?.id]);

  return <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
    {url ? <img src={url} alt={label} className="h-64 w-full object-contain" />
      : <div className="flex h-64 items-center justify-center p-4 text-center text-sm text-slate-500">{error || 'Đang mở ảnh...'}</div>}
    <p className="border-t border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">{label}</p>
  </div>;
}

export default function AdminSellerVerifications() {
  const currentUser = useStore(state => state.currentUser);
  const users = useStore(state => state.users);
  const verifications = useStore(state => state.sellerVerifications || []);
  const reviewSellerVerification = useStore(state => state.reviewSellerVerification);
  const [selectedId, setSelectedId] = useState(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  if (!currentUser) return <Navigate to="/login" replace />;
  if (currentUser.role !== 'Admin') return <Navigate to="/dashboard" replace />;

  const sorted = [...verifications].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const selected = verifications.find(item => item.id === selectedId);
  const owner = users.find(user => user.id === selected?.userId);
  const pendingCount = verifications.filter(item => item.status === 'pending').length;

  const review = async decision => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      if (decision === 'approved') {
        const [front, back] = await Promise.all([
          getApplicationMedia(selected.cccdFront.id),
          getApplicationMedia(selected.cccdBack.id),
        ]);
        if (!front?.type.startsWith('image/') || !back?.type.startsWith('image/')) {
          throw new Error('Không mở được đủ hai ảnh CCCD. Chưa thể duyệt hồ sơ.');
        }
      }
      const result = reviewSellerVerification(selectedId, decision, reason);
      if (!result.success) throw new Error(result.error);
      setReason('');
      setMessage(decision === 'approved' ? 'Đã duyệt hồ sơ. Người dùng có thể Pass đồ.' : 'Đã từ chối hồ sơ và gửi lý do cho người dùng.');
    } catch (caught) {
      setError(caught.message || 'Không thể xét duyệt hồ sơ.');
    } finally {
      setBusy(false);
    }
  };

  return <div className="space-y-6">
    <div>
      <Link to="/dashboard" className="text-sm font-semibold text-indigo-600 hover:underline">← Về bảng điều khiển</Link>
      <h1 className="mt-3 text-3xl font-bold text-slate-900">Xác thực người Pass đồ</h1>
      <p className="mt-2 text-slate-600">{pendingCount} hồ sơ đang chờ duyệt.</p>
    </div>

    {sorted.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">Chưa có hồ sơ xác thực.</div>
      : <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-3">
          {sorted.map(item => {
            const user = users.find(entry => entry.id === item.userId);
            return <button key={item.id} type="button" onClick={() => { setSelectedId(item.id); setError(''); setMessage(''); setReason(''); }}
              className={`block w-full rounded-2xl border bg-white p-4 text-left shadow-sm ${selectedId === item.id ? 'border-indigo-500' : 'border-slate-200 hover:border-indigo-300'}`}>
              <span className="flex items-center justify-between gap-2 font-bold text-slate-800"><span>{user?.fullname || `Người dùng #${item.userId}`}</span><span className="text-xs text-indigo-600">{statusText[item.status]}</span></span>
              <span className="mt-2 block text-sm text-slate-500">Gửi lúc {new Date(item.createdAt).toLocaleString('vi-VN')} · CCCD ••••{item.cccd.slice(-4)}</span>
            </button>;
          })}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {!selected ? <div className="flex h-full min-h-48 flex-col items-center justify-center text-slate-500"><ShieldCheck className="mb-3 h-10 w-10" />Chọn hồ sơ để xem và xét duyệt.</div>
            : <div className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{owner?.fullname || `Người dùng #${selected.userId}`}</h2>
                <p className="mt-1 text-sm text-slate-500">{owner?.email} · {statusText[selected.status]}</p>
              </div>
              <div><p className="text-sm text-slate-500">Số CCCD</p><p className="mt-1 font-mono text-lg font-bold text-slate-900">{selected.cccd}</p></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <IdImage key={`${selected.id}-front`} media={selected.cccdFront} label="Mặt trước CCCD" />
                <IdImage key={`${selected.id}-back`} media={selected.cccdBack} label="Mặt sau CCCD" />
              </div>
              {selected.rejectionReason && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">Lý do từ chối: {selected.rejectionReason}</p>}
              {message && <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{message}</p>}
              {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
              {selected.status === 'pending' && <div className="space-y-3 border-t border-slate-200 pt-5">
                <button type="button" onClick={() => review('approved')} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-5 py-3 font-bold text-white hover:bg-green-700 disabled:opacity-60"><CheckCircle2 className="h-5 w-5" />Duyệt hồ sơ</button>
                <label className="block text-sm font-semibold text-slate-700">Lý do từ chối
                  <textarea className="mt-2 w-full rounded-xl border border-slate-300 p-3 outline-none focus:border-red-400" rows={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} placeholder="Cho người dùng biết cần sửa gì" />
                </label>
                <button type="button" onClick={() => review('rejected')} disabled={busy} className="inline-flex items-center gap-2 rounded-xl border border-red-300 px-5 py-3 font-bold text-red-700 hover:bg-red-50 disabled:opacity-60"><XCircle className="h-5 w-5" />Từ chối</button>
              </div>}
            </div>}
        </div>
      </div>}
  </div>;
}
