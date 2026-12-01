import { Link } from 'react-router-dom';
import useStore from '../store/useStore';
export default function ChatShopLink({ shopId, sellerId, productId }) {
  const user = useStore(state => state.currentUser);
  if (user && String(user.id) === String(sellerId)) return null;
  const query = new URLSearchParams({ shopId: String(shopId) });
  if (productId) query.set('productId', String(productId));
  return <Link to={`/chat?${query}`} className="inline-block rounded-xl border border-indigo-200 bg-white px-5 py-3 text-center font-semibold text-indigo-600">{user ? 'Nhắn shop' : 'Đăng nhập để nhắn shop'}</Link>;
}
