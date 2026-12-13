import { cx, Skeleton, Sparkline } from '../common/ui.jsx';

/**
 * One cell of the KPI strip: caption, large mono figure, comparison line and
 * an optional sparkline. Cells sit side by side inside one panel, divided by
 * hairlines, like the readouts on an instrument.
 */
export function KpiCell({ label, value, unit, delta, spark, sparkTone, loading, tone, footnote }) {
  return (
    <div className="flex min-w-0 flex-[1_1_var(--kpi-min,200px)] flex-col gap-2 px-4 py-4 shadow-[inset_-1px_-1px_0_0_var(--line)]">
      <span className="eyebrow">{label}</span>
      {loading ? (
        <Skeleton className="h-8 w-24" />
      ) : (
        <div className="flex items-baseline gap-1">
          <span className={cx('font-mono text-[28px] leading-none font-medium tracking-[-0.03em]', tone)}>{value}</span>
          {unit && <span className="font-mono text-[12px] text-faint">{unit}</span>}
        </div>
      )}
      <div className="min-h-[18px]">{loading ? <Skeleton className="h-3 w-28" /> : delta ?? (footnote && <span className="text-[11.5px] text-faint">{footnote}</span>)}</div>
      {spark && <Sparkline values={spark} tone={sparkTone} className="mt-auto" />}
    </div>
  );
}

/**
 * KPI cells in a wrapping row. Each cell draws its own right/bottom hairline;
 * the inner wrapper is pulled 1px outside the panel so the outermost lines are
 * clipped. Cells grow to fill each row, so any count wraps cleanly.
 */
export function KpiStrip({ children, minCell = '200px' }) {
  return (
    <div className="panel overflow-hidden" style={{ '--kpi-min': minCell }}>
      <div className="-mr-px -mb-px flex flex-wrap">{children}</div>
    </div>
  );
}
