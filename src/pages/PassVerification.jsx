import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Clock3, RefreshCw, ShieldCheck, TriangleAlert, Wallet } from 'lucide-react';
import useStore from '../store/useStore';
import { passVerificationApi } from '../api/passVerificationApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { usePassVerification } from '../lib/passVerificationContext';
import { verificationForm } from '../lib/passVerification';
import PassVerificationFeedback from '../components/PassVerificationFeedback';
import PassVerificationProgress from '../components/PassVerificationProgress';
import IdentityPhotoPicker from '../components/IdentityPhotoPicker';
import { dateLabel } from '../lib/orderAdapter';
import './pass-verification.css';

const statusLabels = { NOT_SUBMITTED: 'Chưa gửi hồ sơ', PENDING: 'Đang chờ duyệt', REJECTED: 'Hồ sơ cần bổ sung', APPROVED: 'Đã xác thực', LOADING: 'Đang kiểm tra', ERROR: 'Chưa lấy được kết quả' };
export default function PassVerification() {
  const user = useStore(s => s.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'CasualUser') return <p>Xác minh người PASS dành cho tài khoản cá nhân.</p>;
  return <Verification key={`${user.id}:${tokenStorage.epoch()}`} />;
}
function Verification() {
  const resource = usePassVerification();
  const editable = ['NOT_SUBMITTED', 'REJECTED'].includes(resource.status);
  return <div className="pass-verification-page" data-status={resource.status}>
    <Link to="/user-profile" className="verification-back"><ArrowLeft size={15} aria-hidden="true" />Hồ sơ cá nhân</Link>
    <header className="verification-page-header"><div><p className="verification-eyebrow">XÁC THỰC</p><h1>Xác thực cá nhân</h1><p>Thêm một bước để những món đồ của cậu bắt đầu câu chuyện mới.</p></div><span className="verification-badge"><ShieldCheck size={17} aria-hidden="true" />{statusLabels[resource.status]}</span></header>
    <PassVerificationProgress status={resource.status} />
    <PassVerificationFeedback resource={resource} />
    {resource.data && <>
      {resource.status === 'REJECTED' && <div className="verification-admin-note" role="note"><TriangleAlert size={21} aria-hidden="true" /><div><h2>Góp ý từ admin</h2><p>{resource.data.reviewNote || 'Hồ sơ chưa được duyệt. Cậu hãy kiểm tra lại thông tin và hai ảnh trước khi gửi lại.'}</p>{resource.data.reviewedAt && <time dateTime={resource.data.reviewedAt}>Đã xem xét: {dateLabel(resource.data.reviewedAt)}</time>}</div></div>}
      {editable ? <div className="verification-form-layout"><SubmitForm key={resource.data.version || 'new'} profile={resource.data} onSaved={resource.reload} /><VerificationGuide /></div> : <VerificationResult profile={resource.data} onRefresh={resource.reload} />}
    </>}
  </div>;
}

function VerificationGuide() {
  return <aside className="verification-guide"><ShieldCheck size={26} strokeWidth={1.4} aria-hidden="true" /><h2>Chuẩn bị trước khi gửi</h2><ul><li><Check size={15} aria-hidden="true" />Họ tên và số CCCD đúng với giấy tờ.</li><li><Check size={15} aria-hidden="true" />Hai ảnh rõ nét, đủ bốn góc, không bị lóa.</li><li><Check size={15} aria-hidden="true" />Ảnh JPG/PNG, tối đa 5 MB mỗi mặt.</li></ul><div className="verification-guide-benefits"><h3>Sau khi được duyệt</h3><p>Đăng và bán các món PASS bằng tài khoản cá nhân.</p><p className="verification-wallet-note"><Wallet size={17} aria-hidden="true" />Ví DooSii sẽ kiểm tra quyền sử dụng riêng.</p></div><p className="verification-privacy">Ảnh CCCD chỉ dùng để admin đối chiếu và không xuất hiện trên bài đăng.</p><p className="verification-privacy">Đây là xét duyệt thủ công của DooSii, không phải xác minh với cơ quan nhà nước.</p></aside>;
}

function VerificationResult({ profile, onRefresh }) {
  const approved = profile.status === 'APPROVED';
  const Icon = approved ? CheckCircle2 : Clock3;
  return <div className="verification-result" role="status"><Icon size={34} strokeWidth={1.4} aria-hidden="true" /><h2>{approved ? 'Hồ sơ của cậu đã được duyệt!' : 'Hồ sơ đã được gửi, cậu nhé'}</h2><p>{approved ? 'Cậu đã có thể bắt đầu đăng PASS. Quyền sử dụng ví được kiểm tra riêng khi mở ví.' : 'Admin đang đối chiếu hồ sơ. Cậu có thể tiếp tục khám phá và chia sẻ bài viết trong lúc chờ kết quả.'}</p><dl className="verification-summary">{profile.fullName && <div><dt>Họ tên</dt><dd>{profile.fullName}</dd></div>}{profile.identityNumber && <div><dt>Số CCCD</dt><dd>{profile.identityNumber}</dd></div>}{profile.submittedAt && <div><dt>Đã gửi</dt><dd><time dateTime={profile.submittedAt}>{dateLabel(profile.submittedAt)}</time></dd></div>}{profile.reviewedAt && <div><dt>Đã duyệt</dt><dd><time dateTime={profile.reviewedAt}>{dateLabel(profile.reviewedAt)}</time></dd></div>}</dl>{profile.reviewNote && <p className="verification-review-result">Phản hồi từ admin: {profile.reviewNote}</p>}<div className="verification-result-actions">{approved ? <Link className="verification-submit" to="/community/new?type=pass">Đăng PASS<ArrowRight size={16} aria-hidden="true" /></Link> : <button type="button" className="verification-submit" onClick={onRefresh}><RefreshCw size={16} aria-hidden="true" />Kiểm tra kết quả</button>}<Link className="verification-secondary" to={approved ? '/wallet' : '/community'}>{approved ? 'Đến Ví DooSii' : 'Về cộng đồng'}</Link></div></div>;
}

