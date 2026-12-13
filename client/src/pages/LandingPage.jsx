import { ArrowRight, Fingerprint, History, Keyboard, LineChart, Radio, RotateCcw } from 'lucide-react';
import { Link } from 'react-router';
import { Logo } from '../components/common/Brand.jsx';
import { Button } from '../components/common/ui.jsx';
import { FlightRecorder } from '../components/landing/FlightRecorder.jsx';
import { HeroFacts } from '../components/landing/HeroFacts.jsx';
import { RequestAnatomy } from '../components/landing/RequestAnatomy.jsx';
import { RecTimecode, SignalTrace } from '../components/landing/SignalHeadline.jsx';
import { SiteHeader } from '../components/landing/SiteHeader.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';

const QUESTIONS = [
  ['Did it arrive?', 'Every request to an endpoint is stored before HookTrace answers 202, so “we never got it” becomes a lookup.'],
  ['What was in it?', 'Payload, headers (credentials redacted), size, source IP and signature result, exactly as received.'],
  ['Why did it fail?', 'Each processing attempt records its HTTP status, response body, error and duration.'],
  ['What happened on retry?', 'Replays append new attempts. Nothing is overwritten, so the history reads like a flight recorder.'],
];

const STEPS = [
  {
    n: '01',
    title: 'Capture',
    body: 'Create an endpoint and point a provider (or curl) at its URL. Optional HMAC signing rejects forged requests.',
    code: [['$ ', 'curl -X POST …/webhooks/ep_qvdw29 \\'], ['  ', "-d '{\"event\":\"payment.success\"}'"], ['← ', '202 { "eventId": "evt_k2v8…" }']],
  },
  {
    n: '02',
    title: 'Inspect',
    body: 'Find it in the explorer by status, endpoint, type or time. Open the trace to see payload, headers and every attempt.',
    code: [['status ', 'failed'], ['http   ', '503'], ['error  ', 'Simulated transient failure']],
  },
  {
    n: '03',
    title: 'Replay',
    body: 'Fix the cause, then replay with the original payload. A concurrency guard makes sure two clicks never process twice.',
    code: [['#1 ', 'initial   503  212 ms'], ['#2 ', 'replay    200  148 ms'], ['→  ', 'success, history kept']],
  },
];

const FEATURES = [
  { icon: Fingerprint, title: 'Signed endpoints', body: 'HMAC-SHA256 over the raw bytes, timing-safe comparison, secrets encrypted with AES-256-GCM and shown once.' },
  { icon: History, title: 'Append-only history', body: 'Attempts are embedded in the event and only ever appended, in one atomic MongoDB update.' },
  { icon: RotateCcw, title: 'Safe replay', body: 'An atomic status claim returns 409 to a second concurrent replay. Attempts are capped per event.' },
  { icon: Radio, title: 'Live explorer', body: 'Server-side filters, search and pagination with a preview drawer and URL-shareable views.' },
  { icon: LineChart, title: 'Real analytics', body: 'Traffic, success rate, p50/p95 processing time and period comparisons from aggregation pipelines.' },
  { icon: Keyboard, title: 'Keyboard-first', body: 'Command palette, G-then-key navigation, J/K through events, R to replay. Light and dark themes.' },
];

