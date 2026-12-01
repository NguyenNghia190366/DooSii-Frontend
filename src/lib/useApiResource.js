import { useCallback, useEffect, useState } from 'react';
import { getApiError } from '../api/axiosClient.js';

// The caller memoizes load; changing it cancels the old request and clears old data.
export function useApiResource(load, enabled = true, scope = null) {
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion(value => value + 1), []);
  const [state, setState] = useState({ load: null, version: -1, scope: null, data: null, loading: true, error: '', notFound: false });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setState({ load, version, scope, data: null, loading: true, error: '', notFound: false });
    Promise.resolve().then(() => load(controller.signal)).then(data => {
      if (!controller.signal.aborted) setState({ load, version, scope, data, loading: false, error: '', notFound: false });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ load, version, scope, data: null, loading: false,
        error: getApiError(error), notFound: error.response?.status === 404 });
    });
    return () => controller.abort();
  }, [load, enabled, version, scope]);
  const current = enabled && state.load === load && state.version === version && state.scope === scope ? state : { data: null, loading: true, error: '', notFound: false };
  return { ...current, reload };
}
