import { usePassVerification } from '../lib/passVerificationContext';
import VerificationStatusScreen from './VerificationStatusScreen';
export default function PassVerificationGate({ children }) {
  const resource = usePassVerification();
  if (resource.status === 'APPROVED') return children;
  return <VerificationStatusScreen verification={resource} />;
}
