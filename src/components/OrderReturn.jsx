import { useCallback, useRef, useState } from 'react';
import { returnApi } from '../api/returnApi';
import { getApiError } from '../api/axiosClient';
import { tokenStorage } from '../api/tokenStorage';
import { uploadImage, imageAccept } from '../api/uploadApi';
import { useApiResource } from '../lib/useApiResource';
import { dateLabel, money, serverDate } from '../lib/orderAdapter';
import { returnActions, returnEventLabels, returnNextStep } from '../lib/returnProgress';
import { shippingSettingsApi } from '../api/shippingSettingsApi';
import { safeHttpsUrl } from '../lib/safeUrl';

const labels = { REQUESTED: 'Chờ người bán phản hồi', APPROVED: 'Đã duyệt · chờ gửi trả', REJECTED: 'Đã từ chối', RETURN_SHIPPED: 'Đang gửi trả', RETURN_RECEIVED: 'Người bán đã nhận hàng', REFUND_PENDING: 'Chờ người mua xác nhận tiền', REFUND_COMPLETED: 'Đã xác nhận hoàn tiền', ADMIN_REVIEW: 'Admin đang xem xét' };
const field = 'w-full rounded-xl border px-3 py-2';

export default function OrderReturn({ order, user, onChanged = () => {} }) {
  const online = order.paymentMethod === 'PAYOS';
  const loadProvinces = useCallback(signal => shippingSettingsApi.provinces(signal), []);
  const provinces = useApiResource(loadProvinces, online);
  const load = useCallback(signal => returnApi.get(order.id, signal), [order.id]);
  const resource = useApiResource(load, true, user.id);
  const initialForm = { note: '', evidenceUrl: '', carrier: '', trackingCode: '', feePayer: 'SELLER', refundAmount: '', returnRecipientName: '', returnPhone: '', returnProvinceCode: order.senderProvinceCode || '', returnAddress: order.senderAddressSnapshot || '', returnShippingFee: '' };
  const [form, setForm] = useState(initialForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [action, setAction] = useState('');
  const [file, setFile] = useState(null);
  const uploaded = useRef(new Map());
  const pending = useRef(false);
  const r = resource.data;
  let evidence = [];
  try { evidence = JSON.parse(r?.evidenceJson || '[]'); if (!Array.isArray(evidence)) evidence = []; } catch { evidence = []; }
  const buyer = String(order.buyerId) === String(user.id);
  const seller = String(order.sellerId) === String(user.id);
  const admin = user.role === 'Admin' && !buyer && !seller;
  const deadline = serverDate(order.deliveredAt)?.getTime() + (online ? 24 : 48) * 60 * 60 * 1000;
  async function submit(event) {
    event.preventDefault(); if (pending.current) return;
    let manualEvidenceUrl = '';
    if (['create', 'refund-proof'].includes(action) && !file) {
      const trimmedUrl = form.evidenceUrl.trim();
      if (trimmedUrl) {
        const validated = safeHttpsUrl(trimmedUrl);
        if (!validated) {
          setError('Liên kết bằng chứng phải là URL https:// hợp lệ (tối đa 500 ký tự).');
          return;
        }
        manualEvidenceUrl = validated;
      }
    }
    pending.current = true; setBusy(true); setError('');
    const epoch = tokenStorage.epoch();
    try {
      let evidenceUrl = manualEvidenceUrl;
      if (['create', 'refund-proof'].includes(action) && file) {
        let result = uploaded.current.get(file);
        if (!result) { result = await uploadImage(file, 'disputes', { sessionEpoch: epoch }); uploaded.current.set(file, result); }
        if (epoch !== tokenStorage.epoch()) throw new Error('Phiên đăng nhập đã thay đổi.');
        evidenceUrl = result.url;
      }
      const body = { ...form, evidenceUrl, refundAmount: online ? order.totalAmount : form.refundAmount === '' ? null : Number(form.refundAmount), returnShippingFee: form.returnShippingFee === '' ? null : Number(form.returnShippingFee), version: r?.version, orderVersion: order.version };
      if (action === 'create') await returnApi.create(order.id, body, { sessionEpoch: epoch });
      else await returnApi.change(order.id, action, body, { sessionEpoch: epoch });
      if (epoch === tokenStorage.epoch()) { setAction(''); setFile(null); setForm(initialForm); resource.reload(); onChanged(); }
    } catch (e) { if (epoch === tokenStorage.epoch()) setError(getApiError(e)); } finally { pending.current = false; setBusy(false); }
  }
  const role = admin ? 'admin' : buyer && user.role !== 'Banned' ? 'buyer' : seller && user.role !== 'Banned' ? 'seller' : 'other';
  const deadlinePassed = Boolean(deadline) && Date.now() > deadline;
  const actions = returnActions({ request: r, role, orderStatus: order.status, canCreate: !resource.loading && !resource.error && (online ? ['IN_TRANSIT','COMPLETED_RELEASED','DISPUTED'].includes(order.status) : order.paymentMethod === 'COD' && order.status === 'COD_COMPLETED') && Boolean(deadline) && !deadlinePassed });
  const notes = ['create', 'reject', 'escalate', 'inspect', 'admin-approve', 'admin-reject', 'admin-resume', 'admin-confirm-refund', 'admin-refund'];
  const proof = ['create', 'refund-proof'];
  const decision = ['approve', 'admin-approve'];
  const update = (key, value) => setForm(old => ({ ...old, [key]: value }));
  return <section className="space-y-3 rounded-2xl border bg-white p-6"><h2 className="text-xl font-bold">Trả hàng và hoàn tiền</h2>
    {resource.error && <p role="alert">Không thể tải yêu cầu trả hàng. Hãy thử tải lại trang.</p>}
    <button type="button" disabled={busy} className="text-indigo-700 underline" onClick={() => { resource.reload(); onChanged(); }}>Tải lại hồ sơ trả hàng</button>
    {online && r && <p className="rounded-xl bg-indigo-50 p-3">{r.status === 'REFUND_PENDING' ? 'Chờ lệnh chi ngân hàng xác nhận thành công.' : 'Hồ sơ trả hàng online: tiền được giữ trong khi xử lý.'} {r.refundTransfer && `Lệnh hoàn #${r.refundTransfer.id}: ${r.refundTransfer.status === 'SUCCEEDED' ? 'Đã chuyển thành công theo cổng chi' : 'Chưa có xác nhận chi thành công'}.`}</p>}
    {r?.returnAddress && <section className="rounded-xl border p-3"><h3 className="font-semibold">Nơi nhận hàng trả đã chốt</h3><p>{r.returnRecipientName} · {r.returnPhone}</p><p>{r.returnAddress} · {provinces.data?.find(p => p.code === r.returnProvinceCode)?.name || r.returnProvinceCode}</p><p>Cước gửi trả: {money(r.returnShippingFee)} · {r.shippingFeePayer === 'BUYER' ? 'Người mua' : 'Người bán'} chịu và thanh toán riêng.</p></section>}
    {!r && <p>Đơn {online ? 'online có thể yêu cầu trong 24 giờ sau xác nhận nhận hàng; tiền sẽ đóng băng' : 'COD có thể yêu cầu trong 48 giờ từ ghi nhận giao thành công'}. {deadline ? `Hạn yêu cầu: ${dateLabel(new Date(deadline).toISOString())}.` : ''} Phí trả hàng do bên có lỗi chịu; Admin xử lý bất đồng. Máy chủ sẽ kiểm tra thời hạn khi gửi.</p>}
    {!r && deadlinePassed && buyer && order.paymentMethod === 'COD' && order.status === 'COD_COMPLETED' && <p role="status" className="rounded-xl bg-amber-50 p-3 text-amber-900">Theo thời gian trên thiết bị, đơn đã quá hạn yêu cầu trả hàng. Nếu thời gian không chính xác hoặc cần hỗ trợ, hãy liên hệ DooSii.</p>}
    {r && <><p className="font-semibold">{online && r.status === 'REFUND_PENDING' ? 'Chờ hoàn qua ngân hàng' : labels[r.status] || r.status}</p><p>Lý do: {r.reason}</p><p>Ngày yêu cầu: {dateLabel(r.createdAt)}</p>{r.sellerNote && <p>Phản hồi người bán: {r.sellerNote}</p>}{r.adminNote && <p>Phản hồi Admin: {r.adminNote}</p>}{r.refundAmount != null && <p>Số tiền dự kiến hoàn: {money(r.refundAmount)} · Bên chịu phí trả hàng: {r.shippingFeePayer === 'BUYER' ? 'Người mua' : 'Người bán'}</p>}{r.returnTrackingCode && <p>Vận đơn trả: {r.returnCarrier} · {r.returnTrackingCode}</p>}{safeHttpsUrl(r.refundEvidenceUrl) && <p><a className="text-indigo-700 underline" href={safeHttpsUrl(r.refundEvidenceUrl)} target="_blank" rel="noopener noreferrer">Xem bằng chứng hoàn tiền</a></p>}<p className="text-sm text-slate-600">Chỉ xác nhận đã nhận tiền sau khi kiểm tra tài khoản hoặc nhận tiền thực tế.</p></>}
    {r && <><p role="status" className="rounded-xl bg-blue-50 p-3 text-blue-900">{returnNextStep(r.status, admin ? 'admin' : buyer ? 'buyer' : 'seller', online)}</p><p className="text-sm text-slate-600">{online ? 'Đơn online hoàn toàn bộ tổng đã thanh toán; phí gửi trả do bên đã chốt tự thanh toán riêng, không tự cộng/trừ vào tiền hoàn. Duyệt hoàn chưa đồng nghĩa đã chuyển tiền.' : 'Trạng thái hoàn tất COD ghi nhận lần giao ban đầu; tiến trình trả/hoàn theo dõi ở đây.'}</p></>}
    {r?.inspectionNote && <p>Tình trạng hàng trả: {r.inspectionNote}</p>}
    {r?.restockDecision && <p>Quyết định: {r.restockDecision === 'RELISTED' ? 'Đã mở lại trạng thái bán' : 'Chưa mở bán lại; người bán có thể quyết định sau'}. Việc hiển thị sản phẩm hoặc bài PASS vẫn theo cài đặt hiện tại.</p>}
    {evidence.map(url => safeHttpsUrl(url)).filter(Boolean).map(url => <p key={url}><a className="text-indigo-700 underline" href={url} target="_blank" rel="noopener noreferrer">Xem bằng chứng người mua</a></p>)}
    {r?.events?.length > 0 && <details><summary>Lịch sử xử lý</summary><ul>{r.events.map((event, index) => <li key={`${event.action}-${index}`}>{dateLabel(event.createdAt)} · {returnEventLabels[event.action] || event.action}{event.note ? ` · ${event.note}` : ''}</li>)}</ul></details>}
    <div className="flex flex-wrap gap-2">{actions.map(([key, label]) => <button key={key} type="button" className="rounded-xl border border-indigo-300 px-4 py-2 text-indigo-700" onClick={() => { setAction(key); setError(''); }}>{label}</button>)}</div>
    {action && <form onSubmit={submit} className="space-y-3 rounded-xl bg-slate-50 p-4"><h3 className="font-semibold">{actions.find(([key]) => key === action)?.[1]}</h3>
      {action === 'confirm-refund' && <p className="rounded-xl bg-amber-50 p-3">Hãy kiểm tra thực tế đã nhận đủ {money(r.refundAmount)} trước khi xác nhận.</p>}
      {action === 'receive' && <p className="rounded-xl bg-amber-50 p-3">Chỉ xác nhận khi bạn đã nhận lại kiện hàng.</p>}
      {action === 'inspect' && <p>Ghi rõ tình trạng thực tế; nếu có bất đồng, hãy chọn nhờ Admin xử lý.</p>}
      {action === 'admin-refund' && <p>Chỉ duyệt khi đã đối chiếu hàng nhận lại và ghi nhận kiểm tra. Khách sẽ gửi tài khoản nhận hoàn; lệnh chi còn cần duyệt và xác nhận ngân hàng.</p>}
      {action === 'admin-reject' && online && <p>Từ chối trả hàng sẽ phân xử cho người bán và giải phóng ký quỹ. Hãy kiểm tra đầy đủ bằng chứng trước khi xác nhận.</p>}
      {action === 'keep' && <p>Món vẫn chưa mở bán. Bạn có thể quay lại đơn này để mở bán sau.</p>}
      {action === 'relist' && <p>Chỉ tiếp tục nếu món có thể bán lại. Trạng thái ẩn/hiển thị của sản phẩm hoặc bài PASS không tự thay đổi; món đang thuộc đơn hoặc lượt giữ khác sẽ không được mở lại.</p>}
      {notes.includes(action) && <label className="block">Lý do hoặc giải trình *<textarea className={field} required maxLength={1000} value={form.note} onChange={e => update('note', e.target.value)} /></label>}
      {proof.includes(action) && <><label className="block">Ảnh bằng chứng<input className={field} type="file" accept={imageAccept} onChange={e => setFile(e.target.files?.[0] || null)} /></label><p className="text-sm text-slate-600">Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB, hoặc nhập liên kết HTTPS. Che số tài khoản và thông tin cá nhân trước khi tải ảnh; bất kỳ ai có liên kết ảnh đều có thể xem.</p><label className="block">Liên kết HTTPS bằng chứng<input className={field} type="url" required={!file} maxLength={500} value={form.evidenceUrl} onChange={e => update('evidenceUrl', e.target.value)} /></label></>}
      {action === 'ship' && <><label className="block">Đơn vị vận chuyển *<input className={field} required maxLength={100} value={form.carrier} onChange={e => update('carrier', e.target.value)} /></label><label className="block">Mã vận đơn *<input className={field} required maxLength={100} value={form.trackingCode} onChange={e => update('trackingCode', e.target.value)} /></label></>}
      {decision.includes(action) && <><label className="block">Bên chịu phí trả hàng<select className={field} value={form.feePayer} onChange={e => update('feePayer', e.target.value)}><option value="SELLER">Người bán</option><option value="BUYER">Người mua</option></select></label><label className="block">Số tiền hoàn (đồng) *<input className={field} type="number" required min="1" max={order.totalAmount} step="1" readOnly={online} value={online ? order.totalAmount : form.refundAmount} onChange={e => update('refundAmount', e.target.value)} /></label></>}
      {online && decision.includes(action) && <><p>Online hoàn toàn bộ tiền đơn; cước gửi trả thanh toán riêng.</p><label className="block">Người nhận hàng trả<input required maxLength={256} className={field} value={form.returnRecipientName} onChange={e=>update('returnRecipientName',e.target.value)} /></label><label className="block">Điện thoại nhận hàng trả<input required type="tel" maxLength={20} className={field} value={form.returnPhone} onChange={e=>update('returnPhone',e.target.value)} /></label><label className="block">Tỉnh/thành nhận trả<select required className={field} value={form.returnProvinceCode} onChange={e=>update('returnProvinceCode',e.target.value)}><option value="">Chọn tỉnh/thành</option>{provinces.data?.map(p=><option key={p.code} value={p.code}>{p.name}</option>)}</select></label><label className="block">Địa chỉ nhận trả<textarea required maxLength={500} className={field} value={form.returnAddress} onChange={e=>update('returnAddress',e.target.value)} /></label><label className="block">Cước gửi trả (₫)<input required type="number" min="0" max="100000000" step="1" className={field} value={form.returnShippingFee} onChange={e=>update('returnShippingFee',e.target.value)} /></label></>}
      {error && <p role="alert" className="text-red-700">{error}</p>}<div className="flex gap-2"><button disabled={busy} className="rounded-xl bg-indigo-700 px-4 py-2 text-white">{busy ? 'Đang lưu…' : 'Xác nhận'}</button><button type="button" disabled={busy} onClick={() => setAction('')} className="rounded-xl border px-4 py-2">Hủy</button></div>
    </form>}
  </section>;
}
