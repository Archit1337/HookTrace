import { Check, RotateCcw, X } from 'lucide-react';
import { cx } from './ui.jsx';

/*
 * A static, clearly labelled illustration of one event's life (fail → replay →
 * success), used on the landing and auth pages. It is sample content, not
 * live data, and says so.
 */
export function TraceSpecimen({ className }) {
  const rows = [
    { n: '00', label: 'Received', meta: 'POST · signature verified · stored', code: null, tone: 'neutral', t: 't₀' },
    { n: '01', label: 'Initial attempt', meta: 'Simulated transient failure (database timeout)', code: 503, tone: 'fail', t: '+0.21s', w: 62 },
    { n: '02', label: 'Replay attempt', meta: 'Payment recorded', code: 200, tone: 'ok', t: '+4m 12s', w: 38 },
  ];
  return (
    <div className={cx('overflow-hidden rounded-[12px] border border-line bg-panel shadow-pop', className)}>
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <div className="font-mono text-[13px] font-semibold">payment.success</div>
          <div className="mt-0.5 font-mono text-[10.5px] text-faint">evt_k2v8q1x7m3n0p4zr · Razorpay payments</div>
        </div>
        <span className="inline-flex h-[22px] items-center gap-1.5 rounded-[5px] border border-ok/25 bg-ok/8 px-2 text-[11.5px] font-medium text-ok">
          <span className="size-1.5 rounded-full bg-current" /> Success
        </span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] border-b border-line bg-sunken font-mono text-[11.5px]">
        <pre className="border-r border-line p-3 leading-[1.7] text-muted">
{`{
  `}<span className="text-fg">&quot;event&quot;</span>{`: `}<span className="text-ok">&quot;payment.success&quot;</span>{`,
  `}<span className="text-fg">&quot;amount&quot;</span>{`: `}<span className="text-accent">2000</span>{`,
  `}<span className="text-fg">&quot;currency&quot;</span>{`: `}<span className="text-ok">&quot;INR&quot;</span>{`,
  `}<span className="text-fg">&quot;paymentId&quot;</span>{`: `}<span className="text-ok">&quot;pay_123&quot;</span>{`
}`}
        </pre>
        <div className="space-y-1.5 p-3 leading-[1.5] text-muted">
          <div><span className="text-faint">content-type</span> application/json</div>
          <div><span className="text-faint">x-hooktrace-signature</span> sha256=9f2c…</div>
          <div><span className="text-faint">authorization</span> <span className="text-wait italic">[REDACTED]</span></div>
        </div>
      </div>
      <ol>
        {rows.map((r) => (
          <li key={r.n} className="grid grid-cols-[24px_minmax(0,1fr)_88px_36px_52px] items-center gap-3 border-b border-line/70 px-4 py-2.5 text-[12.5px] last:border-0">
            <span className="font-mono text-[10.5px] text-faint">{r.n}</span>
            <span className="flex min-w-0 items-center gap-2">
              <span
                className={cx(
                  'grid size-5 shrink-0 place-items-center rounded-[5px] border',
                  r.tone === 'ok' ? 'border-ok/40 bg-ok/8 text-ok' : r.tone === 'fail' ? 'border-fail/40 bg-fail/8 text-fail' : 'border-line-strong text-faint',
                )}
              >
                {r.tone === 'ok' ? <Check className="size-3" /> : r.tone === 'fail' ? <X className="size-3" /> : <RotateCcw className="size-2.5 rotate-180" />}
              </span>
              <span className="min-w-0">
                <span className="block font-medium">{r.label}</span>
                <span className="block truncate text-[11px] text-faint">{r.meta}</span>
              </span>
            </span>
            <span className="h-1.5 overflow-hidden rounded-[2px] bg-subtle">
              {r.w && <span className={cx('block h-full rounded-[2px]', r.tone === 'ok' ? 'bg-ok/80' : 'bg-fail/80')} style={{ width: `${r.w}%` }} />}
            </span>
            <span className={cx('font-mono text-[11.5px] font-semibold', r.code === 200 ? 'text-ok' : r.code ? 'text-fail' : 'text-faint')}>{r.code ?? '—'}</span>
            <span className="text-right font-mono text-[10.5px] text-faint">{r.t}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
