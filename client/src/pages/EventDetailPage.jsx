import { ArrowLeft, Check, KeyRound, RotateCcw, ShieldOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { CopyButton } from '../components/common/CopyButton.jsx';
import { HeadersTable, JsonViewer } from '../components/common/JsonViewer.jsx';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { ErrorState } from '../components/common/States.jsx';
import { HttpCode, StatusBadge } from '../components/common/StatusBadge.jsx';
import { Badge, Button, cx, DemoBadge, Kbd, Panel, PanelHeader, Skeleton } from '../components/common/ui.jsx';
import { AttemptWaterfall } from '../components/events/AttemptTimeline.jsx';
import { useApi } from '../hooks/useApi.js';
import { useReplay } from '../hooks/useReplay.js';
import { eventsApi } from '../services/hooktrace.js';
import { formatBytes, formatDateTime, formatDuration, timeAgo } from '../utils/format.js';
import { eventToCurl } from '../utils/samples.js';

const TABS = [
  { id: 'payload', label: 'Payload', key: '1' },
  { id: 'headers', label: 'Headers', key: '2' },
  { id: 'response', label: 'Response', key: '3' },
];

const isTyping = (t) => t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;

export default function EventDetailPage() {
  const { eventId } = useParams();
  const [tab, setTab] = useState('payload');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { replay, replayingId } = useReplay();

  const { data, error, reload, setData } = useApi(() => eventsApi.get(eventId), [eventId]);
  const event = data?.event;
  const inFlight = event && (event.status === 'pending' || event.status === 'processing');
  const canReplay = event?.status === 'failed';

  // While the event is still pending/processing, re-fetch every second until it settles.
  useEffect(() => {
    if (!inFlight) return undefined;
    const timer = setInterval(() => reload({ silent: true }), 1000);
    return () => clearInterval(timer);
  }, [inFlight, reload]);

  // Shortcuts: 1/2/3 switch tabs, R opens the replay confirmation.
  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role="dialog"]')) return;
      const t = TABS.find((x) => x.key === e.key);
      if (t) setTab(t.id);
      if (e.key.toLowerCase() === 'r' && canReplay) {
        e.preventDefault();
        setConfirmOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canReplay]);

  const runReplay = async () => {
    const updated = await replay(eventId);
    setConfirmOpen(false);
    if (updated) setData({ event: updated });
    else reload({ silent: true });
  };

  if (error && !event) {
    return (
      <div>
        <BackLink />
        <Panel><ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} /></Panel>
      </div>
    );
  }
  if (!event) return <DetailSkeleton />;

  const headerCount = Object.keys(event.headers ?? {}).length;

  return (
    <div className="animate-fade-in">
      <BackLink />

      {/* ---------- header ---------- */}
      <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="eyebrow mb-2">Event · received {timeAgo(event.receivedAt)}</div>
          <h1 className="truncate font-mono text-[22px] font-semibold tracking-[-0.02em] sm:text-[26px]">{event.eventType}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StatusBadge status={event.status} />
            <span className="inline-flex h-[22px] items-center gap-0.5 rounded-[5px] border border-line bg-panel pr-0.5 pl-2 font-mono text-[11.5px] text-muted">
              {event.id}
              <CopyButton value={event.id} label="Copy event id" className="h-5" />
            </span>
            {event.signatureVerified ? (
              <Badge tone="ok"><KeyRound className="size-3" /> Signature verified</Badge>
            ) : (
              <Badge><ShieldOff className="size-3" /> Unsigned</Badge>
            )}
            {event.isDemo && <DemoBadge />}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {event.endpoint && (
            <Link to={`/endpoints/${event.endpoint.id}`}>
              <Button size="sm" variant="secondary">{event.endpoint.name}</Button>
            </Link>
          )}
          {canReplay && (
            <Button variant="accent" size="sm" onClick={() => setConfirmOpen(true)}>
              <RotateCcw className="size-3.5" /> Replay event <span className="ml-1 rounded-[3px] bg-white/20 px-1 font-mono text-[10px]">R</span>
            </Button>
          )}
        </div>
      </header>

      <Lifecycle event={event} />

      {event.status === 'failed' && event.errorMessage && (
        <div className="mt-4 flex gap-3 rounded-[10px] border border-fail/25 bg-fail/[0.05] px-4 py-3" role="alert">
          <span className="mt-1.5 w-[3px] self-stretch rounded-full bg-fail" />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-fail">Processing failed with HTTP {event.responseStatus}</p>
            <p className="mt-1 font-mono text-[12px] break-words text-fail/90">{event.errorMessage}</p>
            <p className="mt-2 text-[12px] text-muted">
              {event.responseStatus === 422
                ? 'This is a payload problem: replaying the same payload will fail again until the sender fixes it.'
                : 'This looks transient. Once the cause is fixed, replay the event with its original payload.'}
            </p>
          </div>
        </div>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <Panel className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-x-2 border-b border-line pr-3" role="tablist" aria-label="Event data">
              <div className="flex gap-1 px-2">
                {TABS.map(({ id, label, key }) => (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => setTab(id)}
                    className={cx('relative flex h-11 cursor-pointer items-center gap-2 px-3 text-[13px] transition-colors', tab === id ? 'font-medium text-fg' : 'text-muted hover:text-fg')}
                  >
                    {label}
                    {id === 'headers' && <span className="font-mono text-[10.5px] text-faint">{headerCount}</span>}
                    <span className="hidden sm:inline"><Kbd>{key}</Kbd></span>
                    {tab === id && <span className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-fg" />}
                  </button>
                ))}
              </div>
              {tab === 'payload' && (
                <div className="flex items-center gap-1 pb-2 pl-2 sm:p-0">
                  <CopyButton value={JSON.stringify(event.payload, null, 2)} label="Copy payload" showLabel />
                  <CopyButton value={eventToCurl(event, window.location.origin)} label="Copy as cURL" showLabel />
                </div>
              )}
            </div>
            <div role="tabpanel">
              {tab === 'payload' && <JsonViewer data={event.payload} title="Request body" meta={`${formatBytes(event.sizeBytes)} · application/json`} bare maxHeight="max-h-[34rem]" />}
              {tab === 'headers' && (
                <div className="space-y-3 p-4">
                  <HeadersTable headers={event.headers} />
                  <p className="text-[12px] text-faint">Credential headers such as Authorization and Cookie are redacted before storage.</p>
                </div>
              )}
              {tab === 'response' &&
                (event.attemptCount === 0 ? (
                  <p className="p-5 text-[13px] text-muted">No processing result yet.</p>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-line px-4 py-2.5 text-[12.5px] text-muted">
                      <span>Status <HttpCode code={event.responseStatus} /></span>
                      <span>Duration <span className="font-mono text-fg">{formatDuration(event.durationMs)}</span></span>
                      <span>Processed <span className="text-fg">{formatDateTime(event.processedAt)}</span></span>
                    </div>
                    <JsonViewer data={event.responseBody} title="Latest response (simulated processor)" bare />
                  </>
                ))}
            </div>
          </Panel>

          <Panel className="overflow-hidden">
            <PanelHeader
              title="Delivery attempts"
              description="Every processing attempt in order. History is append-only; nothing is overwritten."
              action={<span className="font-mono text-[12px] text-muted">{event.attemptCount} total</span>}
            />
            <AttemptWaterfall event={event} expandLatest />
          </Panel>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">
          <Panel>
            <PanelHeader title="Specification" />
            <dl className="divide-y divide-line/70 text-[13px]">
              <Spec label="Endpoint">{event.endpoint ? <Link className="hover:underline" to={`/endpoints/${event.endpoint.id}`}>{event.endpoint.name}</Link> : 'deleted'}</Spec>
              <Spec label="Method"><span className="font-mono">{event.method}</span></Spec>
              <Spec label="Received"><span title={event.receivedAt}>{formatDateTime(event.receivedAt)}</span></Spec>
              <Spec label="Last processed">{formatDateTime(event.processedAt)}</Spec>
              <Spec label="HTTP response"><HttpCode code={event.responseStatus} /></Spec>
              <Spec label="Duration"><span className="font-mono">{formatDuration(event.durationMs)}</span></Spec>
              <Spec label="Payload size"><span className="font-mono">{formatBytes(event.sizeBytes)}</span></Spec>
              <Spec label="Source IP"><span className="font-mono">{event.sourceIp ?? '—'}</span></Spec>
            </dl>
          </Panel>
          <Panel className="p-4 text-[12.5px] leading-relaxed text-muted">
            <div className="eyebrow mb-2">About replay</div>
            Replay re-runs processing with the <span className="text-fg">original payload and headers</span> and appends a new attempt. Real handlers must be
            idempotent: HookTrace does not guarantee exactly-once processing.
          </Panel>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => !replayingId && setConfirmOpen(false)}
        onConfirm={runReplay}
        loading={Boolean(replayingId)}
        tone="primary"
        title="Replay this event?"
        confirmLabel={`Replay as attempt #${event.attemptCount + 1}`}
      >
        <p>
          HookTrace will process <span className="font-mono text-fg">{event.id}</span> again using its original payload. Attempt #{event.attemptCount + 1} is added
          to the history; earlier attempts are kept.
        </p>
        <p className="rounded-[8px] border border-wait/30 bg-wait/[0.06] p-3 text-[12.5px] text-fg">
          <span className="font-semibold text-wait">Duplicate side effects.</span> In a real integration, replaying can repeat a business action (e.g. confirming an
          order twice). Make sure your handler is idempotent.
        </p>
      </ConfirmDialog>
    </div>
  );
}

