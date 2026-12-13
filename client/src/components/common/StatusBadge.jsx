import { STATUS_META, httpStatusTone } from '../../utils/format.js';
import { cx } from './ui.jsx';

/** Status chip: a coloured square-ish pill with a dot. In-flight states ping. */
export function StatusBadge({ status, className, size = 'md' }) {
  const meta = STATUS_META[status] ?? STATUS_META.pending;
  const live = status === 'pending' || status === 'processing';
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-[5px] border font-medium whitespace-nowrap',
        size === 'sm' ? 'h-5 px-1.5 text-[11px]' : 'h-[22px] px-2 text-[11.5px]',
        meta.chip,
        className,
      )}
    >
      <span className={cx('size-1.5 rounded-full bg-current', live && 'animate-beacon')} />
      {meta.label}
    </span>
  );
}

/** HTTP status code coloured by class (2xx green, 4xx amber, 5xx red). */
export function HttpCode({ code, className }) {
  return <span className={cx('font-mono text-[12px] font-semibold', httpStatusTone(code), className)}>{code ?? '—'}</span>;
}

/**
 * One small square per processing attempt, coloured by outcome. Shows at a
 * glance that an event failed twice and then succeeded on replay.
 */
export function AttemptDots({ attempts, count, status }) {
  // The list API only returns the count and the final status; earlier attempts
  // in a multi-attempt event must have failed (replay only runs on failures).
  const outcomes = attempts
    ? attempts.map((a) => a.status)
    : Array.from({ length: count ?? 0 }, (_, i) => (i === (count ?? 0) - 1 ? status : 'failed'));
  if (outcomes.length === 0) return <span className="font-mono text-[11px] text-faint">—</span>;
  const shown = outcomes.slice(-6);
  return (
    <span className="inline-flex items-center gap-[3px]" title={`${outcomes.length} attempt${outcomes.length === 1 ? '' : 's'}`}>
      {outcomes.length > 6 && <span className="mr-0.5 font-mono text-[10px] text-faint">+{outcomes.length - 6}</span>}
      {shown.map((s, i) => (
        <span
          key={i}
          className={cx(
            'size-[7px] rounded-[2px]',
            s === 'success' ? 'bg-ok' : s === 'failed' ? 'bg-fail' : 'animate-beacon bg-run text-run',
          )}
        />
      ))}
    </span>
  );
}
