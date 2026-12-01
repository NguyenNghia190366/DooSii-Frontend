import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock3, LockKeyhole, RefreshCw, ShieldCheck, TriangleAlert, UserRound, Wallet } from 'lucide-react';
import PassVerificationProgress from './PassVerificationProgress';
import '../pages/pass-verification.css';
import './verification-status-screen.css';

const states = {
  NOT_SUBMITTED: { badge: 'Chưa gửi hồ sơ', title: 'Thêm một bước để bắt đầu PASS', walletTitle: 'Xác thực để sẵn sàng mở ví', description: 'Xác thực thông tin cá nhân để những món đồ yêu thích của cậu có thể tìm chủ mới.', stamp: 'BẮT ĐẦU', action: 'Bắt đầu xác thực', note: 'Hồ sơ sẽ được admin đối chiếu trước khi mở quyền PASS.' },
  PENDING: { badge: 'Đang chờ duyệt', title: 'Hồ sơ của cậu đã được gửi', description: 'Admin đang đối chiếu thông tin và ảnh trong hồ sơ. Cậu vẫn có thể khám phá và chia sẻ bài viết cộng đồng trong lúc chờ.', stamp: 'CHỜ DUYỆT', action: 'Kiểm tra kết quả', note: 'Kết quả sẽ được cập nhật sau khi admin xét duyệt.' },
  REJECTED: { badge: 'Hồ sơ cần bổ sung', title: 'Cậu kiểm tra lại hồ sơ nhé', description: 'Hồ sơ chưa được duyệt. Xem góp ý bên dưới, sửa thông tin hoặc thay ảnh rồi gửi lại để admin kiểm tra.', stamp: 'CẦN SỬA', action: 'Sửa và gửi lại hồ sơ', note: 'Sau khi gửi lại, hồ sơ sẽ chuyển về trạng thái chờ duyệt.' },
  APPROVED: { badge: 'Đã xác thực', title: 'Sẵn sàng PASS rồi, cậu ơi!', walletTitle: 'Thông tin của cậu đã được duyệt', description: 'Cậu đã có thể đăng PASS bằng tài khoản cá nhân. Quyền sử dụng Ví DooSii được kiểm tra riêng phía dưới.', stamp: 'ĐÃ DUYỆT', action: 'Đăng PASS', note: 'Thông tin xác thực không xuất hiện trên bài đăng công khai.' },
  LOADING: { badge: 'Đang kiểm tra', title: 'Đang kiểm tra trạng thái xác thực…', description: 'DooSii đang lấy kết quả hồ sơ mới nhất. Cậu chờ một chút nhé.', stamp: '', note: 'Chưa có kết quả xác thực để hiển thị.' },
  ERROR: { badge: 'Chưa lấy được kết quả', title: 'Chưa kiểm tra được hồ sơ', description: 'Chưa kết nối được để lấy kết quả. Thông báo này không có nghĩa hồ sơ bị từ chối hoặc chưa được gửi.', stamp: 'THỬ LẠI', action: 'Thử lại trạng thái xác thực', note: 'Trạng thái hồ sơ sẽ hiển thị khi kiểm tra thành công.' },
};

function StatusIllustration({ kind, state, status }) {
  const wallet = kind === 'wallet';
  const StampIcon = status === 'REJECTED' || status === 'ERROR' ? TriangleAlert : status === 'PENDING' ? Clock3 : ShieldCheck;
  return <div className="verification-status-art" aria-hidden="true">
    <div className="verification-art-paper-back" />
    <div className="verification-art-paper"><span className="verification-art-eyebrow">XÁC THỰC</span>
      {wallet ? <div className="verification-art-wallet"><Wallet size={60} strokeWidth={1.2} /><LockKeyhole size={22} strokeWidth={1.5} /></div> : <div className="verification-art-identity"><span><UserRound size={32} strokeWidth={1.4} /></span><div><i /><i /><i /></div></div>}
      <div className="verification-art-footer"><ShieldCheck size={15} strokeWidth={1.4} /><span>{wallet ? 'VÍ DOOSII' : 'HỒ SƠ CÁ NHÂN'}</span></div>
    </div>
    {state.stamp && <span className="verification-art-stamp"><StampIcon size={19} strokeWidth={1.5} />{state.stamp}</span>}
  </div>;
}

