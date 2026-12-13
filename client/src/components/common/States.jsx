import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Button, cx } from './ui.jsx';

/*
 * Line illustrations for empty states. Drawn with the theme's hairline colour
 * and a single accent dot, so they match both light and dark mode.
 */
const STROKE = { fill: 'none', stroke: 'var(--line-strong)', strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round' };

const ILLUSTRATIONS = {
  // A scope screen with a flat trace: nothing received yet.
  signal: (
    <>
      <rect x="10" y="12" width="100" height="56" rx="6" {...STROKE} />
      {[30, 50, 70, 90].map((x) => <path key={x} d={`M${x} 16v48`} {...STROKE} strokeDasharray="1 4" />)}
      <path d="M14 40h28l4-10 6 22 5-12h53" {...STROKE} stroke="var(--faint)" strokeWidth={1.5} />
      <circle cx="57" cy="40" r="3.2" fill="var(--accent)" />
      <path d="M40 78h40" {...STROKE} />
    </>
  ),
  // The hook mark catching an incoming request.
  hook: (
    <>
      <path d="M8 26h30M8 38h22M8 50h30" {...STROKE} strokeDasharray="2 4" />
      <path d="M44 38h10" {...STROKE} stroke="var(--faint)" strokeWidth={1.5} />
      <path d="M50 34l4 4-4 4" {...STROKE} stroke="var(--faint)" strokeWidth={1.5} />
      <rect x="62" y="14" width="48" height="52" rx="10" {...STROKE} />
      <path d="M92 26v20a8 8 0 0 1-16 0v-4" {...STROKE} stroke="var(--fg)" strokeWidth={2.4} />
      <circle cx="80" cy="29" r="3.4" fill="var(--accent)" />
    </>
  ),
  // A sieve with nothing coming through: filters matched no rows.
  filter: (
    <>
      <path d="M22 18h76l-28 30v20l-20 8V48z" {...STROKE} />
      <path d="M36 10v4M60 6v8M84 10v4" {...STROKE} strokeDasharray="1 3" />
      <circle cx="60" cy="58" r="3" fill="var(--accent)" />
    </>
  ),
  // All clear: a gauge pinned at 100.
  check: (
    <>
      <path d="M22 62a38 38 0 0 1 76 0" {...STROKE} />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const a = Math.PI - (i * Math.PI) / 6;
        return <path key={i} d={`M${60 + Math.cos(a) * 32} ${62 - Math.sin(a) * 32}L${60 + Math.cos(a) * 37} ${62 - Math.sin(a) * 37}`} {...STROKE} />;
      })}
      <path d="M60 62L88 44" {...STROKE} stroke="var(--ok)" strokeWidth={2} />
      <circle cx="60" cy="62" r="3.4" fill="var(--ok)" />
    </>
  ),
};

export function Illustration({ name = 'signal', className }) {
  return (
    <svg viewBox="0 0 120 84" className={cx('h-[84px] w-[120px]', className)} aria-hidden="true">
      {ILLUSTRATIONS[name] ?? ILLUSTRATIONS.signal}
    </svg>
  );
}

/** Placeholder for a list with no data yet, with an optional call to action. */
export function EmptyState({ illustration = 'signal', title, description, action, className = '', compact = false }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-14', className)}>
      {!compact && <Illustration name={illustration} className="mb-5" />}
      <h3 className="text-[14px] font-semibold tracking-[-0.01em]">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Shown when a request fails, with a retry button. */
export function ErrorState({ error, onRetry, className = '' }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)} role="alert">
      <div className="mb-3 grid size-9 place-items-center rounded-[8px] border border-fail/25 bg-fail/8">
        <TriangleAlert className="size-4 text-fail" />
      </div>
      <h3 className="text-[14px] font-semibold">Couldn&apos;t load this</h3>
      <p className="mt-1 max-w-sm text-[13px] text-muted">{error?.message || 'Something went wrong.'}</p>
      {error?.status && <p className="mt-1 font-mono text-[11px] text-faint">HTTP {error.status}{error.code ? ` · ${error.code}` : ''}</p>}
      {onRetry && (
        <Button size="sm" className="mt-4" onClick={() => onRetry()}>
          <RefreshCw className="size-3.5" /> Try again
        </Button>
      )}
    </div>
  );
}
