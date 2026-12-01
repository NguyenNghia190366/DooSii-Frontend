import { useEffect, useRef, useState } from 'react';
import { pickupApi } from '../api/pickupApi.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { pickupError } from '../lib/pickup.js';

export default function PickupCode({ id, epoch, disabled }) {
  const [code, setCode] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const pending = useRef(false), generation = useRef(0), request = useRef(null), active = useRef(true);
  function hide() { generation.current++; request.current?.abort(); pending.current = false; setCode(''); setBusy(false); }
  useEffect(() => {
    active.current = true;
    const stopPending = () => request.current?.abort();
    const hidden = () => { if (document.hidden) hide(); };
    window.addEventListener('blur', hide); document.addEventListener('visibilitychange', hidden);
    return () => { active.current = false; stopPending(); window.removeEventListener('blur', hide); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  useEffect(() => { if (!code) return; const timer = setTimeout(hide, 60000); return () => clearTimeout(timer); }, [code]);
  async function reveal() {
    if (pending.current || disabled) return;
    pending.current = true; setBusy(true); setError(''); const attempt = ++generation.current;
    const controller = new AbortController(); request.current = controller;
    const valid = () => active.current && generation.current === attempt && tokenStorage.epoch() === epoch;
    try {
      const result = await pickupApi.code(id, { signal: controller.signal, sessionEpoch: epoch });
      if (Number(result.reservationId) !== Number(id) || !/^\d{6}$/.test(result.pickupCode)) throw new Error('Invalid code response');
      if (valid()) setCode(result.pickupCode);
    } catch (caught) { if (valid() && !controller.signal.aborted) setError(pickupError(caught)); }
    finally { if (valid()) { pending.current = false; setBusy(false); } }
  }
  return <section className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-5" aria-label="Mã nhận riêng của bạn"><h2 className="text-xl font-bold">Mã nhận của bạn</h2><p>Đưa mã cho shop để kiểm tra quyền nhận lượt giữ trước khi thanh toán phần còn lại. Mã đúng chưa xác nhận đã trả tiền hoặc nhận món, và không thay thế giấy tờ định danh. Sau đó kiểm tra món, đồng ý nhận rồi thanh toán tại quầy. Mã tự ẩn sau một phút hoặc khi rời cửa sổ.</p>
    {code ? <><p aria-label="Mã nhận hàng" className="break-all text-4xl font-bold tracking-widest">{code}</p><button type="button" className="rounded-xl border bg-white px-4 py-2" onClick={hide}>Ẩn mã nhận</button></> : <button type="button" disabled={busy || disabled} className="rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-50" onClick={reveal}>{busy ? 'Đang đọc mã…' : 'Xem mã nhận'}</button>}
    {error && <p role="alert" className="text-red-800">{error}</p>}
  </section>;
}
