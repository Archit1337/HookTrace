import { ArrowUpRight, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { formatClock, formatDuration, formatNumber, timeAgo } from '../../utils/format.js';
import { HttpCode } from '../common/StatusBadge.jsx';
import { Button, cx, DemoBadge, Dot, Meter } from '../common/ui.jsx';

/** "Updated 4s ago", re-rendering itself every few seconds. */
export function UpdatedAgo({ at }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(timer);
  }, []);
  if (!at) return null;
  const seconds = Math.max(0, Math.round((Date.now() - at) / 1000));
  return <span className="font-mono text-[11px] text-faint">updated {seconds < 5 ? 'just now' : `${seconds}s ago`}</span>;
}

/** Remembers which ids were already on screen, so newly arrived rows can flash once. */
export function useNewIds(ids, scope = 'default') {
  const seen = useRef(null); // { scope, ids: Set }
  const key = `${scope}::${ids.join(',')}`;
  const [fresh, setFresh] = useState(new Set());
  useEffect(() => {
    // The first non-empty list for a scope (first load, or new filters) is the
    // baseline: nothing in it counts as "new". Only later arrivals flash.
    if (!seen.current || seen.current.scope !== scope) {
      if (ids.length === 0) return;
      seen.current = { scope, ids: new Set(ids) };
      setFresh(new Set());
      return;
    }
    const arrived = ids.filter((id) => !seen.current.ids.has(id));
    arrived.forEach((id) => seen.current.ids.add(id));
    if (arrived.length) setFresh(new Set(arrived));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return fresh;
}

const STATUS_TONE = { success: 'ok', failed: 'fail', pending: 'wait', processing: 'run' };

/**
 * Terminal-style feed of the latest events: time, outcome, HTTP code, type,
 * endpoint and duration on one line each. New rows flash as they arrive.
 */
export function LiveTail({ events }) {
  const fresh = useNewIds(events.map((e) => e.id));
  return (
    <ol className="divide-y divide-line/70 font-mono text-[12px]">
      {events.map((event) => (
        <li key={event.id} className={cx(fresh.has(event.id) && 'animate-flash')}>
          <Link to={`/events/${event.id}`} className="group grid grid-cols-[64px_10px_34px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 hover:bg-subtle/70 sm:grid-cols-[64px_10px_34px_minmax(0,1fr)_minmax(0,0.8fr)_60px]">
            <span className="text-faint">{formatClock(event.receivedAt)}</span>
            <Dot tone={STATUS_TONE[event.status]} live={event.status === 'pending' || event.status === 'processing'} />
            <HttpCode code={event.responseStatus} />
            <span className="truncate text-fg">{event.eventType}</span>
            <span className="hidden truncate font-sans text-[12.5px] text-muted sm:block">{event.endpoint?.name ?? 'deleted endpoint'}</span>
            <span className="text-right text-faint">{formatDuration(event.durationMs)}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** Failed events with the error and a one-click replay. */
export function FailureQueue({ events, onReplay, replayingId }) {
  return (
    <ul className="divide-y divide-line/70">
      {events.map((event) => (
        <li key={event.id} className="group flex gap-3 px-4 py-3">
          <span className="mt-1.5 h-[calc(100%-12px)] w-[2px] shrink-0 self-stretch rounded-full bg-fail/70" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Link to={`/events/${event.id}`} className="truncate font-mono text-[12.5px] font-medium hover:underline">{event.eventType}</Link>
              <HttpCode code={event.responseStatus} />
              {event.isDemo && <DemoBadge />}
            </div>
            <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-muted">{event.errorMessage ?? 'Processing failed'}</p>
            <p className="mt-1 text-[11.5px] text-faint">
              {event.endpoint?.name ?? 'deleted endpoint'} · {timeAgo(event.receivedAt)} · {event.attemptCount} attempt{event.attemptCount === 1 ? '' : 's'}
            </p>
          </div>
          <Button
            size="xs"
            variant="secondary"
            className="self-center"
            loading={replayingId === event.id}
            disabled={Boolean(replayingId)}
            onClick={() => onReplay(event)}
            aria-label={`Replay ${event.id}`}
          >
            {replayingId !== event.id && <RotateCcw className="size-3" />} Replay
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Per-endpoint reliability table. */
export function EndpointHealthTable({ rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-left text-[13px]">
        <thead>
          <tr className="border-b border-line">
            <th className="eyebrow px-4 py-2 font-medium">Endpoint</th>
            <th className="eyebrow px-2 py-2 text-right font-medium">Events</th>
            <th className="eyebrow w-[34%] px-4 py-2 font-medium">Delivered</th>
            <th className="eyebrow px-4 py-2 text-right font-medium">Last</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((ep) => {
            const rate = ep.total ? (ep.total - ep.failed) / ep.total : 0;
            const tone = rate >= 0.95 ? 'ok' : rate >= 0.8 ? 'wait' : 'fail';
            return (
              <tr key={ep.id} className="group border-b border-line/70 last:border-0 hover:bg-subtle/60">
                <td className="px-4 py-2.5">
                  <Link to={`/endpoints/${ep.id}`} className="flex items-center gap-2">
                    <Dot tone={ep.isActive === false ? 'off' : tone} />
                    <span className="truncate font-medium group-hover:underline">{ep.name}</span>
                    <ArrowUpRight className="size-3 text-faint opacity-0 group-hover:opacity-100" />
                  </Link>
                </td>
                <td className="px-2 py-2.5 text-right font-mono text-[12px]">{formatNumber(ep.total)}</td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Meter value={rate} tone={tone} className="flex-1" />
                    <span className="w-10 text-right font-mono text-[11.5px] text-muted">{(rate * 100).toFixed(0)}%</span>
                  </div>
                </td>
                <td className="px-4 py-2.5 text-right text-[12px] whitespace-nowrap text-faint">{ep.lastEventAt ? timeAgo(ep.lastEventAt) : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
