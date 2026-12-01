import { useEffect, useState } from 'react';
import useStore from '../store/useStore';
import { tokenStorage } from '../api/tokenStorage';
import { startRealtime } from '../api/realtimeClient';
import { RealtimeContext } from '../lib/realtimeContext';

export default function RealtimeBootstrap({ children }) {
  const userId = useStore(state => state.currentUser?.id);
  const epoch = tokenStorage.epoch();
  const [session, setSession] = useState(null);
  useEffect(() => {
    if (!userId || !tokenStorage.get()) return;
    const next = startRealtime(userId);
    setSession(next);
    return () => { void next.stop(); };
  }, [userId, epoch]);
  const active = session?.userId === userId && session?.epoch === epoch ? session : null;
  return <RealtimeContext.Provider value={active}>{children}</RealtimeContext.Provider>;
}
