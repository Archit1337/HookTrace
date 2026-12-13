import { ArrowUpRight, RotateCcw } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { useApi } from '../../hooks/useApi.js';
import { useReplay } from '../../hooks/useReplay.js';
import { eventsApi } from '../../services/hooktrace.js';
import { formatBytes, formatDateTime, formatDuration } from '../../utils/format.js';
import { CopyButton } from '../common/CopyButton.jsx';
import { JsonViewer } from '../common/JsonViewer.jsx';
import { Drawer } from '../common/Modal.jsx';
import { ErrorState } from '../common/States.jsx';
import { HttpCode, StatusBadge } from '../common/StatusBadge.jsx';
import { Button, DemoBadge, Skeleton } from '../common/ui.jsx';
import { AttemptWaterfall } from './AttemptTimeline.jsx';

/**
 * Side-panel preview of one event, opened from the explorer without leaving
 * the list (master-detail). Shows the essentials and offers replay; the full
 * trace page has the headers and response tabs.
 */
export function EventPreview({ eventId, onClose, onChanged }) {
  const { data, error, reload, setData } = useApi(() => eventsApi.get(eventId), [eventId], { enabled: Boolean(eventId) });
  const { replay, replayingId } = useReplay();
  const event = data?.event?.id === eventId ? data.event : null;
  const inFlight = event && (event.status === 'pending' || event.status === 'processing');

  useEffect(() => {
    if (!inFlight) return undefined;
    const timer = setInterval(() => reload({ silent: true }), 1000);
    return () => clearInterval(timer);
  }, [inFlight, reload]);

  const onReplay = async () => {
    const updated = await replay(eventId);
    if (updated) setData({ event: updated });
    else reload({ silent: true });
    onChanged?.();
  };

  return (
    <Drawer
      open={Boolean(eventId)}
      onClose={onClose}
      title={
        event ? (
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-[15px] font-semibold">{event.eventType}</h2>
            <StatusBadge status={event.status} size="sm" />
            {event.isDemo && <DemoBadge />}
          </div>
        ) : (
          <Skeleton className="h-5 w-48" />
        )
      }
      subtitle={
        <div className="flex items-center gap-1 font-mono text-[11.5px] text-faint">
          {eventId}
          <CopyButton value={eventId ?? ''} label="Copy event id" className="h-5" />
        </div>
      }
      footer={
        event && (
          <>
            <Link to={`/events/${event.id}`}>
              <Button size="sm" variant="secondary">Open full trace <ArrowUpRight className="size-3.5" /></Button>
            </Link>
            <div className="flex-1" />
            {event.status === 'failed' && (
              <Button size="sm" variant="accent" onClick={onReplay} loading={replayingId === event.id}>
                {replayingId !== event.id && <RotateCcw className="size-3.5" />} Replay with original payload
              </Button>
            )}
          </>
        )
      }
    >
      {error && !event ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !event ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-20" />
          <Skeleton className="h-40" />
          <Skeleton className="h-56" />
        </div>
      ) : (
        <div className="animate-fade-in">
          <dl className="grid grid-cols-2 border-b border-line sm:grid-cols-3">
            {[
              ['Endpoint', event.endpoint?.name ?? 'deleted'],
              ['Received', formatDateTime(event.receivedAt)],
              ['HTTP', <HttpCode key="h" code={event.responseStatus} />],
              ['Attempts', <span key="a" className="font-mono">{event.attemptCount}</span>],
              ['Duration', <span key="d" className="font-mono">{formatDuration(event.durationMs)}</span>],
              ['Size', <span key="s" className="font-mono">{formatBytes(event.sizeBytes)}</span>],
            ].map(([label, value], i) => (
              <div key={label} className={`border-line px-5 py-3 ${i % 3 !== 2 ? 'sm:border-r' : ''} ${i % 2 === 0 ? 'max-sm:border-r' : ''} ${i >= 2 ? 'max-sm:border-t' : ''} ${i >= 3 ? 'sm:border-t' : ''}`}>
                <dt className="eyebrow">{label}</dt>
                <dd className="mt-1 truncate text-[13px]">{value}</dd>
              </div>
            ))}
          </dl>

          {event.status === 'failed' && event.errorMessage && (
            <div className="mx-5 mt-4 rounded-[8px] border border-fail/25 bg-fail/[0.05] px-3 py-2.5" role="alert">
              <div className="eyebrow mb-1 text-fail">Latest error</div>
              <p className="font-mono text-[12px] break-words text-fail">{event.errorMessage}</p>
            </div>
          )}

          <section className="mt-4">
            <h3 className="eyebrow px-5 pb-2">Attempts</h3>
            <div className="border-y border-line">
              <AttemptWaterfall event={event} />
            </div>
          </section>

          <section className="p-5">
            <JsonViewer data={event.payload} title="Payload" meta={formatBytes(event.sizeBytes)} maxHeight="max-h-[22rem]" />
          </section>
        </div>
      )}
    </Drawer>
  );
}
