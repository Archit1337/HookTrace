import { useState } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '../components/common/Brand.jsx';
import { EmptyState, ErrorState } from '../components/common/States.jsx';
import { Button, Delta, Panel, PanelHeader, SegmentedControl, Skeleton } from '../components/common/ui.jsx';
import { LatencyChart, RankedBars, SeriesLegend, StatusStrip, SuccessRateChart, TrafficChart } from '../components/dashboard/Charts.jsx';
import { KpiCell, KpiStrip } from '../components/dashboard/Kpi.jsx';
import { EndpointHealthTable, UpdatedAgo } from '../components/dashboard/Widgets.jsx';
import { useApi } from '../hooks/useApi.js';
import { eventsApi } from '../services/hooktrace.js';
import { formatNumber, formatPercent } from '../utils/format.js';

const RANGES = [
  { value: '24h', label: '24 hours', prev: 'prev. 24h' },
  { value: '7d', label: '7 days', prev: 'prev. 7d' },
  { value: '30d', label: '30 days', prev: 'prev. 30d' },
];

export default function AnalyticsPage() {
  const [range, setRange] = useState('7d');
  const [updatedAt, setUpdatedAt] = useState(null);
  const { data, error, reload } = useApi(
    async () => {
      const result = await eventsApi.stats(range);
      setUpdatedAt(Date.now());
      return result;
    },
    [range],
    { pollMs: 10000 },
  );

  const rangeMeta = RANGES.find((r) => r.value === range);
  const win = data?.window;
  const prev = data?.previous;
  const timeline = data?.timeline ?? [];
  const peak = timeline.reduce((best, p) => {
    const total = p.success + p.failed + p.pending;
    return total > best.total ? { total, bucket: p.bucket } : best;
  }, { total: 0, bucket: null });
  const bucketWord = range === '24h' ? 'hour' : 'day';

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="Insights"
        title="Analytics"
        description="Traffic, reliability and processing time, computed by MongoDB aggregation over your stored events."
        actions={
          <>
            <UpdatedAgo at={updatedAt} />
            <SegmentedControl ariaLabel="Time range" value={range} onChange={setRange} options={RANGES} />
          </>
        }
      />

      {error && !data ? (
        <Panel><ErrorState error={error} onRetry={reload} /></Panel>
      ) : data && data.totals.total === 0 ? (
        <Panel>
          <EmptyState
            illustration="signal"
            title="No data to analyse yet"
            description="Analytics appear once your endpoints receive events."
            action={<Link to="/endpoints"><Button size="sm" variant="primary">Go to endpoints</Button></Link>}
          />
        </Panel>
      ) : (
        <div className="space-y-4">
          <KpiStrip>
            <KpiCell label={`Events · ${rangeMeta.label}`} value={formatNumber(win?.total)} loading={!data} delta={win && <Delta current={win.total} previous={prev?.total} suffix={`vs ${rangeMeta.prev}`} />} />
            <KpiCell
              label="Success rate"
              value={win?.successRate === null ? '—' : formatPercent(win?.successRate)}
              loading={!data}
              delta={win && win.successRate !== null && <Delta current={win.successRate} previous={prev?.successRate} mode="points" suffix={`vs ${rangeMeta.prev}`} />}
            />
            <KpiCell
              label={`Busiest ${bucketWord}`}
              value={formatNumber(peak.total)}
              unit="events"
              loading={!data}
              footnote={peak.bucket ? new Date(peak.bucket).toLocaleString('en-IN', range === '24h' ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short' }) : 'no traffic'}
            />
            <KpiCell
              label="p95 processing"
              value={win?.p95Ms === null || win?.p95Ms === undefined ? '—' : formatNumber(win.p95Ms)}
              unit={win?.p95Ms !== null && win?.p95Ms !== undefined ? 'ms' : undefined}
              loading={!data}
              footnote={win?.p50Ms !== null && win?.p50Ms !== undefined ? `median ${win.p50Ms} ms` : 'no processed events'}
            />
          </KpiStrip>

          <Panel>
            <PanelHeader index="01" title="Traffic by outcome" description={`Events per ${bucketWord} (UTC buckets)`} action={<SeriesLegend />} />
            <div className="px-3 pt-4 pb-2">{data ? <TrafficChart data={timeline} range={range} height={300} /> : <Skeleton className="h-[300px]" />}</div>
            {win && (
              <div className="border-t border-line px-4 py-3">
                <StatusStrip success={win.success} failed={win.failed} pending={win.pending} />
              </div>
            )}
          </Panel>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel>
              <PanelHeader index="02" title="Success rate" description={`Per ${bucketWord}; dashed line marks 90%`} />
              <div className="px-3 pt-4 pb-2">{data ? <SuccessRateChart data={timeline} range={range} /> : <Skeleton className="h-[200px]" />}</div>
            </Panel>
            <Panel>
              <PanelHeader index="03" title="Processing time" description={`Average duration of the latest attempt, per ${bucketWord}`} />
              <div className="px-3 pt-4 pb-2">{data ? <LatencyChart data={timeline} range={range} /> : <Skeleton className="h-[200px]" />}</div>
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <Panel>
              <PanelHeader index="04" title="Top event types" description="All time" />
              <div className="p-4">{data ? (data.byEventType.length ? <RankedBars rows={data.byEventType} /> : <p className="text-[13px] text-muted">No events.</p>) : <Skeleton className="h-48" />}</div>
            </Panel>
            <Panel>
              <PanelHeader index="05" title="Endpoint reliability" description="Busiest endpoints, all time" />
              {data ? <EndpointHealthTable rows={data.byEndpoint} /> : <div className="p-4"><Skeleton className="h-48" /></div>}
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
