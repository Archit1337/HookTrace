import { ArrowDownRight, ArrowUpRight, Loader2, Minus } from 'lucide-react';
import { forwardRef } from 'react';

/*
 * Presentational primitives shared across the app. They hold styling only
 * (no data fetching), so pages stay readable and the look stays consistent.
 */

export const cx = (...classes) => classes.filter(Boolean).join(' ');

/* ------------------------------------------------------------------ buttons */

const BUTTON_VARIANTS = {
  // Ink-on-paper primary: the main action on a screen.
  primary: 'bg-inverse text-inverse-fg hover:bg-inverse/88 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]',
  // Cobalt: reserved for the one "do it" action in a flow (replay, send).
  accent: 'bg-accent text-accent-fg hover:bg-accent/90 shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]',
  secondary: 'border border-line-strong bg-panel text-fg hover:bg-subtle shadow-[0_1px_0_rgb(0_0_0/0.03)]',
  ghost: 'text-muted hover:bg-subtle hover:text-fg',
  danger: 'border border-fail/30 bg-panel text-fail hover:bg-fail/8 hover:border-fail/50',
  'danger-solid': 'bg-fail text-white hover:bg-fail/90',
};
const BUTTON_SIZES = {
  xs: 'h-7 px-2.5 text-[12px] gap-1.5 rounded-[6px]',
  sm: 'h-8 px-3 text-[12.5px] gap-1.5 rounded-[7px]',
  md: 'h-9 px-3.5 text-[13.5px] gap-2 rounded-[8px]',
  lg: 'h-11 px-5 text-[14px] gap-2 rounded-[9px]',
  icon: 'size-8 justify-center rounded-[7px]',
  'icon-sm': 'size-7 justify-center rounded-[6px]',
};

export const Button = forwardRef(function Button(
  { variant = 'secondary', size = 'md', loading = false, className, children, disabled, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex shrink-0 cursor-pointer items-center justify-center font-medium whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 select-none active:translate-y-px disabled:pointer-events-none disabled:opacity-45',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="size-3.5 animate-spin" />}
      {children}
    </button>
  );
});

/* ------------------------------------------------------------------ panels */

export function Panel({ className, children, as: Tag = 'div', ...props }) {
  return (
    <Tag className={cx('panel', className)} {...props}>
      {children}
    </Tag>
  );
}

/**
 * Panel title row. `index` renders a small section number ("01") which,
 * together with the mono eyebrow, gives pages an instrument-manual rhythm.
 */
