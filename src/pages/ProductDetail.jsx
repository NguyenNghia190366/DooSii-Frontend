import { useParams } from 'react-router-dom';
import { isApiProductId } from '../lib/productAdapter';
import ApiProductDetail from './ApiProductDetail';
import LegacyProductNotice from '../components/LegacyProductNotice';

export default function ProductDetail() {
  const { id } = useParams();
  return isApiProductId(id) ? <ApiProductDetail key={id} id={id} /> : <LegacyProductNotice />;
}
