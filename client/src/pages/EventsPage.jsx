import { AlignJustify, Rows3, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '../components/common/Brand.jsx';
import { Pagination } from '../components/common/Pagination.jsx';
import { EmptyState, ErrorState } from '../components/common/States.jsx';
import { Button, Dot, Kbd, Panel, SegmentedControl, Skeleton, Toggle } from '../components/common/ui.jsx';
import { UpdatedAgo, useNewIds } from '../components/dashboard/Widgets.jsx';
import { EventFilters, StatusTabs, TIME_PRESETS } from '../components/events/EventFilters.jsx';
import { EventsTable } from '../components/events/EventList.jsx';
import { EventPreview } from '../components/events/EventPreview.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { endpointsApi, eventsApi } from '../services/hooktrace.js';
import { formatNumber } from '../utils/format.js';

const FILTER_KEYS = ['q', 'status', 'endpoint', 'eventType', 'range', 'from', 'to', 'sort', 'page', 'limit', 'event'];
const isTyping = (t) => t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;

/**
 * Event explorer. Filters live in the URL query string (?status=failed&page=2),
 * so every view is shareable and the Back button works. Filtering, sorting and
 * pagination happen on the server. Clicking a row opens a preview drawer
 * (?event=evt_…) without leaving the list.
 */
export default function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { density, setDensity } = usePreferences();
  const [live, setLive] = useState(true);
  const [cursor, setCursor] = useState(-1);
  const [updatedAt, setUpdatedAt] = useState(null);
  const searchRef = useRef(null);

  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, searchParams.get(k) ?? '']));
  const page = Number(filters.page) || 1;
  const limit = Number(filters.limit) || 20;

  const updateFilters = (changes) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in changes) && !('event' in changes)) next.delete('page'); // a filter change goes back to page 1
    setSearchParams(next, { replace: !('event' in changes) });
  };

  // Relative presets ("last hour") are turned into a "from" timestamp on every
  // request, so live refresh keeps the window moving. Custom dates cover whole days.
  const buildQuery = () => {
    const preset = TIME_PRESETS.find((p) => p.value === filters.range && p.ms);
    return {
      q: filters.q,
      status: filters.status,
      endpoint: filters.endpoint,
      eventType: filters.eventType,
      sort: filters.sort,
      page,
      limit,
      from: preset ? new Date(Date.now() - preset.ms).toISOString() : filters.from ? new Date(`${filters.from}T00:00:00`).toISOString() : '',
      to: !preset && filters.to ? new Date(`${filters.to}T23:59:59.999`).toISOString() : '',
    };
  };

  const listKey = FILTER_KEYS.filter((k) => k !== 'event').map((k) => filters[k]).join('|');
  const { data, loading, error, reload } = useApi(
    async () => {
      const result = await eventsApi.list(buildQuery());
      setUpdatedAt(Date.now());
      return { ...result, scope: listKey }; // tag the page with the filters it was fetched for
    },
    [listKey],
    { pollMs: live ? 5000 : 0 },
  );
  const { data: endpointData } = useApi(() => endpointsApi.list(), []);
  const { data: typeData } = useApi(() => eventsApi.types(), []);

  const items = useMemo(() => data?.items ?? [], [data]);
  const fresh = useNewIds(items.map((e) => e.id), data?.scope);
  const hasFilters = ['q', 'status', 'endpoint', 'eventType', 'range', 'from', 'to'].some((k) => filters[k]);

  useEffect(() => setCursor(-1), [listKey]);

  // Keyboard: "/" search, J/K move, Enter preview, L live.
  const stateRef = useRef();
  stateRef.current = { items, cursor };
  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role="dialog"]')) return;
      const { items: rows, cursor: current } = stateRef.current;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'j' && rows.length) {
        setCursor(Math.min(current + 1, rows.length - 1));
      } else if (e.key === 'k' && rows.length) {
        setCursor(Math.max(current - 1, 0));
      } else if (e.key === 'Enter' && rows[current]) {
        updateFilters({ event: rows[current].id });
      } else if (e.key === 'l') {
        setLive((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={`Explorer · ${data ? `${formatNumber(data.statusCounts?.all ?? data.pagination.total)} events` : 'loading'}`}
        title="Events"
        description="Every request your endpoints received, newest first. Select a row to inspect it."
        actions={
          <>
            <UpdatedAgo at={updatedAt} />
            <label className="flex h-8 items-center gap-2 rounded-[8px] border border-line bg-panel px-2.5 text-[12.5px] text-muted" title="Toggle live updates (L)">
              <Dot tone={live ? 'ok' : 'off'} live={live} />
              Live
              <Toggle size="sm" checked={live} onChange={setLive} label="Toggle live refresh" />
            </label>
            <SegmentedControl
              ariaLabel="Row density"
              value={density}
              onChange={setDensity}
              options={[
                { value: 'comfortable', label: '', icon: Rows3, title: 'Comfortable rows' },
                { value: 'compact', label: '', icon: AlignJustify, title: 'Compact rows' },
              ]}
            />
            <Button size="icon" onClick={() => reload()} aria-label="Refresh" title="Refresh">
              <RefreshCw className={loading ? 'size-3.5 animate-spin' : 'size-3.5'} />
            </Button>
          </>
        }
      />

      <Panel className="overflow-hidden">
        <div className="border-b border-line">
          <StatusTabs value={filters.status} counts={data?.statusCounts} onChange={(status) => updateFilters({ status })} />
        </div>
        <EventFilters
          filters={filters}
          onChange={updateFilters}
          endpoints={endpointData?.endpoints}
          eventTypes={typeData?.eventTypes}
          searchRef={searchRef}
        />

        {error && !data ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data ? (
          <div className="space-y-2 p-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
        ) : items.length === 0 ? (
          hasFilters ? (
            <EmptyState
              illustration="filter"
              title="No events match these filters"
              description="Try another status, endpoint or time range."
              action={<Button size="sm" onClick={() => updateFilters({ q: '', status: '', endpoint: '', eventType: '', range: '', from: '', to: '' })}>Clear filters</Button>}
            />
          ) : (
            <EmptyState
              illustration="signal"
              title="No events received yet"
              description="Send a request to one of your endpoint URLs and it appears here within seconds."
              action={<Link to="/endpoints"><Button size="sm" variant="primary">Go to endpoints</Button></Link>}
            />
          )
        ) : (
          <>
            <EventsTable
              events={items}
              density={density}
              cursor={cursor}
              onCursor={setCursor}
              fresh={fresh}
              selectedId={filters.event}
              onOpen={(event) => updateFilters({ event: event.id })}
            />
            <Pagination
              pagination={data.pagination}
              onPageChange={(p) => updateFilters({ page: String(p) })}
              onLimitChange={(n) => updateFilters({ limit: n === 20 ? '' : String(n) })}
            />
          </>
        )}
      </Panel>

      <p className="mt-3 hidden items-center gap-3 text-[11.5px] text-faint md:flex">
        <span className="flex items-center gap-1"><Kbd>J</Kbd><Kbd>K</Kbd> move</span>
        <span className="flex items-center gap-1"><Kbd>↵</Kbd> preview</span>
        <span className="flex items-center gap-1"><Kbd>/</Kbd> search</span>
        <span className="flex items-center gap-1"><Kbd>L</Kbd> live</span>
      </p>

      <EventPreview eventId={filters.event || null} onClose={() => updateFilters({ event: '' })} onChanged={() => reload({ silent: true })} />
    </div>
  );
}
