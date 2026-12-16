import { ArrowUpRight, KeyRound, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { PageHeader } from '../components/common/Brand.jsx';
import { CopyButton } from '../components/common/CopyButton.jsx';
import { EmptyState, ErrorState } from '../components/common/States.jsx';
import { Badge, Button, cx, DemoBadge, Dot, Input, MiniBars, Panel, SegmentedControl, Skeleton, Toggle } from '../components/common/ui.jsx';
import { CreateEndpointModal, FAILURE_MODE_OPTIONS, SecretRevealModal } from '../components/endpoints/EndpointModals.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { endpointsApi } from '../services/hooktrace.js';
import { countOf, formatDateTime, formatNumber, timeAgoShort } from '../utils/format.js';

export default function EndpointsPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [secret, setSecret] = useState(null);
  const [pendingNav, setPendingNav] = useState(null);
  const [query, setQuery] = useState('');
  const [show, setShow] = useState('all');
  const createOpen = searchParams.get('new') === '1'; // modal state lives in the URL (?new=1)
  const { data, error, reload, setData } = useApi(() => endpointsApi.list(), [], { pollMs: 15000 });

  const openCreate = () => setSearchParams({ new: '1' });
  const closeCreate = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('new');
    setSearchParams(next, { replace: true });
  };

  const onCreated = ({ endpoint, signingSecret }) => {
    closeCreate();
    if (signingSecret) {
      // Show the secret first; open the endpoint once the user has saved it.
      setSecret(signingSecret);
      setPendingNav(`/endpoints/${endpoint.id}`);
    } else {
      navigate(`/endpoints/${endpoint.id}`);
    }
  };

  // Optimistic update: flip the switch immediately, roll back if the API call fails.
  const toggleActive = async (endpoint) => {
    const flip = (isActive) => setData((d) => ({ endpoints: d.endpoints.map((e) => (e.id === endpoint.id ? { ...e, isActive } : e)) }));
    flip(!endpoint.isActive);
    try {
      await endpointsApi.update(endpoint.id, { isActive: !endpoint.isActive });
      toast.success(endpoint.isActive ? 'Endpoint paused' : 'Endpoint active', endpoint.isActive ? 'Senders now receive 403' : 'Accepting events again');
    } catch (err) {
      flip(endpoint.isActive);
      toast.error('Could not update endpoint', err.message);
    }
  };

  const all = data?.endpoints ?? [];
  const endpoints = all.filter(
    (ep) =>
      (show === 'all' || (show === 'active' ? ep.isActive : !ep.isActive)) &&
      (!query || `${ep.name} ${ep.id} ${ep.description}`.toLowerCase().includes(query.toLowerCase())),
  );
  const activeCount = all.filter((e) => e.isActive).length;

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={`Ingestion · ${all.length} endpoint${all.length === 1 ? '' : 's'}`}
        title="Endpoints"
        description="Unique URLs that receive webhooks from external services. Each one is isolated, can be paused, and can require signatures."
        actions={<Button variant="primary" size="sm" onClick={openCreate}><Plus className="size-3.5" /> New endpoint</Button>}
      />

      {error && !data ? (
        <Panel><ErrorState error={error} onRetry={reload} /></Panel>
      ) : !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[260px]" />)}</div>
      ) : all.length === 0 ? (
        <Panel>
          <EmptyState
            illustration="hook"
            title="Create your first endpoint"
            description="Each endpoint gets a public URL. Point Razorpay, Stripe, GitHub, or a plain curl command at it."
            action={<Button variant="primary" onClick={openCreate}><Plus className="size-4" /> New endpoint</Button>}
          />
        </Panel>
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-faint" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter by name or id" className="pl-8" aria-label="Filter endpoints" />
            </div>
            <SegmentedControl
              ariaLabel="Show endpoints"
              value={show}
              onChange={setShow}
              options={[
                { value: 'all', label: 'All', count: all.length },
                { value: 'active', label: 'Active', count: activeCount },
                { value: 'paused', label: 'Paused', count: all.length - activeCount },
              ]}
            />
          </div>

          {endpoints.length === 0 ? (
            <Panel><EmptyState illustration="filter" title="No endpoints match" description="Try a different name or status." /></Panel>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {endpoints.map((ep) => <EndpointCard key={ep.id} endpoint={ep} onToggle={() => toggleActive(ep)} />)}
              <button
                onClick={openCreate}
                className="flex min-h-[220px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-line-strong text-[13px] text-muted transition-colors hover:border-faint hover:bg-panel hover:text-fg"
              >
                <Plus className="size-4" /> New endpoint
              </button>
            </div>
          )}
        </>
      )}

      <CreateEndpointModal open={createOpen} onClose={closeCreate} onCreated={onCreated} />
      <SecretRevealModal
        secret={secret}
        onClose={() => {
          setSecret(null);
          if (pendingNav) navigate(pendingNav);
        }}
      />
    </div>
  );
}

