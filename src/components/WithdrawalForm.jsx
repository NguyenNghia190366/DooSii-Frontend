import { useEffect, useRef, useState } from 'react';
import { walletApi } from '../api/walletApi.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { getApiError } from '../api/axiosClient.js';
import { withdrawalPayload } from '../lib/withdrawal.js';
import { money } from '../lib/orderAdapter.js';
import { canRequestWithdrawal } from '../lib/unifiedWallet.js';

export default function WithdrawalForm({ wallet, history, onChanged, personal = false }) {
  const [values, setValues] = useState({ bankName: '', bankBin: '', accountNumber: '', accountHolder: '', amount: '' });
  const [review, setReview] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState(''), [uncertain, setUncertain] = useState(false);
  const request = useRef(null), active = useRef(true), lock = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const ready = canRequestWithdrawal(wallet, history);
  async function submit(event) {
    event.preventDefault(); if (lock.current) return; setError(''); setMessage('');
    let body;
    try {
      body = request.current || withdrawalPayload(values, crypto.randomUUID());
      if (!request.current && (!ready || (review || body).amount > wallet.availableBalance)) throw new Error('Ví đã thay đổi hoặc chưa đủ điều kiện rút. Tải lại ví và kiểm tra số dư.');
      if (!review) { if (!ready) throw new Error('Tải lại ví và kiểm tra số dư hoặc yêu cầu đang chờ.'); if (body.amount > wallet.availableBalance) throw new Error('Số tiền vượt số dư khả dụng.'); setReview(body); return; }
    } catch (caught) { setError(caught.message); return; }
    body = request.current || review; request.current = body;
    const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true);
    try {
      const result = await walletApi.withdraw(body, { sessionEpoch: epoch });
      if (!active.current || epoch !== tokenStorage.epoch()) return;
      setMessage(`Đã ghi nhận yêu cầu #${result.id}. Hãy xem trạng thái trong lịch sử.`); setReview(null); setUncertain(false); request.current = null; setValues({ bankName: '', bankBin: '', accountNumber: '', accountHolder: '', amount: '' }); onChanged();
    } catch (caught) {
      if (!active.current || epoch !== tokenStorage.epoch()) return;
      const unknown = !caught.response || caught.response.status >= 500;
      setUncertain(unknown); setError(unknown ? 'Chưa xác định kết quả gửi. Tải lại lịch sử để kiểm tra; nếu gửi lại, hệ thống dùng cùng mã yêu cầu để tránh tạo trùng.' : getApiError(caught));
      if (!unknown) { request.current = null; setReview(null); onChanged(); }
    } finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  return <section id="withdrawal" className="scroll-mt-6 space-y-4 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">Rút về ngân hàng</h2>{personal && <p className="rounded-xl bg-indigo-50 p-3">Người PASS cần BIN ngân hàng và tên chủ tài khoản trùng họ tên CCCD đã duyệt (có thể nhập không dấu). Admin kiểm tra thông tin ngân hàng riêng cho từng yêu cầu; duyệt CCCD không đồng nghĩa đã xác thực tài khoản ngân hàng.</p>}<p className="text-sm text-slate-600">Chỉ rút từ tiền bán khả dụng. Tối thiểu 50.000đ, tối đa 100.000.000đ mỗi yêu cầu; mỗi người bán chỉ có một yêu cầu đang chờ. Sau duyệt, yêu cầu được xếp hàng chi; chỉ kết quả ngân hàng thành công mới xác nhận đã chuyển tiền.</p>
    {!ready && !review && <p>Chưa thể gửi: cần tải được ví và lịch sử, đủ số dư khả dụng và không có yêu cầu đang chờ.</p>}
    <form onSubmit={submit} className="space-y-4"><fieldset disabled={busy || !!review || !ready} className="grid gap-4 sm:grid-cols-2">{[['bankName', 'Ngân hàng', 100], ['bankBin', 'Mã BIN ngân hàng (6 số)', 6], ['accountNumber', 'Số tài khoản', 50], ['accountHolder', 'Tên chủ tài khoản', 100], ['amount', 'Số tiền (VND)', 9]].map(([name, label, length]) => <label key={name} className="grid gap-2">{label}<input required autoComplete="off" maxLength={length} inputMode={name === 'amount' || name === 'accountNumber' ? 'numeric' : 'text'} value={values[name]} onChange={event => { setValues({ ...values, [name]: event.target.value }); setMessage(''); }} className="rounded-xl border p-3 disabled:bg-slate-50" /></label>)}</fieldset>
      {review && <div className="space-y-2 rounded-xl bg-amber-50 p-4"><h3 className="font-bold">Kiểm tra trước khi gửi</h3><p className="break-words">{review.bankName} · {review.accountNumber} · {review.accountHolder}</p><p className="font-bold">{money(review.amount)}</p><p>Gửi yêu cầu sẽ giữ khoản này khỏi số dư khả dụng trong khi chờ xử lý.</p></div>}
      {error && <p role="alert" className="text-red-700">{error}</p>}{message && <p role="status" className="text-emerald-700">{message}</p>}
      <div className="flex flex-wrap gap-3"><button disabled={busy || !ready && !uncertain} className="rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:opacity-40">{busy ? 'Đang gửi…' : review ? uncertain ? 'Gửi lại cùng yêu cầu' : 'Xác nhận gửi yêu cầu' : 'Xem lại yêu cầu'}</button>{review && !uncertain && <button type="button" disabled={busy} onClick={() => setReview(null)} className="rounded-xl border px-4 py-3">Sửa thông tin</button>}</div>
    </form></section>;
}
