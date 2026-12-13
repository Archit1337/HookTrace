import { ChevronRight, Inbox, RotateCcw, Wrench, Zap } from 'lucide-react';
import { useState } from 'react';
import { formatDateTime, formatDuration } from '../../utils/format.js';
import { JsonViewer } from '../common/JsonViewer.jsx';
import { HttpCode } from '../common/StatusBadge.jsx';
import { cx } from '../common/ui.jsx';

const TYPE_META = {
  initial: { label: 'Initial', icon: Zap },
  replay: { label: 'Replay', icon: RotateCcw },
  recovery: { label: 'Recovery', icon: Wrench },
};

/** "+0.2s", "+4m 12s", "+2h", "+3d": offset of an attempt from when the event arrived. */
function offset(from, to) {
  const ms = new Date(to) - new Date(from);
  if (ms < 1000) return `+${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `+${s.toFixed(1)}s`;
  if (s < 3600) return `+${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
  if (s < 86400) return `+${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m`;
  return `+${Math.floor(s / 86400)}d ${Math.round((s % 86400) / 3600)}h`;
}

/**
 * Waterfall of an event's life: the receipt, then every processing attempt in
 * order with a bar showing how long it took relative to the slowest attempt.
 * Attempts are append-only on the server, so this is the complete history.
 */
export function AttemptWaterfall({ event, expandLatest = false }) {
  const inFlight = event.status === 'pending' || event.status === 'processing';
  const attempts = event.attempts ?? [];
  const maxDuration = Math.max(1, ...attempts.map((a) => a.durationMs ?? 0));

  return (
    // @container: the columns follow the width of THIS panel, not the window,
    // so the list also fits inside the narrow preview drawer.
    <div className="@container text-[13px]">
      <div className={cx(GRID, 'border-b border-line px-4 py-2')}>
        <span className="eyebrow">#</span>
        <span className="eyebrow">Step</span>
        <span className="eyebrow">Duration</span>
        <span className="eyebrow">HTTP</span>
        <span className="eyebrow hidden text-right @xl:block">Offset</span>
      </div>

      <Row
        index="00"
        icon={Inbox}
        title="Received"
        subtitle={`${event.method ?? 'POST'} · ${event.signatureVerified ? 'signature verified' : 'unsigned'} · stored`}
        tone="neutral"
        time={event.receivedAt}
        offsetLabel="t₀"
      />

      {attempts.map((attempt, i) => (
        <AttemptRow
          key={attempt.attemptNumber}
          attempt={attempt}
          receivedAt={event.receivedAt}
          maxDuration={maxDuration}
          defaultOpen={expandLatest && i === attempts.length - 1 && attempt.status === 'failed'}
        />
      ))}

      {inFlight && (
        <Row
          index={String(attempts.length + 1).padStart(2, '0')}
          icon={Zap}
          title={event.status === 'pending' ? 'Waiting to process' : 'Processing'}
          subtitle="this view refreshes until it settles"
          tone="run"
          live
        />
      )}
    </div>
  );
}

// Kept for older imports.
export const AttemptTimeline = AttemptWaterfall;

// Narrow: index | step | duration | HTTP. From 36rem of panel width: wider bar + offset column.
const GRID =
  'grid grid-cols-[22px_minmax(0,1fr)_92px_36px] items-center gap-3 @xl:grid-cols-[28px_minmax(0,1fr)_minmax(0,1.2fr)_44px_86px]';

const TONE = {
  neutral: 'border-line-strong text-muted',
  ok: 'border-ok/40 bg-ok/8 text-ok',
  // 4xx: the request itself was rejected (e.g. 422 invalid payload), so replaying won't help.
  warn: 'border-wait/40 bg-wait/8 text-wait',
  fail: 'border-fail/40 bg-fail/8 text-fail',
  run: 'border-run/40 bg-run/8 text-run',
};

const BAR = { ok: 'bg-ok/80', warn: 'bg-wait/80', fail: 'bg-fail/80' };

/** One tone per attempt, matching the colour of its HTTP code. */
function attemptTone(attempt) {
  if (attempt.status === 'success') return 'ok';
  const code = attempt.responseStatus;
  return code >= 400 && code < 500 ? 'warn' : 'fail';
}

function Row({ index, icon: Icon, title, subtitle, tone, time, offsetLabel, live, duration, http, children, expandable, open, onToggle }) {
  const Tag = expandable ? 'button' : 'div';
  return (
    <div className="border-b border-line/70 last:border-0">
      <Tag
        type={expandable ? 'button' : undefined}
        onClick={expandable ? onToggle : undefined}
        aria-expanded={expandable ? open : undefined}
        className={cx(GRID, 'w-full px-4 py-2.5 text-left', expandable && 'cursor-pointer hover:bg-subtle/60')}
      >
        <span className="font-mono text-[11px] text-faint">{index}</span>
        <span className="flex min-w-0 items-center gap-2.5">
          <span className={cx('grid size-6 shrink-0 place-items-center rounded-[6px] border', TONE[tone], live && 'animate-beacon')}>
            <Icon className="size-3" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-1 font-medium">
              <span className="truncate">{title}</span>
              {expandable && <ChevronRight className={cx('size-3.5 shrink-0 text-faint transition-transform', open && 'rotate-90')} />}
            </span>
            {subtitle && (
              <span className="block truncate text-[11.5px] text-faint" title={subtitle}>
                {subtitle}
              </span>
            )}
          </span>
        </span>
        <span className="min-w-0">{duration}</span>
        <span>{http}</span>
        <span className="hidden text-right font-mono text-[11px] text-faint @xl:block" title={time ? formatDateTime(time) : undefined}>
          {offsetLabel}
        </span>
      </Tag>
      {children}
    </div>
  );
}

function AttemptRow({ attempt, receivedAt, maxDuration, defaultOpen }) {
  const [open, setOpen] = useState(defaultOpen);
  const meta = TYPE_META[attempt.type] ?? TYPE_META.initial;
  const ok = attempt.status === 'success';
  const tone = attemptTone(attempt);
  const width = Math.max(3, ((attempt.durationMs ?? 0) / maxDuration) * 100);

  return (
    <Row
      index={String(attempt.attemptNumber).padStart(2, '0')}
      icon={meta.icon}
      title={`${meta.label} attempt`}
      subtitle={ok ? 'Succeeded' : attempt.errorMessage ?? 'Failed'}
      tone={tone}
      time={attempt.startedAt}
      offsetLabel={offset(receivedAt, attempt.startedAt)}
      http={<HttpCode code={attempt.responseStatus} />}
      duration={
        <span className="flex items-center gap-2">
          <span className="relative h-2 min-w-6 flex-1 overflow-hidden rounded-[2px] bg-subtle">
            <span className={cx('absolute inset-y-0 left-0 rounded-[2px]', BAR[tone])} style={{ width: `${width}%` }} />
          </span>
          <span className="shrink-0 text-right font-mono text-[11px] whitespace-nowrap text-muted">{formatDuration(attempt.durationMs)}</span>
        </span>
      }
      expandable
      open={open}
      onToggle={() => setOpen(!open)}
    >
      {open && (
        <div className="space-y-2 bg-sunken/70 px-4 pt-1 pb-4 @xl:pl-[58px]">
          <div className="flex flex-wrap gap-x-5 gap-y-1 pt-2 font-mono text-[11.5px] text-muted">
            <span>started {formatDateTime(attempt.startedAt)}</span>
            {attempt.completedAt && <span>completed {formatDateTime(attempt.completedAt)}</span>}
          </div>
          {attempt.errorMessage && (
            <p className="rounded-[6px] border border-fail/25 bg-fail/[0.06] px-3 py-2 font-mono text-[12px] break-words text-fail">{attempt.errorMessage}</p>
          )}
          <JsonViewer data={attempt.responseBody} title={`Response · attempt ${attempt.attemptNumber}`} maxHeight="max-h-56" defaultExpandDepth={2} />
        </div>
      )}
    </Row>
  );
}