function EndpointCard({ endpoint: ep, onToggle }) {
  const activity = ep.activity ?? [];
  const last24 = activity.reduce((sum, b) => sum + b.total, 0);
  const failRate = ep.stats.total ? (ep.stats.failed / ep.stats.total) * 100 : 0;
  const mode = FAILURE_MODE_OPTIONS.find((o) => o.value === ep.simulation.failureMode);

  return (
    <Panel className={cx('group flex flex-col transition-colors hover:border-line-strong', !ep.isActive && 'bg-subtle/40')}>
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Dot tone={ep.isActive ? 'ok' : 'off'} live={ep.isActive} />
            <Link to={`/endpoints/${ep.id}`} className="truncate text-[14.5px] font-semibold tracking-[-0.01em] hover:underline">{ep.name}</Link>
          </div>
          <p className="mt-1 line-clamp-1 text-[12.5px] text-muted">{ep.description || <span className="text-faint">No description</span>}</p>
        </div>
        <Toggle size="sm" checked={ep.isActive} onChange={onToggle} label={ep.isActive ? `Pause ${ep.name}` : `Activate ${ep.name}`} />
      </div>

      <div className="mx-4 mt-3 flex h-8 items-center rounded-[7px] border border-line bg-sunken pr-0.5 pl-0.5">
        <span className="mr-2 rounded-[5px] bg-panel px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted shadow-[0_0_0_1px_var(--line)]">POST</span>
        <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-muted" title={ep.url}>…/webhooks/{ep.id}</code>
        <CopyButton value={ep.url} label="Copy URL" />
      </div>

      <div className="mt-4 px-4">
        <div className="mb-1.5 flex items-baseline justify-between">
          <span className="eyebrow">Last 24h</span>
          <span className="font-mono text-[11px] text-muted">{countOf(last24, 'event')}</span>
        </div>
        <MiniBars data={activity} height={30} label={`Hourly events for ${ep.name} over the last 24 hours`} />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5 px-4">
        {ep.hasSigningSecret && <Badge><KeyRound className="size-3" /> Signed</Badge>}
        {mode && mode.value !== 'none' && <Badge tone="wait" title={mode.hint}>Sim: {mode.short.toLowerCase()}</Badge>}
        {ep.isDemo && <DemoBadge />}
      </div>

      <dl className="mt-auto grid grid-cols-3 divide-x divide-line border-t border-line pt-0">
        <Stat label="Events" value={formatNumber(ep.stats.total)} />
        <Stat label="Fail rate" value={ep.stats.total ? `${failRate.toFixed(0)}%` : '—'} tone={failRate >= 20 ? 'text-fail' : failRate > 0 ? 'text-wait' : ''} />
        <Stat label="Last event" value={timeAgoShort(ep.stats.lastEventAt)} title={ep.stats.lastEventAt ? formatDateTime(ep.stats.lastEventAt) : undefined} />
      </dl>
      <Link to={`/endpoints/${ep.id}`} className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[12.5px] text-muted transition-colors hover:bg-subtle/70 hover:text-fg">
        Open endpoint <ArrowUpRight className="size-3.5" />
      </Link>
    </Panel>
  );
}

function Stat({ label, value, tone = '', title }) {
  return (
    <div className="flex flex-col-reverse px-3 py-3 text-center" title={title}>
      <dt className="eyebrow mt-0.5">{label}</dt>
      <dd className={cx('truncate font-mono text-[14px]', tone)}>{value}</dd>
    </div>
  );
}