function BackLink() {
  return (
    <Link to="/events" className="mb-5 inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-fg">
      <ArrowLeft className="size-3.5" /> All events
    </Link>
  );
}

function Spec({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-right">{children}</dd>
    </div>
  );
}

/** Horizontal stepper: Received → Signature → Stored → Processed. */
function Lifecycle({ event }) {
  const processed = event.status === 'success' || event.status === 'failed';
  const steps = [
    { label: 'Received', detail: formatDateTime(event.receivedAt), state: 'done' },
    { label: 'Signature', detail: event.signatureVerified ? 'HMAC-SHA256 verified' : 'not required', state: event.signatureVerified ? 'done' : 'skip' },
    { label: 'Stored', detail: 'persisted before 202 Accepted', state: 'done' },
    {
      label: 'Processed',
      detail: processed ? `HTTP ${event.responseStatus} after ${event.attemptCount} attempt${event.attemptCount === 1 ? '' : 's'}` : `${event.status}…`,
      state: event.status === 'success' ? 'done' : event.status === 'failed' ? 'fail' : 'run',
    },
  ];
  const marker = {
    done: 'border-ok bg-ok text-white',
    skip: 'border-line-strong bg-panel text-faint',
    fail: 'border-fail bg-fail text-white',
    run: 'border-run bg-run/15 text-run animate-beacon',
  };
  return (
    <Panel className="px-5 py-4">
      <ol className="grid grid-cols-2 gap-y-4 sm:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.label} className="relative min-w-0 pr-4">
            {i < steps.length - 1 && <span className="absolute top-[9px] right-0 left-6 hidden h-px bg-line-strong sm:block" />}
            <div className="relative flex items-center gap-2">
              <span className={cx('grid size-[19px] shrink-0 place-items-center rounded-full border text-[10px] font-semibold', marker[s.state])}>
                {s.state === 'done' ? <Check className="size-3" strokeWidth={3} /> : s.state === 'fail' ? '!' : s.state === 'skip' ? '–' : ''}
              </span>
              <span className="bg-panel pr-2 text-[12.5px] font-semibold">{s.label}</span>
            </div>
            <p className="mt-1.5 truncate pl-[27px] font-mono text-[11px] text-faint">{s.detail}</p>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function DetailSkeleton() {
  return (
    <div>
      <Skeleton className="mb-6 h-4 w-20" />
      <Skeleton className="mb-3 h-3 w-40" />
      <Skeleton className="mb-3 h-8 w-80" />
      <Skeleton className="mb-6 h-5 w-96" />
      <Skeleton className="mb-4 h-20 w-full" />
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </div>
    </div>
  );
}
