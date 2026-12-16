import { ArrowLeft, ArrowRight, KeyRound, RefreshCcw, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { CopyButton } from '../components/common/CopyButton.jsx';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { EmptyState, ErrorState } from '../components/common/States.jsx';
import { Badge, Button, cx, DemoBadge, Dot, Field, Input, MiniBars, Panel, PanelHeader, Section, Skeleton, Toggle } from '../components/common/ui.jsx';
import { KpiCell, KpiStrip } from '../components/dashboard/Kpi.jsx';
import { LiveTail } from '../components/dashboard/Widgets.jsx';
import { FailureModePicker, SecretRevealModal } from '../components/endpoints/EndpointModals.jsx';
import { SendTestEvent } from '../components/endpoints/SendTestEvent.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useCrumb } from '../layouts/AppLayout.jsx';
import { endpointsApi, eventsApi } from '../services/hooktrace.js';
import { countOf, formatDateTime, formatNumber, timeAgoShort } from '../utils/format.js';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'test', label: 'Test & integrate' },
  { id: 'settings', label: 'Settings' },
];

export default function EndpointDetailPage() {
  const { endpointId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === searchParams.get('tab')) ? searchParams.get('tab') : 'overview';
  const setTab = (id) => setSearchParams(id === 'overview' ? {} : { tab: id }, { replace: true });

  const { data, error, reload, setData } = useApi(() => endpointsApi.get(endpointId), [endpointId], { pollMs: 10000 });
  const recent = useApi(() => eventsApi.list({ endpoint: endpointId, limit: 10 }), [endpointId], { pollMs: 4000 });
  // The list endpoint carries the 24-hour activity series used for the sparkline.
  const list = useApi(() => endpointsApi.list(), [endpointId], { pollMs: 15000 });

  const [secret, setSecret] = useState(null);
  const [confirm, setConfirm] = useState(null); // 'delete' | 'remove-secret' | 'rotate' | null
  const [busy, setBusy] = useState(false);

  const endpoint = data?.endpoint;
  const activity = list.data?.endpoints.find((e) => e.id === endpointId)?.activity;
  useCrumb(endpoint?.name);

  const run = async (action, successMessage) => {
    setBusy(true);
    try {
      const result = await action();
      if (result?.endpoint) setData({ endpoint: { ...endpoint, ...result.endpoint, stats: endpoint.stats } });
      if (result?.signingSecret) setSecret(result.signingSecret);
      if (successMessage) toast.success(successMessage);
      return result;
    } catch (err) {
      toast.error('Action failed', err.message);
      return null;
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const deleteEndpoint = async () => {
    const result = await run(() => endpointsApi.remove(endpointId));
    if (result) {
      toast.success('Endpoint deleted', `${result.deletedEvents} event(s) removed`);
      navigate('/endpoints');
    }
  };

  if (error && !endpoint) {
    return (
      <div>
        <BackLink />
        <Panel><ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} /></Panel>
      </div>
    );
  }
  if (!endpoint) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  const failRate = endpoint.stats.total ? (endpoint.stats.failed / endpoint.stats.total) * 100 : null;
  const last24 = activity?.reduce((s, b) => s + b.total, 0);

  return (
    <div className="animate-fade-in">
      <BackLink />

      <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="eyebrow mb-2">Endpoint · created {formatDateTime(endpoint.createdAt)}</div>
          <h1 className="truncate text-[24px] font-semibold tracking-[-0.025em] sm:text-[26px]">{endpoint.name}</h1>
          <p className="mt-1 text-[13.5px] text-muted">{endpoint.description || 'No description'}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge tone={endpoint.isActive ? 'ok' : 'neutral'}><Dot tone={endpoint.isActive ? 'ok' : 'off'} className="size-1.5" /> {endpoint.isActive ? 'Accepting events' : 'Paused · returns 403'}</Badge>
            {endpoint.hasSigningSecret ? <Badge><KeyRound className="size-3" /> Signature required</Badge> : <Badge>Unsigned requests allowed</Badge>}
            {endpoint.isDemo && <DemoBadge />}
          </div>
        </div>
        <label className="flex h-9 items-center gap-2.5 rounded-[8px] border border-line bg-panel px-3 text-[13px]">
          Accepting events
          <Toggle
            checked={endpoint.isActive}
            disabled={busy}
            onChange={(v) => run(() => endpointsApi.update(endpointId, { isActive: v }), v ? 'Endpoint activated' : 'Endpoint paused')}
            label="Toggle endpoint active"
          />
        </label>
      </header>

      {/* URL "plate": the thing users come here to copy. */}
      <Panel className="mb-4 overflow-hidden">
        <div className="flex flex-col gap-4 p-4 xl:flex-row xl:items-center">
          <div className="min-w-0 flex-1">
            <div className="eyebrow mb-2">Webhook URL</div>
            <div className="flex items-center gap-2 rounded-[8px] border border-line-strong bg-sunken p-1 pl-1">
              <span className="rounded-[6px] bg-inverse px-2 py-1 font-mono text-[11px] font-semibold text-inverse-fg">POST</span>
              <code className="min-w-0 flex-1 truncate font-mono text-[13px]">{endpoint.url}</code>
              <CopyButton value={endpoint.url} label="Copy URL" showLabel className="h-7 px-2.5" />
            </div>
            <p className="mt-2 font-mono text-[11px] text-faint">Content-Type: application/json · max 256 KB · responds 202 after the event is stored</p>
          </div>
          {activity && (
            <div className="xl:w-[280px] xl:border-l xl:border-line xl:pl-4">
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="eyebrow">Last 24 hours</span>
                <span className="font-mono text-[11px] text-muted">{countOf(last24, 'event')}</span>
              </div>
              <MiniBars data={activity} height={40} label="Hourly events over the last 24 hours" />
            </div>
          )}
        </div>
      </Panel>

      <KpiStrip minCell="150px">
        <KpiCell label="Events stored" value={formatNumber(endpoint.stats.total)} footnote="all time" />
        <KpiCell label="Failed now" value={formatNumber(endpoint.stats.failed)} tone={endpoint.stats.failed ? 'text-fail' : undefined} footnote={endpoint.stats.failed ? 'replay from the event page' : 'nothing to fix'} />
        <KpiCell label="Failure rate" value={failRate === null ? '—' : `${failRate.toFixed(1)}%`} footnote="share currently failed" />
        <KpiCell label="Last event" value={timeAgoShort(endpoint.stats.lastEventAt)} footnote={endpoint.stats.lastEventAt ? formatDateTime(endpoint.stats.lastEventAt) : 'nothing received yet'} />
      </KpiStrip>

      <div role="tablist" aria-label="Endpoint sections" className="mt-6 mb-4 flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cx('relative h-10 cursor-pointer px-3 text-[13.5px] transition-colors', tab === t.id ? 'font-medium text-fg' : 'text-muted hover:text-fg')}
          >
            {t.label}
            {tab === t.id && <span className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-fg" />}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <Panel>
          <PanelHeader
            title="Recent events"
            description="Updates every few seconds"
            action={<Link to={`/events?endpoint=${endpoint.id}`} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg">Open in explorer <ArrowRight className="size-3" /></Link>}
          />
          {recent.data?.items?.length ? (
            <LiveTail events={recent.data.items} />
          ) : recent.data ? (
            <EmptyState
              illustration="hook"
              title="Nothing received yet"
              description="Send a test event, or point a service at the URL above."
              action={<Button size="sm" variant="primary" onClick={() => setTab('test')}>Send a test event</Button>}
            />
          ) : (
            <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-8" />)}</div>
          )}
        </Panel>
      )}

      {tab === 'test' && (
        <SendTestEvent
          endpoint={endpoint}
          onSent={() => {
            setTimeout(() => {
              recent.reload({ silent: true });
              reload({ silent: true });
              list.reload({ silent: true });
            }, 600);
          }}
        />
      )}

      {tab === 'settings' && (
        <div className="space-y-4">
          <SettingsForm endpoint={endpoint} onSave={(changes) => run(() => endpointsApi.update(endpointId, changes), 'Endpoint updated')} busy={busy} />

          <Section title="Signing secret" description="Prove that requests really come from your provider.">
            {endpoint.hasSigningSecret ? (
              <div className="space-y-3">
                <p className="text-[13px] text-muted">
                  Requests must include <code className="font-mono text-fg">X-HookTrace-Signature: sha256=&lt;hex&gt;</code>, the HMAC-SHA256 of the raw body.
                  Unsigned or mismatched requests get <span className="font-mono text-fail">401</span>. The secret is stored encrypted and is never shown again.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setConfirm('rotate')}><RefreshCcw className="size-3.5" /> Rotate secret</Button>
                  <Button size="sm" variant="danger" onClick={() => setConfirm('remove-secret')}>Remove secret</Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[13px] text-muted">This endpoint accepts unsigned requests. Generate a secret to require HMAC signatures.</p>
                <Button size="sm" onClick={() => run(() => endpointsApi.rotateSecret(endpointId), 'Signing secret generated')} loading={busy}>
                  <KeyRound className="size-3.5" /> Generate secret
                </Button>
              </div>
            )}
          </Section>

          <Section title="Danger zone" description="Irreversible actions." danger>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] text-muted">
                Delete <span className="text-fg">{endpoint.name}</span> and all {formatNumber(endpoint.stats.total)} of its events. Senders will receive 404.
              </p>
              <Button variant="danger" size="sm" onClick={() => setConfirm('delete')}><Trash2 className="size-3.5" /> Delete endpoint</Button>
            </div>
          </Section>
        </div>
      )}

      <ConfirmDialog open={confirm === 'delete'} onClose={() => setConfirm(null)} onConfirm={deleteEndpoint} loading={busy} title="Delete endpoint?" confirmLabel="Delete endpoint">
        <p>
          <span className="text-fg">{endpoint.name}</span> and all <span className="text-fg">{endpoint.stats.total}</span> of its captured events will be permanently
          deleted. Senders will receive 404 for this URL. This cannot be undone.
        </p>
      </ConfirmDialog>
      <ConfirmDialog open={confirm === 'rotate'} onClose={() => setConfirm(null)} onConfirm={() => run(() => endpointsApi.rotateSecret(endpointId), 'Secret rotated')} loading={busy} title="Rotate signing secret?" confirmLabel="Rotate">
        <p>The current secret stops working immediately. Requests signed with it will be rejected until senders use the new secret.</p>
      </ConfirmDialog>
      <ConfirmDialog open={confirm === 'remove-secret'} onClose={() => setConfirm(null)} onConfirm={() => run(() => endpointsApi.removeSecret(endpointId), 'Signing secret removed')} loading={busy} title="Remove signing secret?" confirmLabel="Remove">
        <p>The endpoint will accept unsigned requests from anyone who knows its URL.</p>
      </ConfirmDialog>
      <SecretRevealModal secret={secret} onClose={() => setSecret(null)} />
    </div>
  );
}

