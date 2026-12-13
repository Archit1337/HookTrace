import { TriangleAlert, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button, cx, Kbd } from './ui.jsx';

/**
 * Shared behaviour for overlays: Escape closes, focus moves inside on open and
 * returns to the previously focused element on close, and the page behind
 * stops scrolling. `onClose` is kept in a ref so the effect only re-runs when
 * `open` changes (otherwise an inline onClose would re-focus on every render).
 */
function useOverlay(open, onClose, panelRef) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    const previous = document.activeElement;
    requestAnimationFrame(() => {
      // A combined selector would return the first match in document order, so
      // look for the explicit autofocus target first.
      const panel = panelRef.current;
      (panel?.querySelector('[data-autofocus]') ?? panel?.querySelector('input, textarea, select, button:not([data-close])'))?.focus();
    });
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, panelRef]);
}

/** Accessible modal dialog rendered in a portal (so parent overflow/z-index can't clip it). */
export function Modal({ open, onClose, title, description, children, footer, size = 'md', icon }) {
  const panelRef = useRef(null);
  useOverlay(open, onClose, panelRef);
  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-fade-in bg-[var(--overlay)] backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={cx(
          'relative flex max-h-[90vh] w-full animate-rise flex-col overflow-hidden rounded-[12px] border border-line bg-panel shadow-pop',
          size === 'lg' ? 'max-w-2xl' : size === 'sm' ? 'max-w-[420px]' : 'max-w-lg',
        )}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-3">
          {icon}
          <div className="min-w-0 flex-1">
            <h2 id="modal-title" className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
            {description && <p className="mt-1 text-[13px] text-muted">{description}</p>}
          </div>
          <button data-close onClick={onClose} className="-mt-1 -mr-1 grid size-7 cursor-pointer place-items-center rounded-[6px] text-faint hover:bg-subtle hover:text-fg" aria-label="Close dialog">
            <X className="size-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-5">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Yes/no confirmation for destructive or consequential actions. */
export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel = 'Confirm', tone = 'danger', loading }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      icon={
        tone === 'danger' ? (
          <span className="grid size-8 shrink-0 place-items-center rounded-[8px] border border-fail/25 bg-fail/8">
            <TriangleAlert className="size-4 text-fail" />
          </span>
        ) : null
      }
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>Cancel</Button>
          <Button variant={tone === 'danger' ? 'danger-solid' : 'accent'} size="sm" onClick={onConfirm} loading={loading} data-autofocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-[13px] leading-relaxed text-muted">{children}</div>
    </Modal>
  );
}

/** Right-hand side panel (master-detail preview). Same accessibility behaviour as Modal. */
export function Drawer({ open, onClose, title, subtitle, children, footer, width = 'max-w-[560px]' }) {
  const panelRef = useRef(null);
  useOverlay(open, onClose, panelRef);
  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 animate-fade-in bg-[var(--overlay)]" onClick={onClose} />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className={cx('relative flex h-full w-full animate-drawer flex-col border-l border-line bg-panel shadow-pop', width)}
      >
        <div className="flex items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <div id="drawer-title">{title}</div>
            {subtitle && <div className="mt-1">{subtitle}</div>}
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline"><Kbd>Esc</Kbd></span>
            <button data-close onClick={onClose} className="grid size-7 cursor-pointer place-items-center rounded-[6px] text-faint hover:bg-subtle hover:text-fg" aria-label="Close panel">
              <X className="size-4" />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="flex items-center gap-2 border-t border-line bg-subtle/50 px-5 py-3">{footer}</div>}
      </aside>
    </div>,
    document.body,
  );
}
