import { useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import useStore from '../store/useStore';
import ProductListingForm from '../components/ProductListingForm';
import ApiResourceState from '../components/ApiResourceState';
import { shopApi } from '../api/shopApi';
import { productApi } from '../api/productApi';
import { adaptShop } from '../lib/shopAdapter';
import { useApiResource } from '../lib/useApiResource';

export default function CreateShopProduct() {
  const user = useStore(state => state.currentUser);
  const load = useCallback(async signal => {
    const [shop, categories] = await Promise.all([shopApi.me(signal), productApi.categories(signal)]);
    return { shop: adaptShop(shop), categories };
  }, []);
  const resource = useApiResource(load, user?.role === 'Shopper', user?.id);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'Shopper') return <Navigate to="/dashboard" replace />;
  if (!resource.data) return <ApiResourceState resource={resource} missing="Chưa tìm thấy shop đã được duyệt." />;
  if (!resource.data.categories.length) return <p className="rounded-xl bg-amber-50 p-5 text-amber-800">Chưa có danh mục sản phẩm. Cần bổ sung danh mục trên máy chủ trước khi đăng sản phẩm.</p>;
  return <ProductListingForm key={user.id} apiShop={resource.data.shop} categories={resource.data.categories} />;
}
