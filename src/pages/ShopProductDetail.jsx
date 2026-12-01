import { useParams } from 'react-router-dom';
import { isApiProductId } from '../lib/productAdapter';
import ApiShopProductDetail from './ApiShopProductDetail';
import LegacyProductNotice from '../components/LegacyProductNotice';

export default function ShopProductDetail() {
  const { id } = useParams();
  return isApiProductId(id) ? <ApiShopProductDetail key={id} id={id} /> : <LegacyProductNotice />;
}
