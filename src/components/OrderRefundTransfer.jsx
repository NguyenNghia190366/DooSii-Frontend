import { useCallback, useEffect, useRef, useState } from 'react';
import { bankTransferApi } from '../api/bankTransferApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { useApiResource } from '../lib/useApiResource';
import { destinationPayload, transferLabel } from '../lib/bankTransfer';
import { money } from '../lib/orderAdapter';
import ApiResourceState from './ApiResourceState';

export default function OrderRefundTransfer({ order, user }) {
  if (order.paymentMethod !== 'PAYOS' || order.status !== 'REFUNDED' || String(order.buyerId) !== String(user.id)) return null;
  return <Refund key={`${order.id}:${user.id}:${tokenStorage.epoch()}`} order={order} />;
}
function Refund({ order }) {
  const load = useCallback(signal => bankTransferApi.refund(order.id, signal), [order.id]);
  const resource = useApiResource(load);
  const [values, setValues] = useState({ bankBin: '', accountNumber: '', accountHolder: '' });
  const [review, setReview] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function submit(event) {
    event.preventDefault(); if (lock.current) return; setError('');
    let body; try { body = destinationPayload(values); } catch (failure) { setError(failure.message); return; }
    if (!review) { setReview(body); return; }
    const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true);
    try { await bankTransferApi.requestRefund(order.id, review, { sessionEpoch: epoch }); if (active.current && epoch === tokenStorage.epoch()) resource.reload(); }
    catch (failure) { if (active.current && epoch === tokenStorage.epoch()) setError(getApiError(failure)); }
    finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  return <section className="space-y-4 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">Hoàn tiền về ngân hàng</h2><p>Quyết định hoàn tiền đã được ghi nhận. Cung cấp tài khoản của người mua để Admin đối chiếu trước khi duyệt lệnh chi. Gửi tài khoản chưa đồng nghĩa đã nhận tiền.</p><button onClick={resource.reload} disabled={busy}>Tải lại kết quả hoàn tiền</button><ApiResourceState resource={resource} />
    {resource.data ? <div><p className="font-bold">{transferLabel(resource.data)} · {money(resource.data.amount)}</p><p>{resource.data.bankBin} · {resource.data.accountNumber} · {resource.data.accountHolder}</p>{resource.data.events?.map((e, i) => <p key={i}>{e.note}</p>)}</div> : !resource.loading && !resource.error && <form onSubmit={submit} className="space-y-3"><fieldset disabled={busy || !!review}>{[['bankBin','Mã BIN ngân hàng (6 số)',6],['accountNumber','Số tài khoản',50],['accountHolder','Tên chủ tài khoản',100]].map(([key,label,max]) => <label key={key} className="mb-3 block">{label}<input required maxLength={max} value={values[key]} onChange={e => setValues({ ...values, [key]: e.target.value })} className="block w-full rounded-xl border p-3" /></label>)}</fieldset>{review && <p className="rounded-xl bg-amber-50 p-3">Kiểm tra {review.bankBin} · {review.accountNumber} · {review.accountHolder}. Sau khi gửi, tài khoản được chốt cho lệnh hoàn này.</p>}{error && <p role="alert" className="text-red-700">{error}</p>}<button disabled={busy} className="rounded-xl border px-4 py-2">{busy ? 'Đang gửi…' : review ? 'Xác nhận tài khoản nhận hoàn' : 'Kiểm tra tài khoản'}</button>{review && <button type="button" disabled={busy} onClick={() => setReview(null)} className="ml-4">Sửa lại</button>}</form>}
  </section>;
}
