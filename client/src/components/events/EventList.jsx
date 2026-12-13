import { ArrowUpRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { formatDateTime, formatDuration, formatShort, timeAgo } from '../../utils/format.js';
import { AttemptDots, HttpCode, StatusBadge } from '../common/StatusBadge.jsx';
import { cx, DemoBadge } from '../common/ui.jsx';

const RAIL = { success: 'bg-ok', failed: 'bg-fail', pending: 'bg-wait', processing: 'bg-run' };

/**
 * Events table for the explorer. Rows open a preview (onOpen); the arrow icon
 * links to the full trace page. `cursor` is the keyboard-selected row (J/K).
 */
export function EventsTable({ events, density = 'comfortable', cursor = -1, onOpen, onCursor, fresh = new Set(), selectedId }) {
  const bodyRef = useRef(null);
  const compact = density === 'compact';
  const cell = compact ? 'py-1.5' : 'py-2.5';

  useEffect(() => {
    if (cursor < 0) return;
    bodyRef.current?.children[cursor]?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[880px] border-separate border-spacing-0 text-left text-[13px]">
        <thead className="sticky top-0 z-[1] bg-panel">
          <tr>
            {[
              ['Status', 'pl-5 w-[118px]'],
              ['Event', ''],
              ['Endpoint', 'w-[18%]'],
              ['Attempts', 'w-[96px]'],
              ['HTTP', 'w-[64px]'],
              ['Duration', 'w-[88px] text-right'],
              ['Received', 'w-[150px] text-right pr-5'],
            ].map(([h, cls]) => (
              <th key={h} className={cx('eyebrow border-b border-line px-3 py-2 font-medium', cls)}>{h}</th>
            ))}
            <th className="w-9 border-b border-line" />
          </tr>
        </thead>
        <tbody ref={bodyRef}>
          {events.map((event, index) => {
            const active = index === cursor;
            const selected = event.id === selectedId;
            return (
              <tr
                key={event.id}
                onClick={(e) => {
                  if (e.target.closest('a')) return;
                  onCursor?.(index);
                  onOpen?.(event);
                }}
                aria-selected={selected}
                className={cx(
                  'group cursor-pointer transition-colors [&>td]:border-b [&>td]:border-line/70',
                  fresh.has(event.id) && 'animate-flash',
                  selected ? 'bg-accent/[0.06]' : active ? 'bg-subtle' : 'hover:bg-subtle/60',
                )}
              >
                <td className={cx('relative pr-3 pl-5', cell)}>
                  <span className={cx('absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r-full', RAIL[event.status], !(active || selected) && 'opacity-0 group-hover:opacity-100')} />
                  <StatusBadge status={event.status} size="sm" />
                </td>
                <td className={cx('px-3', cell)}>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-mono text-[12.5px] font-medium">{event.eventType}</span>
                    {event.isDemo && <DemoBadge />}
                  </div>
                  {!compact && <div className="mt-0.5 font-mono text-[11px] text-faint">{event.id}</div>}
                </td>
                <td className={cx('max-w-0 truncate px-3 text-muted', cell)}>{event.endpoint?.name ?? <span className="italic">deleted</span>}</td>
                <td className={cx('px-3', cell)}><AttemptDots count={event.attemptCount} status={event.status} /></td>
                <td className={cx('px-3', cell)}><HttpCode code={event.responseStatus} /></td>
                <td className={cx('px-3 text-right font-mono text-[12px] text-muted', cell)}>{formatDuration(event.durationMs)}</td>
                <td className={cx('pr-5 pl-3 text-right whitespace-nowrap', cell)} title={formatDateTime(event.receivedAt)}>
                  <div className="font-mono text-[12px]">{formatShort(event.receivedAt)}</div>
                  {!compact && <div className="text-[11px] text-faint">{timeAgo(event.receivedAt)}</div>}
                </td>
                <td className={cx('pr-3', cell)}>
                  <Link
                    to={`/events/${event.id}`}
                    className="grid size-7 place-items-center rounded-[6px] text-faint opacity-0 group-hover:opacity-100 hover:bg-panel hover:text-fg focus:opacity-100"
                    aria-label={`Open ${event.id}`}
                    title="Open full trace"
                  >
                    <ArrowUpRight className="size-3.5" />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