function SubmitForm({ profile, onSaved }) {
  const [values, setValues] = useState({ fullName: profile.fullName || '', identityNumber: '' });
  const [photos, setPhotos] = useState({ front: null, back: null }), [ready, setReady] = useState({ front: false, back: false });
  const [declaration, setDeclaration] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [conflict, setConflict] = useState(false);
  const intent = useRef(crypto.randomUUID()), lock = useRef(false), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const changed = () => { intent.current = crypto.randomUUID(); setError(''); setDeclaration(false); };
  const markReady = useCallback((side, value) => setReady(previous => ({ ...previous, [side]: value })), []);
  function changePhoto(side, file) { changed(); setPhotos(previous => ({ ...previous, [side]: file })); markReady(side, false); }
  async function submit(event) {
    event.preventDefault(); if (lock.current || conflict) return;
    let body; try {
      body = verificationForm({ ...values, declaration }, photos.front, photos.back, intent.current, profile.version);
      if (!ready.front || !ready.back) throw new Error('Cậu hãy chờ hai ảnh xem trước tải xong hoặc chọn lại ảnh hợp lệ.');
    } catch (failure) { setError(failure.message); return; }
    const epoch = tokenStorage.epoch(); lock.current = true; setBusy(true); setError('');
    try { await passVerificationApi.submit(body, { sessionEpoch: epoch }); if (active.current && epoch === tokenStorage.epoch()) onSaved(); }
    catch (failure) { if (active.current && epoch === tokenStorage.epoch()) { setError(failure.response?.data?.message || getApiError(failure)); if (failure.response?.status === 409) setConflict(true); } }
    finally { lock.current = false; if (active.current && epoch === tokenStorage.epoch()) setBusy(false); }
  }
  const canSubmit = declaration && photos.front && photos.back && ready.front && ready.back && !conflict;
  return <form onSubmit={submit} className="verification-form" aria-label="Thông tin xác thực cá nhân" aria-busy={busy}>
    <fieldset disabled={busy || conflict}>
      <legend>{profile.status === 'REJECTED' ? 'Cập nhật thông tin xác thực' : 'Điền thông tin xác thực'}</legend>
      <div className="verification-fields"><label>Họ tên theo CCCD<input required maxLength={150} autoComplete="name" placeholder="Nhập họ và tên đầy đủ" value={values.fullName} onChange={e => { changed(); setValues(v => ({ ...v, fullName: e.target.value })); }} /></label><label>Số CCCD<input required inputMode="numeric" pattern="[0-9]{12}" maxLength={12} autoComplete="off" placeholder="Nhập đủ 12 chữ số" value={values.identityNumber} onChange={e => { changed(); setValues(v => ({ ...v, identityNumber: e.target.value })); }} /></label></div>
      {profile.status === 'REJECTED' && <p className="verification-form-hint">Cậu hãy nhập lại đầy đủ số CCCD và chọn lại hai ảnh rõ nét. Góp ý của admin nằm phía trên.</p>}
      <div className="verification-photo-grid">{['front', 'back'].map(side => <IdentityPhotoPicker key={side} side={side} file={photos[side]} disabled={busy || conflict} onChange={changePhoto} onReady={markReady} />)}</div>
      <label className="verification-declaration"><input type="checkbox" required checked={declaration} onChange={e => { setDeclaration(e.target.checked); setError(''); }} /><span>Tôi cam đoan thông tin và ảnh cung cấp là chính xác.</span></label>
      {error && <p role="alert" className="verification-field-error">{error}</p>}
      <div className="verification-form-footer"><button type="submit" className="verification-submit" disabled={busy || !canSubmit}>{busy ? 'Đang gửi hồ sơ…' : profile.status === 'REJECTED' ? 'Gửi lại hồ sơ' : 'Gửi hồ sơ xác thực'}<ArrowRight size={16} aria-hidden="true" /></button><p>{busy ? 'Cậu chờ một chút, hồ sơ đang được gửi.' : 'Chọn đủ hai ảnh và tích cam đoan trước khi gửi.'}</p></div>
      <p className="verification-form-hint">Hồ sơ chỉ mở quyền PASS sau khi được admin duyệt.</p>
    </fieldset>
    {conflict && <div className="verification-conflict" role="alert"><p>Hồ sơ đã thay đổi. Cậu hãy kiểm tra trạng thái mới trước khi gửi tiếp.</p><button type="button" onClick={onSaved} className="verification-secondary">Kiểm tra trạng thái mới</button></div>}
  </form>;
}