export default function LandingPage() {
  const { status } = useAuth();
  const { resolvedTheme, toggleTheme } = usePreferences();
  const authed = status === 'authenticated';

  return (
    <div className="min-h-screen">
      <SiteHeader authed={authed} resolvedTheme={resolvedTheme} onToggleTheme={toggleTheme} />

      {/* ---------- hero: the flight recorder ---------- */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="graph-paper absolute inset-0 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_0%,black,transparent)] opacity-70" />
        <div className="relative mx-auto max-w-[1160px] px-5 pt-14 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-end">
            <div className="animate-rise">
              <RecTimecode />
              <h1 className="mt-6 font-display text-[31px] leading-[1.08] sm:text-[48px] lg:text-[60px]">
                Every delivery,
                <br />
                <em className="text-muted">on the record.</em>
              </h1>
              <SignalTrace className="mt-7 max-w-[600px]" />
              <p className="mt-7 max-w-[520px] text-[16px] leading-relaxed text-muted">
                HookTrace gives each integration a URL, stores every webhook before acknowledging it, shows exactly why processing failed, and replays it
                with the original payload as a new, numbered attempt.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to={authed ? '/dashboard' : '/register'}>
                  <Button size="lg" variant="primary">{authed ? 'Open dashboard' : 'Start recording'} <ArrowRight className="size-4" /></Button>
                </Link>
                <a href="#anatomy"><Button size="lg" variant="secondary">Take a request apart</Button></a>
              </div>
            </div>

            <HeroFacts className="animate-rise border-t border-line [animation-delay:80ms] lg:border-t-0 lg:border-l lg:pl-6" />
          </div>

          <FlightRecorder className="mt-12 animate-rise [animation-delay:160ms] lg:mt-16" />
        </div>
      </section>

      {/* ---------- anatomy of one request ---------- */}
      <section id="anatomy" className="scroll-mt-14 border-b border-line">
        <div className="mx-auto max-w-[1160px] px-5 py-20">
          <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="eyebrow mb-3">Anatomy of a webhook</div>
              <h2 className="max-w-xl font-display text-[28px] leading-[1.12] sm:text-[34px]">Take any webhook apart.</h2>
            </div>
            <p className="max-w-sm text-[13.5px] text-muted">
              What happens to each part of one request, in order. Red tags show the status code returned when that step rejects it. Hover a line to trace it.
            </p>
          </div>
          <RequestAnatomy />
        </div>
      </section>

      {/* ---------- problem ---------- */}
      <section id="problem" className="scroll-mt-14 border-b border-line">
        <div className="mx-auto max-w-[1160px] px-5 py-20">
          <div className="grid gap-10 lg:grid-cols-[320px_minmax(0,1fr)]">
            <div>
              <div className="eyebrow mb-3">The problem</div>
              <h2 className="font-display text-[28px] leading-[1.12] sm:text-[30px]">The customer paid. Your system says <em>pending.</em></h2>
              <p className="mt-4 text-[14px] leading-relaxed text-muted">
                Razorpay sent <code className="font-mono text-[13px] text-fg">payment.success</code>, but the handler hit a database timeout. Without a record, four
                questions have no answer.
              </p>
            </div>
            <ol className="grid border-t border-l border-line sm:grid-cols-2">
              {QUESTIONS.map(([q, a], i) => (
                <li key={q} className="border-r border-b border-line p-6">
                  <span className="font-mono text-[11px] text-faint">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="mt-3 text-[17px] font-semibold tracking-[-0.01em]">{q}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{a}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ---------- how it works ---------- */}
      <section id="how" className="scroll-mt-14 border-b border-line bg-subtle/50">
        <div className="mx-auto max-w-[1160px] px-5 py-20">
          <div className="eyebrow mb-3">How it works</div>
          <h2 className="max-w-xl font-display text-[28px] leading-[1.12] sm:text-[30px]">Capture, inspect, replay.</h2>
          <div className="mt-10 grid gap-4 lg:grid-cols-3">
            {STEPS.map((step) => (
              <article key={step.n} className="panel flex flex-col overflow-hidden">
                <div className="p-6">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-[11px] text-faint">{step.n}</span>
                    <h3 className="text-[18px] font-semibold tracking-[-0.01em]">{step.title}</h3>
                  </div>
                  <p className="mt-3 text-[13.5px] leading-relaxed text-muted">{step.body}</p>
                </div>
                <pre className="mt-auto border-t border-line bg-sunken px-5 py-4 font-mono text-[11.5px] leading-[1.8] whitespace-pre-wrap">
                  {step.code.map(([prefix, text], i) => (
                    <div key={i}><span className="text-faint">{prefix}</span>{text}</div>
                  ))}
                </pre>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- features ---------- */}
      <section id="features" className="scroll-mt-14 border-b border-line">
        <div className="mx-auto max-w-[1160px] px-5 py-20">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="eyebrow mb-3">Built in</div>
              <h2 className="max-w-xl font-display text-[28px] leading-[1.12] sm:text-[30px]">Engineered for the failure case.</h2>
            </div>
            <p className="max-w-sm text-[13.5px] text-muted">
              Processing is honestly <span className="text-fg">simulated</span>: it validates payloads and can fail on purpose, so you can rehearse incidents. It
              doesn&apos;t call real payment providers.
            </p>
          </div>
          <div className="mt-10 grid border-t border-l border-line sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="group border-r border-b border-line p-6 transition-colors hover:bg-panel">
                <Icon className="size-5 text-muted transition-colors group-hover:text-fg" strokeWidth={1.6} />
                <h3 className="mt-4 text-[15px] font-semibold">{title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- CTA ---------- */}
      <section className="bg-inverse text-inverse-fg">
        <div className="mx-auto flex max-w-[1160px] flex-col items-start justify-between gap-8 px-5 py-16 md:flex-row md:items-center">
          <div>
            <h2 className="font-display text-[28px] leading-[1.12] sm:text-[32px]">Stop guessing what your webhooks did.</h2>
            <p className="mt-2 text-[14px] opacity-70">Create an endpoint, send a request, watch it land.</p>
          </div>
          <div className="flex gap-3">
            <Link to={authed ? '/dashboard' : '/register'}>
              <Button size="lg" className="bg-inverse-fg text-inverse hover:bg-inverse-fg/90">{authed ? 'Open dashboard' : 'Get started'} <ArrowRight className="size-4" /></Button>
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto grid max-w-[1160px] gap-8 px-5 py-10 text-[13px] sm:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))]">
          <div>
            <Logo />
            <p className="mt-3 max-w-xs text-[12.5px] leading-relaxed text-muted">
              Capture, inspect and replay webhooks. Every request is stored before it is acknowledged, and every attempt is kept.
            </p>
          </div>
          <nav aria-label="Product">
            <div className="eyebrow mb-3">Product</div>
            <ul className="space-y-2 text-muted">
              <li><a href="#anatomy" className="hover:text-fg">Anatomy of a webhook</a></li>
              <li><a href="#how" className="hover:text-fg">How it works</a></li>
              <li><a href="#features" className="hover:text-fg">Features</a></li>
            </ul>
          </nav>
          <nav aria-label="Account">
            <div className="eyebrow mb-3">Get started</div>
            <ul className="space-y-2 text-muted">
              {authed ? (
                <li><Link to="/dashboard" className="hover:text-fg">Open dashboard</Link></li>
              ) : (
                <>
                  <li><Link to="/register" className="hover:text-fg">Create an account</Link></li>
                  <li><Link to="/login" className="hover:text-fg">Log in</Link></li>
                </>
              )}
            </ul>
          </nav>
        </div>
        <div className="border-t border-line">
          <div className="mx-auto flex max-w-[1160px] flex-col gap-2 px-5 py-4 font-mono text-[11px] text-faint sm:flex-row sm:items-center sm:justify-between">
            <span>Webhook URL: POST /api/webhooks/&lt;endpoint-id&gt; · signature header: x-hooktrace-signature</span>
            <span>Processing is simulated · figures on this page use sample data</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
