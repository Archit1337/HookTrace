import { Check, Copy } from 'lucide-react';
import { useCopy } from '../../hooks/useMisc.js';
import { cx } from './ui.jsx';

export function CopyButton({ value, label = 'Copy', className, showLabel = false }) {
  const { copied, copy } = useCopy();
  return (
    <button
      type="button"
      onClick={() => copy(value)}
      className={cx(
        'inline-flex h-6 shrink-0 cursor-pointer whitespace-nowrap items-center gap-1.5 rounded-[5px] px-1.5 text-[12px] text-muted transition-colors hover:bg-subtle hover:text-fg',
        copied && 'text-ok hover:text-ok',
        className,
      )}
      aria-label={copied ? 'Copied' : label}
      title={copied ? 'Copied' : label}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {showLabel && <span>{copied ? 'Copied' : label}</span>}
    </button>
  );
}
