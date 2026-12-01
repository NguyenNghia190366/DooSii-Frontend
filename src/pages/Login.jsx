import { useState } from 'react';
import { Link, useNavigate, Navigate, useLocation } from 'react-router-dom';
import useStore from '../store/useStore';
import { chatReturnPath } from '../lib/chatIntegration';
import { communityReturnPath } from '../lib/communityWrite.js';
import { pickupReturnPath } from '../lib/pickup.js';
import { ShoppingBag } from 'lucide-react';
import '../components/layout/shopper-dashboard.css';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { login, currentUser } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = pickupReturnPath(location.state?.from) || communityReturnPath(location.state?.from) || chatReturnPath(location.state?.from);

  if (currentUser) {
    return <Navigate to={destination} replace />;
  }

  const handleLogin = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    const result = await login(email, password);
    setBusy(false);
    if (result.success) {
      navigate(destination);
    } else {
      setError(result.error);
    }
  };

  return (
    <div className="shopper-denim denim-auth min-h-screen flex items-center justify-center p-4">
      <div className="glass-card max-w-md w-full p-8 space-y-6 shadow-2xl">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2 text-doosii-primary mb-4">
            <ShoppingBag className="w-10 h-10" />
          </Link>
          <h2 className="text-3xl font-extrabold text-slate-900">Đăng nhập</h2>
          <p className="text-slate-500 mt-2">Chào mừng trở lại với DooSii</p>
        </div>

        {error && <div className="bg-red-50 text-red-500 p-3 rounded-lg text-sm text-center font-medium">{error}</div>}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input 
              type="email" 
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-doosii-primary focus:outline-none transition"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-sm font-medium text-slate-700">Mật khẩu</label>
              <Link to="/forgot-password" className="text-xs text-doosii-primary hover:underline font-medium">Quên mật khẩu?</Link>
            </div>
            <input 
              type="password" 
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-doosii-primary focus:outline-none transition"
              placeholder="••••••••"
            />
          </div>

          <button 
            type="submit"
            disabled={busy}
            className="w-full bg-doosii-primary text-white py-3 rounded-xl font-bold hover:bg-doosii-primary/90 transition shadow-lg shadow-doosii-primary/30"
          >
            {busy ? 'Đang xử lý...' : 'Đăng nhập'}
          </button>
        </form>

        <div className="text-center text-sm text-slate-500">
          Bạn chưa có tài khoản? <Link to="/register" className="font-bold text-doosii-primary hover:underline">Đăng ký ngay</Link>
        </div>
        
        <div className="text-center pt-4 border-t border-slate-100">
          <Link to="/" className="text-sm font-medium text-slate-600 hover:text-slate-900 transition">
            &larr; Về lại trang chủ (Guest)
          </Link>
        </div>
      </div>
    </div>
  );
};

export default Login;
