import { cx } from './ui.jsx';

/**
 * The HookTrace mark: a hook (the endpoint that catches requests) and a dot
 * (the event it caught). Ink square in light mode, paper square in dark mode.
 */
export function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 32 32" className={cx('size-7 shrink-0 overflow-visible', className)} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--inverse)" />
      <path className="logo-hook" d="M19.5 7v11.5a5.5 5.5 0 0 1-11 0V16" fill="none" stroke="var(--inverse-fg)" strokeWidth="2.6" strokeLinecap="round" />
      <circle className="logo-dot" cx="12" cy="9" r="2.4" fill="var(--accent)" />
    </svg>
  );
}

/**
 * `animated` turns on the hover animation (used by the landing header only):
 * the dot drops into the hook, and a signal line draws under "HookTrace".
 * The motion itself lives in index.css under `.logo-animated`.
 */
export function Logo({ className, compact = false, animated = false }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', animated && 'logo-animated', className)}>
      <LogoMark />
      {!compact && (
        <span className="relative text-[15px] font-semibold tracking-[-0.02em]">
          Hook<span className="logo-trace-word">Trace</span>
          {animated && (
            <svg viewBox="0 0 80 6" preserveAspectRatio="none" className="logo-trace pointer-events-none absolute inset-x-0 -bottom-[7px] h-[6px] w-full" aria-hidden="true">
              <path d="M0 3H34L37 5.5L40 .5L43 4.5L45 3H80" pathLength="1" fill="none" stroke="var(--fail)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
        </span>
      )}
    </span>
  );
}

/**
 * Page title block. The eyebrow is a mono caption ("EXPLORER · 248 EVENTS")
 * and actions sit on the right. A row of measurement ticks underlines it.
 */
export function PageHeader({ title, description, actions, eyebrow, meta, className }) {
  return (
    <header className={cx('mb-6', className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
          <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.025em] sm:text-[26px]">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-[13.5px] text-muted">{description}</p>}
          {meta && <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
