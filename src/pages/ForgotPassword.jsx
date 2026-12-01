import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import useStore from '../store/useStore';
import { authApi } from '../api/authApi';
import { getApiError } from '../api/axiosClient';
import { recoveryError, recoveryPayload } from '../lib/passwordRecovery';

const input = 'w-full rounded-xl border border-slate-300 px-3 py-2';
export default function ForgotPassword() {
  const user = useStore(state => state.currentUser);
  const [step, setStep] = useState('email');
  const [values, setValues] = useState({ email: '', otp: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const request = useRef(null);
  const active = useRef(false);
  const heading = useRef(null);
  useEffect(() => { active.current = true; return () => { active.current = false; request.current?.abort(); }; }, []);
  useEffect(() => { heading.current?.focus(); }, [step]);
  useEffect(() => {
    if (!resendAt) return;
    const timer = setInterval(() => { const time = Date.now(); setNow(time); if (time >= resendAt) { clearInterval(timer); setResendAt(0); } }, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  const remaining = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const change = (key, value) => setValues(previous => ({ ...previous, [key]: value }));
  async function perform(action) {
    if (request.current || (action === 'send' && remaining > 0)) return;
    let payload;
    try { payload = recoveryPayload(action, values); } catch (failure) { setError(failure.message); return; }
    const controller = new AbortController(); request.current = controller; setBusy(true); setError(''); setNotice('');
    try {
      const result = await authApi[action === 'send' ? 'forgotPassword' : action === 'verify' ? 'verifyOtp' : 'resetPassword'](payload, controller.signal);
      if (!active.current || controller.signal.aborted) return;
      if (action === 'send') {
        setValues(previous => ({ ...previous, email: payload.email, otp: '', password: '', confirm: '' }));
        setNow(Date.now()); setResendAt(Date.now() + 60000); setStep('otp');
        setNotice('Nếu tài khoản tồn tại, mã OTP đã được gửi tới email này. Mã có hiệu lực 5 phút. Hãy kiểm tra cả thư rác.');
      } else if (action === 'verify') {
        if (result !== true) throw new Error('Mã OTP không chính xác hoặc đã hết hạn.');
        setStep('password');
      } else { setValues({ email: '', otp: '', password: '', confirm: '' }); setResendAt(0); setStep('done'); }
    } catch (failure) {
      if (active.current && !controller.signal.aborted) {
        setError(failure.response ? recoveryError(failure) : getApiError(failure));
        if (failure.response?.status === 429) { setNow(Date.now()); setResendAt(Date.now() + 60000); }
      }
    } finally { if (request.current === controller) request.current = null; if (active.current) setBusy(false); }
  }
  function startOver() {
    if (request.current) return;
    setStep('email'); setValues(previous => ({ ...previous, otp: '', password: '', confirm: '' })); setError(''); setNotice('');
  }
  if (user) return <Navigate to="/dashboard" replace />;
  return <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10"><section className="w-full max-w-md space-y-5 rounded-2xl border bg-white p-6 shadow-sm sm:p-8">
    <h1 ref={heading} tabIndex={-1} className="text-2xl font-extrabold outline-none">{({ email: 'Khôi phục mật khẩu', otp: 'Nhập mã OTP', password: 'Đặt mật khẩu mới', done: 'Đặt lại mật khẩu thành công' })[step]}</h1>
    {step !== 'done' && <p className="text-sm text-slate-500">Bước {step === 'email' ? 1 : step === 'otp' ? 2 : 3} / 3</p>}
    {step !== 'email' && step !== 'done' && <p className="break-words text-sm">Email: <strong>{values.email}</strong></p>}
    {notice && <p role="status" className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-800">{notice}</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {step === 'done' ? <><p>Mật khẩu đã được cập nhật. Cậu có thể đăng nhập bằng mật khẩu mới.</p><Link to="/login" replace className="block rounded-xl bg-indigo-600 px-4 py-3 text-center font-bold text-white">Về đăng nhập</Link></> : <>
      <form onSubmit={event => { event.preventDefault(); perform(step === 'email' ? 'send' : step === 'otp' ? 'verify' : 'reset'); }} className="space-y-4">
        <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
          {step === 'email' && <label className="grid gap-1">Email tài khoản<input type="email" autoComplete="email" required maxLength={256} className={input} value={values.email} onChange={event => change('email', event.target.value)} /></label>}
          {step === 'otp' && <label className="grid gap-1">Mã OTP gồm 6 chữ số<input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required className={input} value={values.otp} onChange={event => change('otp', event.target.value)} /></label>}
          {step === 'password' && <><label className="grid gap-1">Mật khẩu mới<input type="password" autoComplete="new-password" minLength={8} maxLength={72} required className={input} value={values.password} onChange={event => change('password', event.target.value)} /><span className="text-xs text-slate-500">Ít nhất 8 ký tự.</span></label><label className="grid gap-1">Xác nhận mật khẩu mới<input type="password" autoComplete="new-password" maxLength={72} required className={input} value={values.confirm} onChange={event => change('confirm', event.target.value)} /></label></>}
          <button disabled={busy || (step === 'email' && remaining > 0)} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:opacity-40">{busy ? 'Đang xử lý…' : step === 'email' ? remaining > 0 ? `Đợi ${remaining}s để gửi mã` : 'Gửi mã OTP' : step === 'otp' ? 'Xác minh mã' : 'Lưu mật khẩu mới'}</button>
        </fieldset>
      </form>
      {step !== 'email' && <div className="flex flex-wrap gap-4 text-sm"><button type="button" disabled={busy || remaining > 0} onClick={() => perform('send')} className="font-semibold text-indigo-700 disabled:opacity-40">{remaining ? `Gửi lại mã sau ${remaining}s` : 'Gửi lại mã OTP'}</button><button type="button" disabled={busy} onClick={startOver} className="font-semibold text-slate-600 disabled:opacity-40">Đổi email</button>{step === 'password' && <button type="button" disabled={busy} onClick={() => { setStep('otp'); setError(''); setValues(previous => ({ ...previous, password: '', confirm: '' })); }} className="font-semibold text-indigo-700">Nhập lại mã OTP</button>}</div>}
      <Link to="/login" className="inline-block text-sm font-semibold text-indigo-700">← Về đăng nhập</Link>
    </>}
  </section></main>;
}
