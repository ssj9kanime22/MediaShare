import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

export function useFetch(path, deps = []) {
  const [state, setState] = useState({ data: null, loading: Boolean(path), error: null });

  const reload = useCallback(async () => {
    if (!path) return;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await api(path);
      setState({ data, loading: false, error: null });
    } catch (error) {
      setState({ data: null, loading: false, error: error.message });
    }
  }, [path]);

  useEffect(() => {
    let cancelled = false;
    if (!path) {
      setState({ data: null, loading: false, error: null });
      return () => {
        cancelled = true;
      };
    }
    setState((prev) => ({ ...prev, loading: true, error: null }));
    api(path)
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (!cancelled) setState({ data: null, loading: false, error: error.message });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);

  return {
    ...state,
    reload,
    setData: (updater) =>
      setState((prev) => ({
        ...prev,
        data: typeof updater === 'function' ? updater(prev.data) : updater,
      })),
  };
}