function BackLink() {
  return (
    <Link to="/endpoints" className="mb-5 inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-fg">
      <ArrowLeft className="size-3.5" /> All endpoints
    </Link>
  );
}

/** Edit name, description and the simulated-processing behaviour. */
function SettingsForm({ endpoint, onSave, busy }) {
  const initial = () => ({
    name: endpoint.name,
    description: endpoint.description,
    failureMode: endpoint.simulation.failureMode,
    failureRate: Math.round(endpoint.simulation.failureRate * 100),
  });
  const [form, setForm] = useState(initial);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setForm(initial()), [endpoint.updatedAt]);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial());
  const nameError = form.name.trim().length < 2 ? 'Name must be at least 2 characters' : null;

  const save = (e) => {
    e.preventDefault();
    if (nameError) return;
    onSave({
      name: form.name.trim(),
      description: form.description.trim(),
      simulation: { failureMode: form.failureMode, failureRate: form.failureRate / 100 },
    });
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <Section title="General" description="How this endpoint appears across HookTrace.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="set-name" error={nameError}>
            <Input id="set-name" value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} invalid={!!nameError} />
          </Field>
          <Field label="Description" htmlFor="set-desc">
            <Input id="set-desc" value={form.description} maxLength={280} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What sends events here?" />
          </Field>
        </div>
      </Section>

      <Section title="Simulated processing" description="HookTrace does not call real payment providers. This decides how its simulated processor treats events, so you can rehearse failure and replay.">
        <FailureModePicker value={form.failureMode} onChange={(failureMode) => setForm({ ...form, failureMode })} name="settings-mode" />
        {form.failureMode === 'random' && (
          <div className="mt-4">
            <Field label="Failure rate" htmlFor="set-rate" aside={<span className="font-mono text-[12px]">{form.failureRate}%</span>}>
              <input
                id="set-rate"
                type="range"
                min={0}
                max={100}
                step={5}
                value={form.failureRate}
                onChange={(e) => setForm({ ...form, failureRate: Number(e.target.value) })}
                className="w-full accent-[var(--fg)]"
              />
            </Field>
          </div>
        )}
      </Section>

      {dirty && (
        <div className="sticky bottom-4 z-10 flex animate-rise items-center justify-between gap-3 rounded-[10px] border border-line-strong bg-panel px-4 py-2.5 shadow-pop">
          <span className="text-[13px] text-muted">You have unsaved changes</span>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setForm(initial())}>Discard</Button>
            <Button type="submit" variant="primary" size="sm" disabled={!!nameError} loading={busy}>
              <Save className="size-3.5" /> Save changes
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
