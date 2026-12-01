import { useParams } from 'react-router-dom';
import ApiProductGroupEditor from '../components/ApiProductGroupEditor';
export default function EditShopBatch() {
  const { id } = useParams();
  return <ApiProductGroupEditor groupId={id} />;
}
