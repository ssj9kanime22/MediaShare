import { useCallback, useEffect, useRef, useState } from 'react';
import { api, peekCache } from './api.js';

/**
 * Fetch a GET path with instant cached paint and stale-while-revalidate.
 *
 * `deps` is serialised, so passing an inline array/object no longer re-runs the
 * effect on every render (that was the source of the repeated-request storms).
 */
export function useFetch(path, deps = []) {
  const depsKey = JSON.stringify(deps);
  const cached = path ? peekCache(path) : null;

  const [state, setState] = useState(() => ({
    data: cached ?? null,
    loading: Boolean(path) && !cached,
    error: null,
  }));

  const pathRef = useRef(path);
  pathRef.current = path;
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!path) {
      setState({ data: null, loading: false, error: null });
      return undefined;
    }
    const seeded = peekCache(path);
    setState((prev) => ({
      data: seeded ?? prev.data,
      loading: !seeded && !prev.data,
      error: null,
    }));

    let cancelled = false;
    api(path)
      .then((data) => {
        if (!cancelled && alive.current) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (!cancelled && alive.current) {
          setState((prev) => ({
            // Keep whatever we already show rather than blanking the page.
            data: prev.data,
            loading: false,
            error: error?.message || 'Could not load this page.',
          }));
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, depsKey]);

  const reload = useCallback(async () => {
    const target = pathRef.current;
    if (!target) return null;
    setState((prev) => ({ ...prev, loading: !prev.data, error: null }));
    try {
      const data = await api(target, { cache: false });
      if (alive.current) setState({ data, loading: false, error: null });
      return data;
    } catch (error) {
      if (alive.current) {
        setState((prev) => ({ ...prev, loading: false, error: error?.message || 'Could not refresh.' }));
      }
      return null;
    }
  }, []);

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