export function PanelHeader({ title, description, action, index, className }) {
  return (
    <div className={cx('flex items-start justify-between gap-3 border-b border-line px-4 py-3', className)}>
      <div className="flex min-w-0 items-baseline gap-2.5">
        {index && <span className="font-mono text-[10.5px] text-faint">{index}</span>}
        <div className="min-w-0">
          <h3 className="text-[13.5px] font-semibold tracking-[-0.005em]">{title}</h3>
          {description && <p className="mt-0.5 text-[12.5px] text-muted">{description}</p>}
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

/** Settings-style section: a label column on the left, content on the right. */
export function Section({ title, description, children, danger }) {
  return (
    <Panel className={cx('grid gap-4 p-5 md:grid-cols-[240px_minmax(0,1fr)] md:gap-8', danger && 'border-fail/30')}>
      <div>
        <h3 className={cx('text-[14px] font-semibold', danger && 'text-fail')}>{title}</h3>
        {description && <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{description}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </Panel>
  );
}

// Backwards-compatible names.
export const Card = Panel;
export const CardHeader = PanelHeader;

/* ------------------------------------------------------------------ feedback */

export function Skeleton({ className }) {
  return <div className={cx('skeleton', className)} aria-hidden="true" />;
}

export function Spinner({ className }) {
  return <Loader2 className={cx('size-4 animate-spin text-muted', className)} aria-label="Loading" />;
}

/* ------------------------------------------------------------------ forms */

export function Field({ label, error, hint, children, htmlFor, aside }) {
  return (
    <div className="space-y-1.5">
      {(label || aside) && (
        <div className="flex items-baseline justify-between gap-2">
          {label && (
            <label htmlFor={htmlFor} className="block text-[12.5px] font-medium text-fg">
              {label}
            </label>
          )}
          {aside}
        </div>
      )}
      {children}
      {error ? (
        <p className="text-[12px] text-fail" role="alert">{error}</p>
      ) : (
        hint && <p className="text-[12px] text-faint">{hint}</p>
      )}
    </div>
  );
}

export const Input = forwardRef(function Input({ className, invalid, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cx('field', invalid && 'border-fail/70 focus:border-fail focus:ring-fail/15', className)}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
});

export const Textarea = forwardRef(function Textarea({ className, invalid, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cx('field h-auto py-2 leading-relaxed', invalid && 'border-fail/70 focus:border-fail focus:ring-fail/15', className)}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
});

const CHEVRON =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238c8e95' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='m7 10 5 5 5-5'/%3E%3C/svg%3E\")";

export function Select({ className, children, ...props }) {
  return (
    <select
      className={cx('field cursor-pointer appearance-none bg-[length:14px] bg-[right_0.6rem_center] bg-no-repeat pr-8', className)}
      style={{ backgroundImage: CHEVRON }}
      {...props}
    >
      {children}
    </select>
  );
}

export function Toggle({ checked, onChange, label, disabled, size = 'md' }) {
  const small = size === 'sm';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        small ? 'h-4 w-7' : 'h-5 w-9',
        checked ? 'bg-accent' : 'bg-line-strong',
      )}
    >
      <span
        className={cx(
          'inline-block rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.25)] transition-transform',
          small ? 'size-3' : 'size-4',
          checked ? (small ? 'translate-x-[14px]' : 'translate-x-[18px]') : 'translate-x-[2px]',
        )}
      />
    </button>
  );
}

/**
 * Segmented control (radio group styled as a pill row). Options may carry a
 * `count`, shown as a small mono figure; used for status tabs and ranges.
 */
