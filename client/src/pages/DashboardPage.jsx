import { ArrowRight, CircleAlert, CircleCheck, Database, Plus, Radio } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '../components/common/Brand.jsx';
import { EmptyState, ErrorState, Illustration } from '../components/common/States.jsx';
import { Button, Delta, Dot, Panel, PanelHeader, SegmentedControl, Skeleton, Toggle } from '../components/common/ui.jsx';
import { SeriesLegend, StatusStrip, TrafficChart } from '../components/dashboard/Charts.jsx';
import { KpiCell, KpiStrip } from '../components/dashboard/Kpi.jsx';
import { EndpointHealthTable, FailureQueue, LiveTail, UpdatedAgo } from '../components/dashboard/Widgets.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { demoApi, eventsApi } from '../services/hooktrace.js';
import { formatNumber, formatPercent } from '../utils/format.js';

const RANGES = [
  { value: '24h', label: '24h', long: 'last 24 hours', prev: 'prev. 24h' },
  { value: '7d', label: '7d', long: 'last 7 days', prev: 'prev. 7d' },
  { value: '30d', label: '30d', long: 'last 30 days', prev: 'prev. 30d' },
];

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [range, setRange] = useState('7d');
  const [live, setLive] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [replayingId, setReplayingId] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);

  // Every figure below comes from GET /api/events/stats (MongoDB aggregation).
  const { data, error, reload } = useApi(
    async () => {
      const result = await eventsApi.stats(range);
      setUpdatedAt(Date.now());
      return result;
    },
    [range],
    { pollMs: live ? 5000 : 0 },
  );
  const rangeMeta = RANGES.find((r) => r.value === range);

  const loadDemo = async () => {
    setSeeding(true);
    try {
      const result = await demoApi.seed();
      toast.success('Demo data loaded', `${result.endpoints} endpoints · ${result.events} events (marked as demo)`);
      reload();
    } catch (err) {
      toast.error('Could not load demo data', err.message);
    } finally {
      setSeeding(false);
    }
  };

  const replay = async (event) => {
    setReplayingId(event.id);
    try {
      const result = await eventsApi.replay(event.id);
      const attempt = result.event.attempts.at(-1);
      if (result.event.status === 'success') toast.success('Replay succeeded', `${event.id} · attempt #${attempt.attemptNumber} → ${attempt.responseStatus}`);
      else toast.error('Replay failed again', attempt.errorMessage);
    } catch (err) {
      toast.error('Replay not possible', err.message);
    } finally {
      setReplayingId(null);
      reload({ silent: true });
    }
  };

  const totals = data?.totals;
  const win = data?.window;
  const prev = data?.previous;
  const isEmpty = data && totals.total === 0;
  const loading = !data;
  const timeline = data?.timeline ?? [];

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={`Overview · ${rangeMeta.long}`}
        title={`${greeting()}, ${user?.name?.split(' ')[0] ?? 'there'}`}
        description="Live health of the webhooks your endpoints receive."
        actions={
          <>
            <UpdatedAgo at={updatedAt} />
            <label className="flex h-8 items-center gap-2 rounded-[8px] border border-line bg-panel px-2.5 text-[12.5px] text-muted">
              <Dot tone={live ? 'ok' : 'off'} live={live} />
              Live
              <Toggle size="sm" checked={live} onChange={setLive} label="Toggle live refresh" />
            </label>
            <SegmentedControl ariaLabel="Time range" value={range} onChange={setRange} options={RANGES} />
          </>
        }
      />

      {error && !data ? (
        <Panel><ErrorState error={error} onRetry={reload} /></Panel>
      ) : isEmpty ? (
        <Onboarding onLoadDemo={loadDemo} seeding={seeding} />
      ) : (
        <div className="space-y-4">
          {data && <HealthBanner win={win} totals={totals} rangeLabel={rangeMeta.long} />}

          <KpiStrip>
            <KpiCell
              label="Events received"
              value={formatNumber(win?.total)}
              loading={loading}
              delta={win && <Delta current={win.total} previous={prev?.total} suffix={`vs ${rangeMeta.prev}`} />}
              spark={timeline.map((p) => p.success + p.failed + p.pending)}
            />
            <KpiCell
              label="Success rate"
              value={win?.successRate === null ? '—' : formatPercent(win?.successRate)}
              loading={loading}
              delta={win && win.successRate !== null && <Delta current={win.successRate} previous={prev?.successRate} mode="points" suffix={`vs ${rangeMeta.prev}`} />}
              spark={timeline.map((p) => (p.success + p.failed ? (p.success / (p.success + p.failed)) * 100 : 100))}
              sparkTone="var(--ok)"
            />
            <KpiCell
              label="Failed"
              value={formatNumber(win?.failed)}
              tone={win?.failed ? 'text-fail' : undefined}
              loading={loading}
              delta={win && <Delta current={win.failed} previous={prev?.failed} goodWhen="down" suffix={`vs ${rangeMeta.prev}`} />}
              spark={timeline.map((p) => p.failed)}
              sparkTone="var(--fail)"
            />
            <KpiCell
              label="Processing · p50 / p95"
              value={win?.p50Ms === null || win?.p50Ms === undefined ? '—' : formatNumber(win.p50Ms)}
              unit={win?.p95Ms !== null && win?.p95Ms !== undefined ? `ms · ${formatNumber(win.p95Ms)} ms` : undefined}
              loading={loading}
              footnote="per attempt, this period"
              spark={timeline.map((p) => p.avgDurationMs ?? 0)}
              sparkTone="var(--accent)"
            />
            <KpiCell
              label="Recovered by replay"
              value={formatNumber(totals?.recoveredByReplay)}
              loading={loading}
              footnote={`all time · ${formatNumber(totals?.failed)} still failing`}
            />
          </KpiStrip>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
            <Panel className="flex flex-col">
              <PanelHeader index="01" title="Traffic" description={range === '24h' ? 'Events per hour, by outcome (UTC buckets)' : 'Events per day, by outcome (UTC buckets)'} action={<SeriesLegend />} />
              {/* grows to the height of the "Needs attention" panel beside it, at least 250px */}
              <div className="relative min-h-[250px] flex-1">
                <div className="absolute inset-0 px-3 pt-4 pb-2">
                  {data ? <TrafficChart data={timeline} range={range} height="100%" /> : <Skeleton className="size-full" />}
                </div>
              </div>
              {win && (
                <div className="border-t border-line px-4 py-3">
                  <StatusStrip success={win.success} failed={win.failed} pending={win.pending} />
                </div>
              )}
            </Panel>

            <Panel className="flex flex-col">
              <PanelHeader
                index="02"
                title="Needs attention"
                description="Most recent failures. Replay once the cause is fixed."
                action={<Link to="/events?status=failed" className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg">All <ArrowRight className="size-3" /></Link>}
              />
              {!data ? (
                <ListSkeleton />
              ) : data.recentFailures.length ? (
                <FailureQueue events={data.recentFailures} onReplay={replay} replayingId={replayingId} />
              ) : (
                <EmptyState illustration="check" title="Nothing is failing" description="Every processed event succeeded." className="flex-1" />
              )}
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Panel>
              <PanelHeader
                index="03"
                title="Live tail"
                description="Latest requests across all endpoints"
                action={<Link to="/events" className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg">Explorer <ArrowRight className="size-3" /></Link>}
              />
              {!data ? <ListSkeleton /> : data.recentEvents.length ? <LiveTail events={data.recentEvents} /> : <EmptyState compact title="Quiet so far" />}
            </Panel>
            <Panel>
              <PanelHeader
                index="04"
                title="Endpoint health"
                description="Share of events delivered without failure, all time"
                action={<Link to="/endpoints" className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg">Endpoints <ArrowRight className="size-3" /></Link>}
              />
              {!data ? <ListSkeleton /> : <EndpointHealthTable rows={data.byEndpoint} />}
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}

/** One-line verdict at the top of the page, computed from the selected window. */
function HealthBanner({ win, totals, rangeLabel }) {
  if (!win) return null;
  const failing = win.failed > 0;
  return (
    <div
      className={`flex flex-col gap-3 rounded-[10px] border px-4 py-3 sm:flex-row sm:items-center ${
        failing ? 'border-fail/25 bg-fail/[0.05]' : 'border-ok/25 bg-ok/[0.05]'
      }`}
      role="status"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {failing ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-fail" /> : <CircleCheck className="mt-0.5 size-4 shrink-0 text-ok" />}
        <p className="text-[13px]">
          {failing ? (
            <>
              <span className="font-semibold">{formatNumber(win.failed)} event{win.failed === 1 ? '' : 's'} failed</span>
              <span className="text-muted"> in the {rangeLabel}. Inspect the error, fix the cause, then replay.</span>
            </>
          ) : win.total ? (
            <>
              <span className="font-semibold">All clear.</span>
              <span className="text-muted"> Every event processed in the {rangeLabel} succeeded.</span>
            </>
          ) : (
            <>
              <span className="font-semibold">No traffic</span>
              <span className="text-muted"> in the {rangeLabel}. {formatNumber(totals.total)} events stored overall.</span>
            </>
          )}
          {win.pending > 0 && <span className="text-wait"> {win.pending} still in flight.</span>}
        </p>
      </div>
      {failing && (
        <Link to="/events?status=failed">
          <Button size="sm" variant="secondary">Review failures <ArrowRight className="size-3.5" /></Button>
        </Link>
      )}
    </div>
  );
}

/** First-run guide shown until the account has any events. */
function Onboarding({ onLoadDemo, seeding }) {
  const steps = [
    { title: 'Create an endpoint', body: 'Get a unique URL that accepts JSON POST requests.', action: <Link to="/endpoints?new=1"><Button size="sm" variant="primary"><Plus className="size-3.5" /> New endpoint</Button></Link> },
    { title: 'Send it a webhook', body: 'Use the built-in test sender, curl, Postman, or point a real provider at it.', code: 'curl -X POST <url> -d \'{"event":"payment.success"}\'' },
    { title: 'Inspect & replay', body: 'See payload, headers and every processing attempt. Replay failures with one click.' },
  ];
  return (
    <Panel className="overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.2fr]">
        <div className="flex flex-col justify-between gap-8 border-b border-line p-8 lg:border-r lg:border-b-0">
          <div>
            <Illustration name="signal" className="mb-6" />
            <h2 className="text-[20px] font-semibold tracking-[-0.02em]">No webhook events yet</h2>
            <p className="mt-2 max-w-sm text-[13.5px] leading-relaxed text-muted">
              Your overview fills in as soon as an endpoint receives its first request. Prefer to explore first? Load a clearly labelled demo set.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={onLoadDemo} loading={seeding}><Database className="size-3.5" /> Load demo data</Button>
            <span className="text-[12px] text-faint">3 endpoints · 48 events, removable anytime</span>
          </div>
        </div>
        <ol className="divide-y divide-line">
          {steps.map((step, i) => (
            <li key={step.title} className="flex gap-4 p-6">
              <span className="grid size-7 shrink-0 place-items-center rounded-full border border-line-strong font-mono text-[11px] text-muted">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[14px] font-semibold">{step.title}</h3>
                <p className="mt-1 text-[13px] text-muted">{step.body}</p>
                {step.code && <code className="mt-3 block truncate rounded-[6px] border border-line bg-sunken px-3 py-2 font-mono text-[11.5px] text-muted">{step.code}</code>}
                {step.action && <div className="mt-3">{step.action}</div>}
              </div>
              {i === 1 && <Radio className="hidden size-4 text-faint sm:block" />}
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-8 w-full" />)}
    </div>
  );
}

