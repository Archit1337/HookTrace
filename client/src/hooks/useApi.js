import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Loads data from an async function and tracks { data, error, loading }.
 *
 *   const { data, loading, error, reload } = useApi(() => eventsApi.get(id), [id]);
 *
 * - Re-runs whenever `deps` change.
 * - Ignores responses from outdated requests (if the user changes a filter
 *   quickly, an older slow response must not overwrite the newer one).
 * - `pollMs` re-fetches silently in the background (used for the live views).
 *   Background refreshes keep showing the current data instead of a skeleton.
 */
export function useApi(fetcher, deps = [], { pollMs = 0, enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: enabled });
  const requestId = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const run = useCallback(async ({ silent = false } = {}) => {
    const id = ++requestId.current;
    if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetcherRef.current();
      if (id === requestId.current) setState({ data, error: null, loading: false });
      return data;
    } catch (error) {
      if (id === requestId.current) setState((s) => ({ ...s, error, loading: false }));
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (enabled) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled]);

  useEffect(() => {
    if (!pollMs || !enabled) return undefined;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') run({ silent: true });
    }, pollMs);
    return () => clearInterval(timer);
  }, [pollMs, enabled, run]);

  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }));
  }, []);

  return { ...state, reload: run, setData };
}
