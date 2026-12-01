import { useEffect } from 'react';
import useStore from '../store/useStore';
import { tokenStorage } from '../api/tokenStorage';

export default function AuthBootstrap({ children }) {
  const { authReady, authError, restoreSession, logout } = useStore();
  useEffect(() => { void restoreSession(); }, [restoreSession]);
  useEffect(() => tokenStorage.subscribe(reason => {
    if (reason === 'external') void restoreSession();
  }), [restoreSession]);
  if (!authReady) return <div role="status" className="p-8 text-center">Đang kiểm tra phiên đăng nhập...</div>;
  if (authError) return <div className="mx-auto max-w-lg space-y-4 p-8 text-center">
    <p role="alert">{authError}</p>
    <button onClick={() => void restoreSession()} className="rounded-xl bg-indigo-600 px-5 py-3 text-white">Thử lại</button>
    <button onClick={logout} className="ml-3 rounded-xl border px-5 py-3">Tiếp tục với khách</button>
  </div>;
  return children;
}
