import { useCallback, useRef } from 'react';
import { walletApi } from '../api/walletApi';
import { tokenStorage } from '../api/tokenStorage';
import { useApiResource } from '../lib/useApiResource';
import VerificationStatusScreen from './VerificationStatusScreen';
import { usePassVerification } from '../lib/passVerificationContext';
import { walletAccessResponse, walletAccessState } from '../lib/walletAccess';
export default function SellerWalletAccess({ user, children }) {
  const verification = usePassVerification();
  const load = useCallback(async signal => {
    const epoch = tokenStorage.epoch();
    const access = await walletApi.access(signal);
    if (epoch !== tokenStorage.epoch()) throw new Error('Phiên đăng nhập đã thay đổi.');
    return walletAccessResponse(access);
  }, []);
  const resource = useApiResource(load, user.role === 'CasualUser', `${user.id}:${tokenStorage.epoch()}`);
  const loading = useRef(resource.loading);
  loading.current = resource.loading;
  const refreshWallet = () => { if (!loading.current) { loading.current = true; resource.reload(); } };
  if (user.role === 'Shopper') return children;
  if (user.role !== 'CasualUser') return <p>Ví dành cho shop hoặc người PASS đã xác minh.</p>;
  const status = walletAccessState(resource);
  if (status === 'ALLOWED') return children;
  return <VerificationStatusScreen kind="wallet" verification={verification} walletStatus={status} onRefreshWallet={refreshWallet} />;
}
