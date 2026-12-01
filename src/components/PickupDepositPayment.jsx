import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { pickupDepositApi } from '../api/pickupDepositApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { money } from '../lib/orderAdapter';
import { pickupClock, pickupNow, pickupDate } from '../lib/pickup';
import { depositLabels, depositEventLabels, depositNeedsPolling, pickupDisputePayload, pickupRefundUpdatePayload } from '../lib/pickupDeposit';
import { payOsCheckoutUrl } from '../lib/codFeeTopUp';
import { destinationPayload, transferLabel } from '../lib/bankTransfer';
import { useApiResource } from '../lib/useApiResource';
import ApiResourceState from './ApiResourceState';

export default function PickupDepositPayment({ row, buyer, onChanged }) {
  const epoch = tokenStorage.epoch(), load = useCallback(async signal => { const data = await pickupDepositApi.get(row.id, signal); return { ...data, clock: pickupClock(data.serverTime) }; }, [row.id]);
  const resource = useApiResource(load), [payment, setPayment] = useState(null), [image, setImage] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [tick, setTick] = useState(0);
  const active = useRef(true), lock = useRef(false), callback = useRef(onChanged); callback.current = onChanged;
  const data = resource.data, reloadDeposit = resource.reload;
  const revision = useRef(null); if (data?.stateVersion) revision.current = data.stateVersion;
  const watching = row.status === 'ACCEPTED' || depositNeedsPolling(data);
  const valid = () => active.current && epoch === tokenStorage.epoch();
  useEffect(() => { active.current = true; const timer = setInterval(() => setTick(t => t + 1), 1000); return () => { active.current = false; clearInterval(timer); }; }, []);
  useEffect(() => {
    let current = true;
    if (payment?.qrCodeData) QRCode.toDataURL(payment.qrCodeData, { width: 280, margin: 3 }).then(url => { if (current) setImage({ data: payment.qrCodeData, url }); }).catch(() => { if (current) setError('Chưa tạo được ảnh QR.'); });
    return () => { current = false; };
  }, [payment?.qrCodeData]);
  useEffect(() => {
    const controller = new AbortController(); let timer;
    async function poll() {
      try { const next = await pickupDepositApi.get(row.id, controller.signal);
        if (!controller.signal.aborted && epoch === tokenStorage.epoch()) {
          if (next.reservationStatus !== row.status || next.status !== (row.depositStatus || 'NOT_STARTED') || next.reviewRequired !== row.depositReviewRequired) callback.current();
          if (next.stateVersion !== revision.current) reloadDeposit();
        }
      } catch { /* Explicit reload remains available on temporary network failure. */ }
      if (!controller.signal.aborted && epoch === tokenStorage.epoch()) timer = setTimeout(poll, 5000);
    }
    if (watching) timer = setTimeout(poll, 5000);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [row.id, row.status, row.depositStatus, row.depositReviewRequired, epoch, reloadDeposit, watching]);
  async function qr() {
    if (lock.current) return; lock.current = true; setBusy(true); setError('');
    try { const result = await pickupDepositApi.qr(row.id, { sessionEpoch: epoch, timeout: 30000 }); if (valid()) setPayment(result); }
    catch (failure) { if (valid()) { setError(getApiError(failure)); callback.current(); } }
    finally { lock.current = false; if (valid()) setBusy(false); }
  }
  const remaining = data?.expiresAt && data.clock ? Math.max(0, Date.parse(data.expiresAt) - pickupNow(data.clock)) : 0;
  void tick;
  return <section className="space-y-3 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">Cọc giữ đồ qua PayOS</h2>
    <p>Cọc {money(row.depositAmount)} · chỉ trả thêm <strong>{money(row.amountAtStore)}</strong> tại shop. Hoa hồng đã nằm trong giá web, không cộng thêm vào hai khoản này.</p>
    <p>{depositLabels[data?.status] || depositLabels[row.depositStatus] || 'Đang tải trạng thái cọc'}</p><ApiResourceState resource={resource} />
    {data?.expiresAt && row.status === 'ACCEPTED' && data.status === 'WAITING' && <p>Hạn cọc: {pickupDate(data.expiresAt)} · còn {Math.ceil(remaining / 1000)} giây.</p>}
    {data?.reviewRequired && <p role="alert" className="rounded-xl bg-amber-50 p-3">Có khoản chuyển cần đối soát. Không chuyển thêm tiền. Có thể gửi tài khoản hoàn cho từng khoản thu bên dưới.</p>}
    {buyer && row.status === 'ACCEPTED' && data?.canPay === true && remaining > 0 && <button disabled={busy} onClick={qr} className="rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white">{busy ? 'Đang tạo…' : 'Mở thanh toán cọc'}</button>}
    {payment && row.status === 'ACCEPTED' && data?.canPay === true && remaining > 0 && <div className="space-y-2"><p>Chỉ thanh toán {money(payment.amount)} một lần. Quay về từ PayOS chưa đồng nghĩa BE đã nhận tiền.</p>{image?.data === payment.qrCodeData && <img alt="QR thanh toán cọc PayOS" src={image.url} width="280" height="280" />}{payOsCheckoutUrl(payment.checkoutUrl) && <a className="text-indigo-700 underline" href={payOsCheckoutUrl(payment.checkoutUrl)} target="_blank" rel="noopener noreferrer">Mở trang PayOS</a>}</div>}
    {buyer && data?.status === 'WAITING' && data.receipts?.length > 0 && <p className="text-amber-900">Lượt này đã phát sinh khoản chuyển cần đối soát. Không thanh toán thêm vào mã cũ; hãy xử lý hoàn tiền, hủy và tạo yêu cầu mới nếu vẫn muốn mua.</p>}
    {row.status === 'COMPLETED' && <p>Khoản cọc trừ hoa hồng {money(row.commissionFee)} chỉ đưa vào số dư rút sau hạn khiếu nại 24 giờ và khi không có tranh chấp/đối soát. Tiền đã thu trực tiếp tại quầy không được cộng vào ví.</p>}
    {data?.releaseAt && <p>Hạn khiếu nại: {pickupDate(data.releaseAt)}</p>}
    {data?.disputeReason && <p>Khiếu nại: {data.disputeReason}</p>}{data?.resolutionNote && <p>Kết quả: {data.resolutionNote}</p>}
    {buyer && data?.canDispute === true && data?.disputeDeadline && Date.parse(data.disputeDeadline) >= pickupNow(data.clock) && <DepositDispute id={row.id} epoch={epoch} onChanged={() => { resource.reload(); callback.current(); }} />}
    {buyer && data?.receipts?.map(receipt => <PickupRefundReceipt key={`${receipt.id}:${receipt.transfer?.version}`} receipt={receipt} epoch={epoch} onChanged={reloadDeposit} />)}
    <DepositTimeline events={data?.events} />
    <button type="button" onClick={() => { resource.reload(); callback.current(); }} className="font-semibold text-indigo-700">Tải lại trạng thái cọc / hoàn tiền</button>{error && <p role="alert" className="text-red-700">{error}</p>}
  </section>;
}
function DepositRefund({ receipt, epoch, onChanged, amend = false }) {
  const [values, setValues] = useState({ bankBin: amend ? receipt.transfer?.bankBin || '' : '', accountNumber: '', accountHolder: amend ? receipt.transfer?.accountHolder || '' : '' }), [review, setReview] = useState(null);
  return <DepositForm epoch={epoch} title={`${amend ? 'Sửa tài khoản nhận hoàn' : 'Gửi tài khoản nhận hoàn'} ${money(receipt.amount)}`} prepare={() => amend ? pickupRefundUpdatePayload(values, receipt.transfer.version) : destinationPayload(values)} review={review} setReview={setReview} submit={body => amend ? pickupDepositApi.updateRefund(receipt.id, body, { sessionEpoch: epoch }) : pickupDepositApi.refund(receipt.id, body, { sessionEpoch: epoch })} onChanged={onChanged}>
    {Object.entries({ bankBin: 'BIN ngân hàng (6 số)', accountNumber: 'Số tài khoản', accountHolder: 'Tên chủ tài khoản người mua' }).map(([key, label]) => <label key={key} className="block">{label}<input required maxLength={key === 'bankBin' ? 6 : key === 'accountNumber' ? 50 : 100} className="block w-full rounded-xl border p-2" value={values[key]} onChange={e => setValues(v => ({ ...v, [key]: e.target.value }))} /></label>)}
  </DepositForm>;
}
function DepositDispute({ id, epoch, onChanged }) {
  const [values, setValues] = useState({ reason: '', evidenceUrl: '' }), [review, setReview] = useState(null);
  return <DepositForm epoch={epoch} title="Gửi khiếu nại trong 24 giờ sau nhận hàng" prepare={() => pickupDisputePayload(values)} review={review} setReview={setReview} submit={body => pickupDepositApi.dispute(id, body, { sessionEpoch: epoch })} onChanged={onChanged}>
    <p>DooSii chỉ giữ và xử lý khoản cọc. Việc trả hàng và tiền đã trả tại quầy cần được đối chiếu với shop.</p>
    <label className="block">Lý do<textarea required maxLength={1000} className="block w-full rounded-xl border p-2" value={values.reason} onChange={e => setValues(v => ({ ...v, reason: e.target.value }))} /></label>
    <label className="block">Liên kết ảnh/video bằng chứng HTTPS<input required type="url" maxLength={2000} className="block w-full rounded-xl border p-2" value={values.evidenceUrl} onChange={e => setValues(v => ({ ...v, evidenceUrl: e.target.value }))} /></label>
  </DepositForm>;
}
function DepositForm({ epoch, title, prepare, review, setReview, submit, onChanged, children }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''); const lock = useRef(false), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function send(event) {
    event.preventDefault(); if (lock.current) return; setError('');
    if (!review) { try { setReview(prepare()); } catch (failure) { setError(failure.message); } return; }
    lock.current = true; setBusy(true);
    try { await submit(review); if (active.current && epoch === tokenStorage.epoch()) onChanged(); }
    catch (failure) { if (active.current && epoch === tokenStorage.epoch()) setError(getApiError(failure)); }
    finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  return <form onSubmit={send} className="space-y-2 border-t pt-3"><h3 className="font-bold">{title}</h3><fieldset disabled={busy || !!review} className="space-y-2">{children}</fieldset>{review && <p className="break-words rounded-xl bg-amber-50 p-3">Xác nhận thông tin: {Object.entries(review).filter(([key]) => ['bankBin', 'accountNumber', 'accountHolder', 'reason', 'evidenceUrl'].includes(key)).map(([, value]) => value).join(' · ')}</p>}<button disabled={busy} className="rounded-xl border px-3 py-2">{review ? 'Xác nhận gửi' : 'Xem lại trước khi gửi'}</button>{review && <button type="button" disabled={busy} onClick={() => setReview(null)}>Sửa thông tin</button>}{error && <p role="alert" className="text-red-700">{error}</p>}</form>;
}

export function DepositTimeline({ events }) {
  if (!events?.length) return null;
  return <section className="space-y-2 border-t pt-3"><h3 className="font-bold">Lịch sử xử lý cọc</h3>{events.map(event => <p key={event.id} className="text-sm text-slate-700">{pickupDate(event.createdAt)} · {depositEventLabels[event.action] || event.action}{event.amount != null && ` · ${money(event.amount)}`} · {event.note}</p>)}</section>;
}
export function PickupRefundReceipt({ receipt, epoch, onChanged }) {
  const [editing, setEditing] = useState(false), transfer = receipt.transfer;
  return <div className="space-y-2 rounded-xl border p-3"><p>Khoản thu #{receipt.id}: {money(receipt.amount)} · {receipt.reference} · {receipt.processingStatus === 'APPLIED' ? 'Đã áp dụng cọc' : 'Cần đối soát'}</p>
    {transfer ? <><p>{transferLabel(transfer)} · {money(transfer.amount)}. Gửi tài khoản hoặc duyệt lệnh chưa đồng nghĩa đã hoàn.</p>
      {transfer.bankBin && <p>BIN {transfer.bankBin} · {transfer.accountNumber} · {transfer.accountHolder}</p>}
      {transfer.status === 'NEEDS_CORRECTION' && <p role="alert" className="text-amber-900">Admin yêu cầu sửa tài khoản. Lệnh chưa được gửi chi; nhập lại thông tin đúng rồi chờ duyệt lại.</p>}
      {transfer.status === 'FAILED' && <p className="text-amber-900">Tiền chưa được ghi nhận hoàn. Admin cần tra cứu lại cùng mã lệnh với cổng chi; không tạo yêu cầu hoặc mã chuyển tiền thứ hai.</p>}
      {transfer.events?.map((event, i) => <p key={i} className="text-sm text-slate-600">{pickupDate(event.createdAt)} · {event.note}</p>)}
      {receipt.canEditDestination && <button type="button" onClick={() => setEditing(v => !v)} className="font-semibold text-indigo-700">{editing ? 'Đóng phần sửa' : 'Sửa tài khoản trước khi gửi chi'}</button>}
      {receipt.canEditDestination && editing && <DepositRefund receipt={receipt} epoch={epoch} onChanged={onChanged} amend />}
    </> : receipt.canRequestRefund && <DepositRefund receipt={receipt} epoch={epoch} onChanged={onChanged} />}
  </div>;
}