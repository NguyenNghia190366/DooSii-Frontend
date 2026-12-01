import { Link } from 'react-router-dom';
import { groupPath, manageGroupPath } from '../lib/productGroup';
export default function ProductGroupLink({ product, owner = false }) {
  if (!product.productGroupId) return null;
  return <Link to={`${owner ? manageGroupPath(product.productGroupId) : groupPath(product.productGroupId)}?product=${product.id}`} className="block rounded-xl bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-700">{owner ? 'Quản lý bài nhiều món chứa sản phẩm này →' : 'Thuộc bài đăng nhiều món — xem các món khác →'}</Link>;
}
