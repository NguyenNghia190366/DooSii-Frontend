import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { codFeeWalletApi } from '../api/codFeeWalletApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { useApiResource } from '../lib/useApiResource';
import { money, dateLabel } from '../lib/orderAdapter';
import { topUpRequest, topUpLabels, payOsCheckoutUrl } from '../lib/codFeeTopUp';
import ApiResourceState from './ApiResourceState';

export default function CodFeeTopUp({ onCredited }) {
  const [amount, setAmount] = useState('50000'), [selected, setSelected] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false), active = useRef(true), request = useRef({ amount: '', id: '' });
  const load = useCallback(signal => codFeeWalletApi.topUps(signal), []);
  const recent = useApiResource(load);
  const { reload: reloadRecent } = recent;
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const selectedId = selected?.id, selectedStatus = selected?.status;
  useEffect(() => {
    if (!selectedId || !['PENDING', 'CREATING'].includes(selectedStatus)) return;
    const controller = new AbortController(); const epoch = tokenStorage.epoch();
    const poll = async () => {
      try { const value = await codFeeWalletApi.topUp(selectedId, controller.signal); if (!controller.signal.aborted && tokenStorage.epoch() === epoch) { setSelected(value); if (value.status !== selectedStatus) { reloadRecent(); if (value.status === 'CREDITED') onCredited(); } } }
      catch (e) { if (!controller.signal.aborted && tokenStorage.epoch() === epoch) setError(e.response?.data?.message || getApiError(e)); }
    };
    const timer = setInterval(poll, 5000); poll();
    return () => { controller.abort(); clearInterval(timer); };
  }, [selectedId, selectedStatus, onCredited, reloadRecent]);
  async function create(existing) {
    if (lock.current) return;
    const epoch = tokenStorage.epoch();
    try {
      let body;
      if (existing) body = topUpRequest(existing.amount, existing.clientRequestId);
      else {
        if (request.current.amount !== amount) request.current = { amount, id: crypto.randomUUID() };
        body = topUpRequest(amount, request.current.id);
      }
      lock.current = true; setBusy(true); setError('');
      const value = await codFeeWalletApi.createTopUp(body, { sessionEpoch: epoch });
      request.current = { amount: '', id: '' };

      if (active.current && tokenStorage.epoch() === epoch) { setSelected(value); reloadRecent(); if (value.status === 'CREDITED') onCredited(); }
    } catch (e) { if (active.current && tokenStorage.epoch() === epoch) { setError(e.response?.data?.message || e.message || getApiError(e)); reloadRecent(); } }
    finally { lock.current = false; if (active.current && tokenStorage.epoch() === epoch) setBusy(false); }
  }
  const pending = recent.data?.find(row => ['CREATING', 'PENDING'].includes(row.status));
  return <section id="cod-fee-top-up" className="scroll-mt-6 space-y-4 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">Nạp tiền PayOS</h2>
    <p>Tiền nạp dùng trả phí COD và giữ món tại shop, chưa được rút. Số dư chỉ cập nhật khi DooSii xác nhận tiền từ PayOS.</p>
    <div className="flex flex-wrap gap-2">{[50000, 100000, 200000, 500000].map(value => <button type="button" disabled={busy} key={value} onClick={() => setAmount(String(value))} className="rounded-xl border px-4 py-2">{money(value)}</button>)}</div>
    <label className="block font-semibold">Số tiền muốn nạp (₫)<input type="number" min="10000" max="5000000" step="1" value={amount} disabled={busy} onChange={e => setAmount(e.target.value)} className="mt-2 block w-full rounded-xl border p-3" /></label>
    <p className="text-sm text-slate-500">Từ 10.000đ đến 5.000.000đ mỗi lần. Liên kết có hạn 15 phút; hãy kiểm tra đúng số tiền và nội dung trước khi chuyển.</p>
    <button disabled={busy || !recent.data || !!pending} onClick={() => create()} className="rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white disabled:opacity-40">{busy ? 'Đang tạo yêu cầu…' : 'Tạo thanh toán PayOS'}</button>
    {pending && <p role="status">Đang có yêu cầu nạp #{pending.id} chờ xử lý. Mở lại trong lịch sử bên dưới để thanh toán hoặc kiểm tra kết quả.</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <ApiResourceState resource={recent} />
    <button onClick={reloadRecent} disabled={busy || recent.loading} className="rounded-xl border px-4 py-2">Tải lại lịch sử nạp</button>
    {selected && <TopUpStatus row={selected} />}
    <h3 className="font-bold">20 yêu cầu nạp gần nhất</h3>
    {recent.data && !recent.data.length && <p>Chưa có yêu cầu nạp.</p>}
    <div className="divide-y">{recent.data?.map(row => <article key={row.id} className="space-y-2 py-3"><p>#{row.id} · {money(row.amount)} · {topUpLabels[row.status]}</p><button className="mr-4 text-indigo-700 underline" disabled={busy} onClick={() => { setSelected(row); if (row.status === 'CREDITED') onCredited(); }}>Xem / kiểm tra</button>{row.status === 'CREATING' && <button disabled={busy} onClick={() => create(row)} className="text-indigo-700 underline">Thử lại tạo thanh toán</button>}</article>)}</div>
  </section>;
}
export function TopUpStatus({ row }) {
  const payment = row.payment;
  const [image, setImage] = useState(null);
  useEffect(() => {
    let live = true;
    if (payment?.qrCodeData) QRCode.toDataURL(payment.qrCodeData, { width: 280, margin: 4 }).then(url => { if (live) setImage({ data: payment.qrCodeData, url }); }).catch(() => {});
    return () => { live = false; };
  }, [payment?.qrCodeData]);
  const checkout = payOsCheckoutUrl(payment?.checkoutUrl);
  return <div className="space-y-3 rounded-xl bg-indigo-50 p-4" aria-live="polite"><h3 className="font-bold">Yêu cầu nạp #{row.id}: {topUpLabels[row.status]}</h3><p>Số tiền: {money(row.amount)}</p>
    {row.status === 'CREDITED' && <p>Đã cộng tiền vào ví phí lúc {dateLabel(row.creditedAt)}.</p>}
    {row.reviewRequired && <p role="alert">Có giao dịch cần đối soát. Không chuyển thêm tiền; liên hệ DooSii với mã nạp #{row.id}.</p>}
    {row.status === 'EXPIRED' && <p>Không chuyển vào mã đã hết hạn. Nếu đã chuyển nhưng chưa được cộng ví, hãy liên hệ DooSii để đối soát.</p>}
    {row.status === 'PENDING' && !row.reviewRequired && payment && <><p>Hạn thanh toán: {dateLabel(row.expiresAt)}</p>{image && image.data === payment.qrCodeData && <img src={image.url} width="280" height="280" alt="QR nạp ví phí COD từ PayOS" />}<p>{payment.accountName} · {payment.accountNumber}</p><p>Nội dung: {payment.transferContent}</p>{checkout && <a className="font-bold text-indigo-700 underline" href={checkout} target="_blank" rel="noopener noreferrer">Mở trang thanh toán PayOS</a>}</>}
  </div>;
}
