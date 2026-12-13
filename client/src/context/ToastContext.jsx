import { CircleCheck, CircleX, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

/*
 * Lightweight toast notifications.
 *   const toast = useToast(); toast.success('Saved'); toast.error('Failed', err.message);
 * Toasts are drawn in the inverse colour (ink on paper, paper on graphite) so
 * they stand apart from page content, with a thin line counting down.
 */
const ToastContext = createContext(null);

const ICONS = {
  success: <CircleCheck className="size-4 text-ok" />,
  error: <CircleX className="size-4 text-fail" />,
  info: <Info className="size-4 text-accent" />,
};

let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (type, message, description) => {
      const id = nextId++;
      const duration = type === 'error' ? 6500 : 3800;
      setToasts((list) => [...list.slice(-3), { id, type, message, description, duration }]);
      setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({
      success: (message, description) => push('success', message, description),
      error: (message, description) => push('error', message, description),
      info: (message, description) => push('info', message, description),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto relative flex animate-rise items-start gap-3 overflow-hidden rounded-[10px] bg-inverse p-3 pr-2 text-inverse-fg shadow-pop"
          >
            <span className="mt-px">{ICONS[toast.type]}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium">{toast.message}</p>
              {toast.description && <p className="mt-0.5 font-mono text-[11.5px] break-words opacity-65">{toast.description}</p>}
            </div>
            <button onClick={() => dismiss(toast.id)} className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-[5px] opacity-60 hover:opacity-100" aria-label="Dismiss notification">
              <X className="size-3.5" />
            </button>
            <span
              className="absolute bottom-0 left-0 h-px w-full origin-left bg-current opacity-30"
              style={{ animation: `toast-timer ${toast.duration}ms linear forwards` }}
            />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>');
  return context;
}
