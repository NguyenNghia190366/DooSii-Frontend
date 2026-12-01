import { useCallback, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { passVerificationApi } from '../api/passVerificationApi';
import { tokenStorage } from '../api/tokenStorage';
import { verificationProfile, verificationState } from '../lib/passVerification';
import { PassVerificationContext } from '../lib/passVerificationContext';
import { useApiResource } from '../lib/useApiResource';

export default function PassVerificationProvider({ user, children }) {
  const location = useLocation();
  const enabled = user?.role === 'CasualUser';
  const epoch = tokenStorage.epoch();
  const scope = `${user?.id}:${user?.role}:${epoch}:${location.pathname}:${location.search}`;
  const load = useCallback(async signal => {
    const profile = await passVerificationApi.me(signal);
    if (epoch !== tokenStorage.epoch()) throw new Error('Phiên đăng nhập đã thay đổi.');
    return verificationProfile(profile);
  }, [epoch]);
  const resource = useApiResource(load, enabled, scope);
  const status = verificationState(resource);
  const current = useRef(null);
  current.current = { loading: resource.loading, status };
  const reloadResource = resource.reload;
  const reload = useCallback(() => {
    if (current.current.loading) return;
    current.current.loading = true;
    reloadResource();
  }, [reloadResource]);

  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      // A file picker also restores focus. Do not unmount an unsent form and
      // discard its selected identity/product photos on that focus event.
      if (['PENDING', 'ERROR'].includes(current.current.status)) reload();
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled, reload]);

  return <PassVerificationContext.Provider value={{ ...resource, status, reload }}>{children}</PassVerificationContext.Provider>;
}