export function SegmentedControl({ options, value, onChange, ariaLabel, size = 'md', className }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cx('inline-flex rounded-[8px] border border-line bg-subtle p-0.5', className)}>
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            title={option.title}
            className={cx(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] font-medium whitespace-nowrap transition-colors',
              size === 'sm' ? 'h-6 px-2 text-[11.5px]' : 'h-7 px-2.5 text-[12.5px]',
              active ? 'bg-panel text-fg shadow-[0_1px_2px_rgb(0_0_0/0.08),0_0_0_1px_var(--line)]' : 'text-muted hover:text-fg',
            )}
          >
            {option.dot && <span className={cx('size-1.5 rounded-full', option.dot)} />}
            {Icon && <Icon className="size-3.5" />}
            {option.label}
            {option.count !== undefined && (
              <span className={cx('font-mono text-[10.5px]', active ? 'text-muted' : 'text-faint')}>{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ small display pieces */

const BADGE_TONES = {
  neutral: 'border-line-strong/80 bg-subtle text-muted',
  accent: 'border-accent/25 bg-accent/8 text-accent',
  ok: 'border-ok/25 bg-ok/8 text-ok',
  fail: 'border-fail/25 bg-fail/8 text-fail',
  wait: 'border-wait/30 bg-wait/8 text-wait',
  run: 'border-run/25 bg-run/8 text-run',
};

export function Badge({ tone = 'neutral', className, children, title }) {
  return (
    <span
      title={title}
      className={cx('inline-flex h-5 items-center gap-1 rounded-[5px] border px-1.5 text-[11px] font-medium whitespace-nowrap', BADGE_TONES[tone], className)}
    >
      {children}
    </span>
  );
}

export function DemoBadge() {
  return (
    <Badge tone="run" title="Generated by the demo seeder">
      Demo
    </Badge>
  );
}

export function Kbd({ children }) {
  return <kbd className="kbd">{children}</kbd>;
}

export function MonoId({ children, className }) {
  return <span className={cx('font-mono text-[12.5px] text-fg', className)}>{children}</span>;
}

const DOT_TONES = { ok: 'bg-ok text-ok', fail: 'bg-fail text-fail', wait: 'bg-wait text-wait', run: 'bg-run text-run', accent: 'bg-accent text-accent', off: 'bg-faint text-faint' };

/** Status dot; `live` adds a soft radar ping for in-flight or "listening" states. */
export function Dot({ tone = 'off', live = false, className }) {
  return <span className={cx('inline-block size-2 shrink-0 rounded-full', DOT_TONES[tone], live && 'animate-beacon', className)} aria-hidden="true" />;
}

/** Thin horizontal meter (0..1). */
export function Meter({ value, tone = 'ok', className, track = 'bg-subtle' }) {
  const pct = Math.max(0, Math.min(1, value ?? 0)) * 100;
  return (
    <div className={cx('h-1.5 overflow-hidden rounded-full', track, className)}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', DOT_TONES[tone]?.split(' ')[0])} style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * Change versus the previous period, e.g. "▲ 12%". `goodWhen` says whether an
 * increase is good ("up") or bad ("down"), which decides the colour.
 */
export function Delta({ current, previous, goodWhen = 'up', mode = 'percent', suffix = 'vs prev.' }) {
  if (current === null || current === undefined || previous === null || previous === undefined) {
    return <span className="text-[11.5px] text-faint">no earlier data</span>;
  }
  let change;
  if (mode === 'points') change = current - previous;
  else if (previous === 0) change = current === 0 ? 0 : null;
  else change = ((current - previous) / previous) * 100;

  if (change === null) return <span className="text-[11.5px] text-faint">new this period</span>;
  const flat = Math.abs(change) < 0.05;
  const up = change > 0;
  const good = flat ? null : (up && goodWhen === 'up') || (!up && goodWhen === 'down');
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const label = mode === 'points' ? `${Math.abs(change).toFixed(1)} pts` : `${Math.abs(change).toFixed(0)}%`;
  return (
    <span className="inline-flex items-center gap-1 text-[11.5px]">
      <span className={cx('inline-flex items-center gap-0.5 font-mono font-medium', good === null ? 'text-muted' : good ? 'text-ok' : 'text-fail')}>
        <Icon className="size-3" />
        {flat ? '0%' : label}
      </span>
      <span className="text-faint">{suffix}</span>
    </span>
  );
}

/**
 * Tiny column chart: one bar per bucket, failed portion drawn in red on top.
 * `data` = [{ total, failed }]. Pure SVG, no chart library.
 */
export function MiniBars({ data = [], height = 28, className, label }) {
  const max = Math.max(1, ...data.map((d) => d.total));
  const width = data.length * 4;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={cx('block w-full', className)} style={{ height }} role="img" aria-label={label}>
      {data.map((d, i) => {
        const h = d.total ? Math.max(2, (d.total / max) * (height - 1)) : 1;
        const fh = d.total ? (d.failed / d.total) * h : 0;
        return (
          <g key={i}>
            <rect x={i * 4} y={height - h} width={3} height={h} rx={0.6} fill={d.total ? 'var(--fg)' : 'var(--line-strong)'} opacity={d.total ? 0.78 : 1} />
            {fh > 0 && <rect x={i * 4} y={height - h} width={3} height={fh} rx={0.6} fill="var(--fail)" />}
          </g>
        );
      })}
    </svg>
  );
}

/** Small line sparkline for KPI tiles. `values` = number[]. */
export function Sparkline({ values = [], height = 26, tone = 'var(--fg)', className }) {
  if (values.length < 2) return <div style={{ height }} className={className} />;
  const max = Math.max(...values, 1);
  const width = 100;
  const step = width / (values.length - 1);
  const points = values.map((v, i) => [i * step, height - 2 - (v / max) * (height - 4)]);
  const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={cx('block w-full overflow-visible', className)} style={{ height }} aria-hidden="true">
      <path d={area} fill={tone} opacity={0.07} />
      <path d={line} fill="none" stroke={tone} strokeWidth={1.4} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <circle cx={points.at(-1)[0]} cy={points.at(-1)[1]} r={2} fill={tone} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
