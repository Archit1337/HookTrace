import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { bucketLabel, formatDuration, formatNumber } from '../../utils/format.js';
import { cx } from '../common/ui.jsx';

/*
 * Chart components built on Recharts. They receive data as props (fetching
 * happens in the page) and take every colour from the theme variables, so
 * they repaint correctly when switching between light and dark.
 *
 * Visual language: delivered volume is drawn in ink, failures in red and
 * in-flight in amber. Failures are the thing to notice, so they get the colour.
 */

export const SERIES = {
  success: { label: 'Succeeded', color: 'var(--fg)', opacity: 0.82 },
  failed: { label: 'Failed', color: 'var(--fail)', opacity: 1 },
  pending: { label: 'In flight', color: 'var(--wait)', opacity: 1 },
};

const AXIS = { stroke: 'var(--faint)', fontSize: 10.5, tickLine: false, axisLine: false, fontFamily: 'var(--font-mono)' };

function ChartTooltip({ active, payload, label, range, format = formatNumber }) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((sum, p) => sum + (Number(p.value) || 0), 0);
  return (
    <div className="min-w-[160px] rounded-[8px] border border-line bg-panel px-3 py-2 text-[12px] shadow-pop">
      {label && <p className="mb-1.5 font-mono text-[11px] text-faint">{range ? bucketLabel(label, range) : label}</p>}
      {payload.map((p) => (
        <div key={p.dataKey ?? p.name} className="flex items-center gap-2 py-px">
          <span className="size-2 rounded-[2px]" style={{ background: p.color ?? p.payload?.fill }} />
          <span className="text-muted">{p.name}</span>
          <span className="ml-auto pl-4 font-mono text-fg">{p.value === null || p.value === undefined ? '—' : format(p.value)}</span>
        </div>
      ))}
      {payload.length > 1 && (
        <div className="mt-1 flex justify-between border-t border-line pt-1 font-mono text-[11px] text-muted">
          <span>total</span>
          <span>{format(total)}</span>
        </div>
      )}
    </div>
  );
}

/** Stacked columns per time bucket: succeeded, failed, in flight. */
export function TrafficChart({ data, range, height = 260 }) {
  const hasPending = data.some((p) => p.pending > 0);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap={range === '30d' ? '28%' : '34%'}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="bucket" tickFormatter={(v) => bucketLabel(v, range)} {...AXIS} minTickGap={18} dy={6} />
        <YAxis allowDecimals={false} {...AXIS} width={32} />
        <Tooltip content={<ChartTooltip range={range} />} cursor={{ fill: 'var(--subtle)' }} />
        <Bar dataKey="success" name={SERIES.success.label} stackId="s" fill={SERIES.success.color} fillOpacity={SERIES.success.opacity} />
        <Bar dataKey="failed" name={SERIES.failed.label} stackId="s" fill={SERIES.failed.color} radius={hasPending ? 0 : [2, 2, 0, 0]} />
        {hasPending && <Bar dataKey="pending" name={SERIES.pending.label} stackId="s" fill={SERIES.pending.color} radius={[2, 2, 0, 0]} />}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Success rate per bucket (only buckets that had finished events). */
export function SuccessRateChart({ data, range, height = 200 }) {
  const series = data.map((p) => ({
    bucket: p.bucket,
    rate: p.success + p.failed > 0 ? Number(((p.success / (p.success + p.failed)) * 100).toFixed(1)) : null,
  }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={series} margin={{ top: 8, right: 20, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="bucket" tickFormatter={(v) => bucketLabel(v, range)} {...AXIS} minTickGap={18} dy={6} />
        <YAxis domain={[0, 100]} ticks={[0, 50, 90, 100]} {...AXIS} width={40} tickFormatter={(v) => `${v}%`} />
        <ReferenceLine y={90} stroke="var(--line-strong)" strokeDasharray="4 4" />
        <Tooltip content={<ChartTooltip range={range} format={(v) => `${v}%`} />} cursor={{ stroke: 'var(--line-strong)' }} />
        <Line type="monotone" dataKey="rate" name="Success rate" stroke="var(--ok)" strokeWidth={1.8} dot={false} connectNulls activeDot={{ r: 3.5, strokeWidth: 0 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Average processing time per bucket. */
export function LatencyChart({ data, range, height = 200 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 20, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="bucket" tickFormatter={(v) => bucketLabel(v, range)} {...AXIS} minTickGap={18} dy={6} />
        <YAxis {...AXIS} width={48} tickFormatter={(v) => `${v}ms`} />
        <Tooltip content={<ChartTooltip range={range} format={formatDuration} />} cursor={{ stroke: 'var(--line-strong)' }} />
        <Line type="stepAfter" dataKey="avgDurationMs" name="Avg processing" stroke="var(--accent)" strokeWidth={1.6} dot={false} connectNulls activeDot={{ r: 3.5, strokeWidth: 0 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** One horizontal bar split by status share, with a legend underneath. */
export function StatusStrip({ success = 0, failed = 0, pending = 0, className }) {
  const total = success + failed + pending;
  const parts = [
    ['success', success],
    ['failed', failed],
    ['pending', pending],
  ];
  return (
    <div className={className}>
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-[3px] bg-subtle">
        {total > 0 &&
          parts.map(([key, value]) =>
            value > 0 ? (
              <div key={key} style={{ flexGrow: value, background: SERIES[key].color, opacity: SERIES[key].opacity }} title={`${SERIES[key].label}: ${value}`} />
            ) : null,
          )}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1">
        {parts.map(([key, value]) => (
          <div key={key} className="flex items-center gap-1.5 text-[12px]">
            <span className="size-2 rounded-[2px]" style={{ background: SERIES[key].color, opacity: SERIES[key].opacity }} />
            <span className="text-muted">{SERIES[key].label}</span>
            <span className="font-mono text-fg">{formatNumber(value)}</span>
            <span className="font-mono text-[11px] text-faint">{total ? `${((value / total) * 100).toFixed(0)}%` : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Ranked list with proportional bars, e.g. top event types. */
export function RankedBars({ rows, labelKey = 'eventType', valueKey = 'count', mono = true }) {
  const max = Math.max(1, ...rows.map((r) => r[valueKey]));
  const total = rows.reduce((sum, r) => sum + r[valueKey], 0) || 1;
  return (
    <ol className="space-y-3">
      {rows.map((row, i) => (
        <li key={row[labelKey]}>
          <div className="mb-1 flex items-baseline gap-2 text-[12.5px]">
            <span className="w-4 font-mono text-[10.5px] text-faint">{String(i + 1).padStart(2, '0')}</span>
            <span className={cx('flex-1 truncate', mono && 'font-mono text-[12px]')}>{row[labelKey]}</span>
            <span className="font-mono text-[12px]">{formatNumber(row[valueKey])}</span>
            <span className="w-9 text-right font-mono text-[11px] text-faint">{((row[valueKey] / total) * 100).toFixed(0)}%</span>
          </div>
          <div className="ml-6 h-1 rounded-full bg-subtle">
            <div className="h-full rounded-full bg-fg/75" style={{ width: `${(row[valueKey] / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Legend row for the traffic chart. */
export function SeriesLegend({ keys = ['success', 'failed', 'pending'] }) {
  return (
    <div className="flex items-center gap-4">
      {keys.map((key) => (
        <span key={key} className="flex items-center gap-1.5 text-[12px] text-muted">
          <span className="size-2 rounded-[2px]" style={{ background: SERIES[key].color, opacity: SERIES[key].opacity }} />
          {SERIES[key].label}
        </span>
      ))}
    </div>
  );
}
