import { ArrowUpRight, Send } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useToast } from '../../context/ToastContext.jsx';
import { sendTestWebhook } from '../../services/hooktrace.js';
import { curlCommand, hmacSignature, nodeSnippet, powershellCommand, SAMPLE_PAYLOADS } from '../../utils/samples.js';
import { CopyButton } from '../common/CopyButton.jsx';
import { HttpCode } from '../common/StatusBadge.jsx';
import { Button, cx, Field, Input, Panel, PanelHeader, SegmentedControl, Select, Textarea } from '../common/ui.jsx';

/**
 * Sends a REAL HTTP POST to this endpoint's public ingestion URL from the
 * browser, exactly as an external service would. The same request is also
 * shown as curl, PowerShell and Node.js code to copy.
 */
export function SendTestEvent({ endpoint, onSent }) {
  const toast = useToast();
  const [sampleId, setSampleId] = useState(SAMPLE_PAYLOADS[0].id);
  const [body, setBody] = useState(JSON.stringify(SAMPLE_PAYLOADS[0].payload, null, 2));
  const [simulate, setSimulate] = useState('');
  const [secret, setSecret] = useState('');
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]);
  const [view, setView] = useState('send');

  const pickSample = (id) => {
    setSampleId(id);
    const sample = SAMPLE_PAYLOADS.find((s) => s.id === id);
    if (sample) setBody(JSON.stringify(sample.payload, null, 2));
  };

  let parsed = null;
  let jsonError = null;
  try {
    parsed = JSON.parse(body);
  } catch (err) {
    jsonError = err.message;
  }

  const send = async () => {
    setSending(true);
    const started = performance.now();
    try {
      // Send compact JSON; if signing, sign exactly these bytes.
      const raw = jsonError ? body : JSON.stringify(parsed);
      const headers = {};
      if (simulate) headers['X-HookTrace-Simulate'] = simulate;
      if (endpoint.hasSigningSecret && secret) headers['X-HookTrace-Signature'] = await hmacSignature(secret.trim(), raw);
      const response = await sendTestWebhook(endpoint.id, raw, headers);
      const entry = { ...response, at: new Date(), ms: Math.round(performance.now() - started), type: parsed?.event ?? parsed?.type ?? 'custom' };
      setHistory((h) => [entry, ...h].slice(0, 5));
      if (response.ok) {
        toast.success('Webhook accepted', `202 · ${response.body?.data?.eventId}`);
        onSent?.();
      } else {
        toast.error(`Rejected with ${response.status}`, response.body?.error?.message);
      }
    } catch (err) {
      toast.error('Request failed', err.message);
    } finally {
      setSending(false);
    }
  };

  const sample = SAMPLE_PAYLOADS.find((s) => s.id === sampleId);
  const opts = { simulate, signed: endpoint.hasSigningSecret };
  const snippets = {
    curl: { label: 'bash · Git Bash · WSL', code: curlCommand(endpoint.url, parsed ?? {}, opts), note: endpoint.hasSigningSecret && 'Run export SECRET=whsec_… first.' },
    powershell: { label: 'Windows PowerShell', code: powershellCommand(endpoint.url, parsed ?? {}, opts), note: endpoint.hasSigningSecret && 'Set $env:HOOKTRACE_SECRET = "whsec_…" first.' },
    node: { label: 'Node.js 18+ (ES module)', code: nodeSnippet(endpoint.url, parsed ?? {}, opts), note: endpoint.hasSigningSecret && 'Set HOOKTRACE_SECRET in the environment first.' },
  };

  return (
    <Panel>
      <PanelHeader
        title="Send a test event"
        description="A real POST to this endpoint's public URL, exactly like an external service."
        action={
          <SegmentedControl
            size="sm"
            ariaLabel="Request view"
            value={view}
            onChange={setView}
            options={[
              { value: 'send', label: 'Send' },
              { value: 'curl', label: 'curl' },
              { value: 'powershell', label: 'PowerShell' },
              { value: 'node', label: 'Node.js' },
            ]}
          />
        }
      />
      <div className="space-y-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Sample payload" htmlFor="sample" hint={sample?.hint ?? 'Your own JSON'}>
            <Select id="sample" value={sampleId} onChange={(e) => pickSample(e.target.value)} className="font-mono text-[12.5px]">
              {SAMPLE_PAYLOADS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              <option value="custom">custom JSON…</option>
            </Select>
          </Field>
          <Field label="Force a simulated failure" htmlFor="simulate" hint="Adds the X-HookTrace-Simulate header">
            <Select id="simulate" value={simulate} onChange={(e) => setSimulate(e.target.value)}>
              <option value="">No, use the endpoint setting</option>
              <option value="fail-once">fail-once · fail, then replay succeeds</option>
              <option value="fail">fail · every attempt fails</option>
            </Select>
          </Field>
        </div>

        {view === 'send' ? (
          <>
            <Field
              label="JSON body"
              htmlFor="body"
              error={jsonError && `Invalid JSON: ${jsonError}. HookTrace will reject it with 400.`}
              aside={<span className={cx('font-mono text-[11px]', jsonError ? 'text-fail' : 'text-ok')}>{jsonError ? 'invalid' : 'valid JSON'}</span>}
            >
              <Textarea
                id="body"
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  setSampleId('custom');
                }}
                rows={8}
                spellCheck={false}
                className="resize-y bg-sunken font-mono text-[12.5px]"
              />
            </Field>
            {endpoint.hasSigningSecret && (
              <Field
                label="Signing secret"
                htmlFor="secret"
                hint={
                  secret.trim()
                    ? 'Used only in your browser to compute the HMAC signature. Never sent or stored.'
                    : 'Empty: the request goes out unsigned and this endpoint will reject it with 401. The secret stays in your browser.'
                }
              >
                <Input id="secret" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="whsec_…" autoComplete="off" className="font-mono" />
              </Field>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="accent" onClick={send} loading={sending}>
                {!sending && <Send className="size-3.5" />} Send webhook
              </Button>
              {!endpoint.isActive && <span className="text-[12px] text-wait">Endpoint is paused: expect 403.</span>}
              {endpoint.hasSigningSecret && !secret && <span className="text-[12px] text-wait">No secret entered: expect 401.</span>}
            </div>

            {history.length > 0 && (
              <div className="overflow-hidden rounded-[8px] border border-line">
                <div className="eyebrow border-b border-line bg-subtle/60 px-3 py-1.5">Responses this session</div>
                <ul className="divide-y divide-line/70 bg-sunken font-mono text-[12px]">
                  {history.map((r, i) => (
                    <li key={i} className="flex items-center gap-3 px-3 py-2">
                      <HttpCode code={r.status} />
                      <span className="truncate text-muted">{r.type}</span>
                      {r.ok ? (
                        <Link to={`/events/${r.body.data.eventId}`} className="ml-auto inline-flex min-w-0 items-center gap-1 text-fg hover:underline">
                          <span className="truncate">{r.body.data.eventId}</span> <ArrowUpRight className="size-3 shrink-0" />
                        </Link>
                      ) : (
                        <span className="ml-auto truncate text-fail">{r.body?.error?.code}</span>
                      )}
                      <span className="w-14 shrink-0 text-right text-faint">{r.ms} ms</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <div className="overflow-hidden rounded-[8px] border border-line">
            <div className="flex items-center justify-between border-b border-line bg-subtle/60 px-3 py-1">
              <span className="eyebrow">{snippets[view].label}</span>
              <CopyButton value={snippets[view].code} label="Copy" showLabel />
            </div>
            <pre className="max-h-80 overflow-auto bg-sunken p-3 font-mono text-[12px] leading-relaxed">{snippets[view].code}</pre>
            {snippets[view].note && <p className="border-t border-line px-3 py-2 text-[12px] text-muted">{snippets[view].note}</p>}
          </div>
        )}
      </div>
    </Panel>
  );
}