function VerificationActions({ status, state, onRefresh }) {
  if (status === 'LOADING') return null;
  if (status === 'ERROR') return <button type="button" className="verification-submit" onClick={onRefresh}><RefreshCw size={16} aria-hidden="true" />{state.action}</button>;
  if (status === 'PENDING') return <><button type="button" className="verification-submit" onClick={onRefresh}><RefreshCw size={16} aria-hidden="true" />{state.action}</button><Link className="verification-secondary" to="/pass-verification">Xem hồ sơ đã gửi</Link></>;
  if (status === 'APPROVED') return <><Link className="verification-submit" to="/community/new?type=pass">{state.action}<ArrowRight size={16} aria-hidden="true" /></Link><Link className="verification-secondary" to="/pass-verification">Xem hồ sơ</Link></>;
  return <><Link className="verification-submit" to="/pass-verification">{state.action}<ArrowRight size={16} aria-hidden="true" /></Link><button type="button" className="verification-secondary" onClick={onRefresh}>Kiểm tra kết quả</button></>;
}

function WalletPermission({ status, verificationStatus, onRefresh }) {
  const Icon = status === 'ERROR' ? TriangleAlert : status === 'ALLOWED' ? CheckCircle2 : Wallet;
  const title = status === 'LOADING' ? 'Đang kiểm tra quyền sử dụng ví…' : status === 'ERROR' ? 'Chưa kiểm tra được quyền ví' : status === 'ALLOWED' ? 'Ví đã sẵn sàng' : 'Ví hiện chưa có quyền sử dụng';
  const description = status === 'ERROR' ? 'Cậu có thể thử lại quyền ví. Kết quả xác thực hồ sơ vẫn được hiển thị riêng ở phía trên.' : status === 'LOADING' ? 'DooSii đang kiểm tra quyền truy cập ví của tài khoản này.' : status === 'ALLOWED' ? 'Tài khoản đã được phép sử dụng ví.' : verificationStatus === 'APPROVED' ? 'Hồ sơ đã được duyệt, nhưng quyền ví hiện chưa được mở. Cậu hãy kiểm tra lại.' : 'Quyền ví được kiểm tra độc lập với kết quả hồ sơ xác thực.';
  return <div className="verification-wallet-permission" data-wallet-status={status} role={status === 'ERROR' ? 'alert' : 'status'}>
    <Icon size={24} strokeWidth={1.5} aria-hidden="true" /><div><p className="verification-permission-eyebrow">VÍ DOOSII</p><h2>{title}</h2><p>{description}</p></div>
    {status !== 'ALLOWED' && <button type="button" className="verification-secondary" disabled={status === 'LOADING'} onClick={onRefresh}><RefreshCw size={15} aria-hidden="true" />{status === 'LOADING' ? 'Đang kiểm tra…' : status === 'ERROR' ? 'Thử lại quyền ví' : 'Kiểm tra lại quyền ví'}</button>}
  </div>;
}

export default function VerificationStatusScreen({ kind = 'pass', verification, walletStatus, onRefreshWallet }) {
  const status = Object.hasOwn(states, verification.status) ? verification.status : 'ERROR';
  const state = states[status];
  return <div className="verification-status-screen" data-status={status} data-kind={kind}>
    <div className="verification-status-main">
      <StatusIllustration kind={kind} state={state} status={status} />
      <div className="verification-status-copy" aria-live="polite" aria-busy={status === 'LOADING'}>
        <span className="verification-status-badge">{state.badge}</span>
        <h1>{kind === 'wallet' && state.walletTitle ? state.walletTitle : state.title}</h1><p className="verification-status-description">{state.description}</p>
        {status === 'LOADING' && <div className="verification-status-skeleton" aria-hidden="true"><span /><span /><span /></div>}
        {status === 'REJECTED' && verification.data?.reviewNote && <div className="verification-status-review"><h2>Góp ý từ admin</h2><p>{verification.data.reviewNote}</p></div>}
        {status === 'ERROR' && verification.error && <p className="verification-status-error" role="alert">{verification.error}</p>}
        <div className="verification-status-actions"><VerificationActions status={status} state={state} onRefresh={verification.reload} /></div>
        <p className="verification-status-caption">{state.note}</p>
      </div>
    </div>
    <PassVerificationProgress status={status} />
    {kind === 'wallet' && <WalletPermission status={walletStatus} verificationStatus={status} onRefresh={onRefreshWallet} />}
    {kind === 'pass' && !['LOADING', 'ERROR'].includes(status) && <Link className="verification-community-link" to="/community/new?type=other">Tiếp tục đăng bài chia sẻ</Link>}
  </div>;
}
