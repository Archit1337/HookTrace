import { useState } from 'react';
import { cx } from '../common/ui.jsx';

/*
 * "Request anatomy": one sample webhook, line by line, with a leader line from
 * each part to what HookTrace does with it. Every annotation describes real
 * behaviour in server/src/services/ingestion.service.js and processing.service.js
 * (including the status code returned when that step rejects the request).
 *
 * Each step is one grid row holding [code | leader | note], so the leader lines
 * stay aligned with their code however much the note wraps.
 */
export const ANATOMY = [
  {
    code: [[['k', 'POST'], ['t', ' /api/webhooks/'], ['a', 'ep_qvdw29']]],
    title: 'Routed to its endpoint',
    body: 'The id in the URL picks the endpoint. Unknown ids get 404; a paused endpoint answers 403.',
    reject: '404 · 403',
  },
  {
    code: [[['f', 'x-hooktrace-signature: '], ['t', 'sha256=9f2c…e41a']]],
    title: 'Signature checked',
    body: 'If the endpoint has a secret, HMAC-SHA256 is recomputed over the raw bytes and compared in constant time.',
    reject: '401',
  },
  {
    code: [[['f', 'authorization: '], ['t', 'Bearer ••••••••']]],
    title: 'Credentials redacted',
    body: 'Sensitive headers are stored as [REDACTED]. The header name is kept, the value never is.',
  },
  {
    code: [
      [['t', '{ '], ['f', '"event"'], ['t', ': '], ['s', '"payment.success"'], ['t', ',']],
      [['f', '  "amount"'], ['t', ': '], ['a', '2000'], ['t', ', '], ['f', '"currency"'], ['t', ': '], ['s', '"INR"'], ['t', ' }']],
    ],
    title: 'Parsed and typed',
    body: 'The body must be a JSON object or array. The event type is read from event, type or X-GitHub-Event.',
    reject: '400',
  },
  {
    code: [[['c', '← 202 Accepted '], ['t', '{ "eventId": "evt_k2v8…" }']]],
    title: 'Stored, then acknowledged',
    body: 'The 202 goes out only after MongoDB confirms the write. If storage fails the sender gets a 5xx and can retry.',
    reject: '5xx',
  },
  {
    code: [
      [['m', '#1 '], ['x', '503'], ['m', ' initial · 212 ms']],
      [['m', '#2 '], ['o', '200'], ['m', ' replay  · 148 ms']],
    ],
    title: 'Processed, then replayable',
    body: 'Processing runs after the response. Each attempt is appended with status, response and duration; a failed event can be replayed as the next attempt.',
  },
];

// Rows from this index on are what HookTrace sends back / does afterwards, not the request itself.
const RESPONSE_FROM = 4;

// Editor-style line numbers, continuing across steps.
const LINE_START = ANATOMY.reduce((acc, step, i) => [...acc, i === 0 ? 1 : acc[i - 1] + ANATOMY[i - 1].code.length], []);

const TOKEN = {
  k: 'font-semibold text-fg',
  t: 'text-muted',
  a: 'text-accent',
  f: 'text-fg',
  s: 'text-ok',
  c: 'font-semibold text-ok',
  m: 'text-faint',
  x: 'font-semibold text-fail',
  o: 'font-semibold text-ok',
};

export function RequestAnatomy({ className }) {
  const [active, setActive] = useState(null);
  const last = ANATOMY.length - 1;

  return (
    <ol className={cx('grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_64px_minmax(0,1.25fr)]', className)} onMouseLeave={() => setActive(null)}>
      {ANATOMY.map((step, i) => {
        const on = active === i;
        const dim = active !== null && !on;
        return (
          <li
            key={step.title}
            data-active={on || undefined}
            tabIndex={0}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            className="group outline-none lg:col-span-3 lg:grid lg:grid-cols-subgrid"
          >
            {/* code cell: together the cells read as one continuous panel */}
            <div
              className={cx(
                'border-x border-line px-4 py-2.5 font-mono text-[12px] leading-[1.75] transition-colors max-lg:mt-4 max-lg:rounded-[8px] max-lg:border-y',
                on ? 'bg-subtle' : i >= RESPONSE_FROM ? 'bg-sunken' : 'bg-panel',
                i === 0 && 'lg:rounded-t-[10px] lg:border-t lg:pt-4',
                i >= RESPONSE_FROM && 'lg:border-t',
                i === last && 'lg:rounded-b-[10px] lg:border-b lg:pb-4',
                dim && 'lg:opacity-55',
                'group-focus-visible:ring-2 group-focus-visible:ring-accent',
              )}
            >
              {step.code.map((line, j) => (
                <div key={j} className="flex gap-4">
                  <span className="w-4 shrink-0 text-right text-faint/70 select-none" aria-hidden="true">{LINE_START[i] + j}</span>
                  <span className="min-w-0 truncate whitespace-pre">{line.map(([kind, text], k) => <span key={k} className={TOKEN[kind]}>{text}</span>)}</span>
                </div>
              ))}
            </div>

            {/* leader line */}
            <div className={cx('relative hidden lg:block', i === 0 && 'pt-1.5')} aria-hidden="true">
              <span className={cx('absolute top-[22px] left-0 right-2 border-t border-dashed transition-colors', on ? 'border-fg' : 'border-line-strong', i === 0 && 'top-[28px]')} />
              <span className={cx('absolute top-[19px] right-1 size-[7px] rounded-full border transition-colors', on ? 'border-fg bg-fg' : 'border-line-strong bg-canvas', i === 0 && 'top-[25px]')} />
            </div>

            {/* annotation */}
            <div className={cx('flex gap-3 pt-2 pb-3 transition-opacity lg:pt-[13px]', i === 0 && 'lg:pt-[19px]', dim && 'lg:opacity-55')}>
              <span className={cx('grid size-5 shrink-0 place-items-center rounded-full border font-mono text-[10.5px] transition-colors', on ? 'border-fg bg-fg text-canvas' : 'border-line-strong text-muted')}>
                {i + 1}
              </span>
              <div className="min-w-0">
                <h3 className="flex flex-wrap items-center gap-2 text-[14px] font-semibold leading-tight">
                  {step.title}
                  {step.reject && (
                    <span className="rounded-[4px] border border-fail/25 bg-fail/8 px-1.5 py-px font-mono text-[10.5px] font-medium text-fail" title="Returned when this step rejects the request">
                      else {step.reject}
                    </span>
                  )}
                </h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">{step.body}</p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
