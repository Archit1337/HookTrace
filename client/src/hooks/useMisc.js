import { useCallback, useEffect, useRef, useState } from 'react';

/** Returns `value` only after it has stopped changing for `delay` ms (for search boxes). */
export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Copies text to the clipboard and exposes a short-lived `copied` flag for UI feedback. */
export function useCopy(resetMs = 1500) {
  const [copied, setCopied] = useState(false);
  const timer = useRef();
  const copy = useCallback(
    async (text) => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        // Fallback for non-secure contexts where the Clipboard API is unavailable.
        const area = document.createElement('textarea');
        area.value = text;
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), resetMs);
    },
    [resetMs],
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  return { copied, copy };
}

/** Runs `handler` for a global keyboard shortcut, e.g. useHotkey('k', open, { meta: true }). */
export function useHotkey(key, handler, { meta = false } = {}) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key.toLowerCase() !== key) return;
      if (meta && !(event.metaKey || event.ctrlKey)) return;
      if (!meta) {
        const tag = event.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target.isContentEditable) return;
        if (event.metaKey || event.ctrlKey || event.altKey) return;
      }
      event.preventDefault();
      handlerRef.current(event);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [key, meta]);
}
