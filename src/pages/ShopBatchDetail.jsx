import { useParams } from 'react-router-dom';
import ApiProductGroupDetail from '../components/ApiProductGroupDetail';
import { LegacyGroupNotice } from '../components/ApiProductGroupEditor';
import { isProductGroupId } from '../lib/productGroup';
export default function ShopBatchDetail() {
  const { id } = useParams();
  return isProductGroupId(id) ? <ApiProductGroupDetail id={id} /> : <LegacyGroupNotice />;
}
