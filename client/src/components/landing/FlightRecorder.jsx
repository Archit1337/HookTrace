import { useMemo, useState } from 'react';
import { cx } from '../common/ui.jsx';

/*
 * The landing-page "flight recorder": one hour of webhook traffic drawn as
 * ticks on a tape, with one failed delivery and the replay that fixed it
 * joined by an arc.
 *
 * Everything here is SAMPLE data, generated from a fixed seed so the picture
 * is identical on every load (and in tests). The figure is labelled as sample
 * data; it never pretends to be live traffic.
 */

const TYPES = ['payment.success', 'order.created', 'invoice.paid', 'refund.processed', 'github.push', 'subscription.renewed'];

// The two ticks the story is about. Positions are % of the tape width.
export const FEATURED = {
  failure: { id: 'evt_k2v8q1x7m3n0', x: 34, type: 'payment.success', status: 'failed', code: 503, ms: 212, attempt: 1, minutesAgo: 40 },
  replay: { id: 'evt_k2v8q1x7m3n0', x: 71, type: 'payment.success', status: 'success', code: 200, ms: 148, attempt: 2, minutesAgo: 17 },
};

/** Small deterministic PRNG (mulberry32), so the sample tape never changes. */
function seeded(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Builds the background ticks: mostly successes, a few failures, the newest still in flight. */
export function buildTape(count = 54, seed = 7) {
  const rand = seeded(seed);
  const ticks = [];
  for (let i = 0; i < count; i += 1) {
    const x = 1.5 + (i / (count - 1)) * 97 + (rand() - 0.5) * 0.8;
    // Leave clear space around the two featured ticks so they read on their own.
    if (Math.abs(x - FEATURED.failure.x) < 2.2 || Math.abs(x - FEATURED.replay.x) < 2.2) continue;
    const r = rand();
    const status = x > 96 ? 'processing' : r < 0.07 ? 'failed' : 'success';
    ticks.push({
      id: `evt_${Math.floor(rand() * 36 ** 6).toString(36).padStart(6, '0')}`,
      x,
      h: 12 + Math.round(rand() * 22),
      type: TYPES[Math.floor(rand() * TYPES.length)],
      status,
      code: status === 'success' ? 200 : status === 'failed' ? [500, 503, 422][Math.floor(rand() * 3)] : null,
      ms: status === 'processing' ? null : 60 + Math.round(rand() * 320),
      minutesAgo: Math.max(0, Math.round(60 - (x / 100) * 60)),
    });
  }
  return ticks;
}

const TONE = {
  success: { bar: 'bg-ok', text: 'text-ok', label: 'processed' },
  failed: { bar: 'bg-fail', text: 'text-fail', label: 'failed' },
  processing: { bar: 'bg-wait', text: 'text-wait', label: 'processing' },
};

function ago(minutes) {
  return minutes === 0 ? 'now' : `${minutes}m ago`;
}

/** One line describing the hovered tick, or the failure → replay story by default. */
function Readout({ tick }) {
  if (!tick) {
    const { failure, replay } = FEATURED;
    return (
      <p className="min-w-0 sm:truncate">
        <span className="text-faint">{failure.id}</span> <span className="text-fg">{failure.type}</span>
        <span className="text-fail"> · #1 failed {failure.code}</span>
        <span className="text-faint"> → </span>
        <span className="text-ok">#2 replayed {replay.code}</span>
        <span className="text-faint"> · history kept</span>
      </p>
    );
  }
  const tone = TONE[tick.status];
  return (
    <p className="min-w-0 sm:truncate">
      <span className="text-faint">{ago(tick.minutesAgo)} · {tick.id}</span> <span className="text-fg">{tick.type}</span>
      <span className={tone.text}> · {tick.attempt ? `#${tick.attempt} ` : ''}{tone.label}{tick.code ? ` ${tick.code}` : ''}</span>
      {tick.ms != null && <span className="text-faint"> · {tick.ms} ms</span>}
    </p>
  );
}

export function FlightRecorder({ className }) {
  const ticks = useMemo(() => buildTape(), []);
  const [hovered, setHovered] = useState(null);
  const { failure, replay } = FEATURED;

  return (
    <figure className={cx('panel overflow-hidden shadow-pop', className)} aria-labelledby="recorder-caption">
      {/* header: channel + legend */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line px-4 py-2.5 font-mono text-[11px] text-muted">
        <span className="flex items-center gap-2">
          <span className="size-1.5 animate-beacon rounded-full bg-fail text-fail" aria-hidden="true" />
          <span className="text-fg">REC</span>
          <span className="text-faint">ep_qvdw29 · razorpay-payments · last 60 min</span>
        </span>
        <span className="flex items-center gap-4">
          {[['bg-ok', 'processed'], ['bg-fail', 'failed'], ['bg-wait', 'in flight']].map(([c, l]) => (
            <span key={l} className="flex items-center gap-1.5">
              <span className={cx('h-2.5 w-[2px] rounded-full', c)} aria-hidden="true" />
              {l}
            </span>
          ))}
        </span>
      </div>

      {/* tape */}
      <div className="relative h-[190px] bg-sunken px-4 sm:px-6" onMouseLeave={() => setHovered(null)}>
        <div className="absolute inset-x-4 top-0 bottom-[34px] sm:inset-x-6">
          {/* replay arc: from the failed tick to its successful replay */}
          <svg className="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path
              d={`M ${failure.x} 42 C ${failure.x + 9} 4, ${replay.x - 9} 4, ${replay.x} 42`}
              fill="none"
              stroke="var(--muted)"
              strokeWidth="1.25"
              strokeDasharray="4 4"
              vectorEffect="non-scaling-stroke"
              className="animate-march"
            />
          </svg>

          {/* background traffic */}
          {ticks.map((t) => (
            <span
              key={t.id}
              data-testid="tick"
              className="group absolute bottom-0 flex w-3 -translate-x-1/2 justify-center"
              style={{ left: `${t.x}%`, height: `${t.h + 6}px` }}
              onMouseEnter={() => setHovered(t)}
              aria-hidden="true"
            >
              <span
                className={cx(
                  'mt-auto w-[2px] rounded-t-[1px] opacity-70 transition-[opacity,transform] group-hover:scale-y-110 group-hover:opacity-100',
                  TONE[t.status].bar,
                  hovered?.id === t.id && 'opacity-100',
                )}
                style={{ height: `${t.h}px` }}
              />
            </span>
          ))}

          {/* playhead sweeping the tape */}
          <span className="pointer-events-none absolute top-[8%] bottom-0 w-px animate-playhead bg-accent/50 motion-reduce:hidden" aria-hidden="true">
            <span className="absolute -top-1 -left-[3px] size-[7px] rounded-full border border-accent bg-sunken" />
          </span>

          {/* the two featured ticks, focusable so keyboard users get the readout too */}
          {[
            { tick: failure, tone: 'fail', side: 'left', title: `${failure.code} · attempt #1`, sub: `${failure.type} · ${failure.ms} ms` },
            { tick: replay, tone: 'ok', side: 'right', title: `replay #2 · ${replay.code}`, sub: `same payload · ${replay.ms} ms` },
          ].map(({ tick, tone, side, title, sub }) => (
            <button
              key={tick.attempt}
              type="button"
              className="group absolute bottom-0 top-[42%] flex w-4 -translate-x-1/2 cursor-default justify-center rounded-[2px] focus-visible:outline-offset-4"
              style={{ left: `${tick.x}%` }}
              onMouseEnter={() => setHovered(tick)}
              onFocus={() => setHovered(tick)}
              onBlur={() => setHovered(null)}
              aria-label={`Sample event ${tick.type}, attempt ${tick.attempt}, HTTP ${tick.code}`}
            >
              <span className={cx('w-[3px] rounded-t-[1px]', tone === 'fail' ? 'bg-fail' : 'bg-ok')} />
              <span className={cx('absolute -top-1 size-2 rounded-full ring-4 ring-sunken', tone === 'fail' ? 'bg-fail' : 'bg-ok')} />
              <span
                className={cx(
                  'pointer-events-none absolute -top-[18px] rounded-[3px] sm:-top-[32px] bg-sunken/90 px-1 py-px font-mono text-[11px] leading-tight whitespace-nowrap',
                  side === 'left' ? 'right-[calc(50%+10px)] text-right' : 'left-[calc(50%+10px)] text-left',
                )}
              >
                {/* phones only have room for the status code; the readout below carries the rest */}
                <span className={cx('block font-medium', tone === 'fail' ? 'text-fail' : 'text-ok')}>
                  <span className="sm:hidden">{tick.code}</span>
                  <span className="max-sm:hidden">{title}</span>
                </span>
                <span className="block text-faint max-sm:hidden">{sub}</span>
              </span>
            </button>
          ))}

        </div>

        {/* time axis */}
        <div className="absolute inset-x-4 bottom-0 h-[34px] border-t border-line-strong sm:inset-x-6" aria-hidden="true">
          <div className="ticks absolute inset-x-0 top-0 h-[5px] rotate-180" />
          <div className="mt-[11px] flex justify-between font-mono text-[10.5px] text-faint">
            {['−60m', '−45m', '−30m', '−15m', 'now'].map((l) => <span key={l}>{l}</span>)}
          </div>
        </div>
      </div>

      {/* readout */}
      <figcaption id="recorder-caption" className="flex flex-col gap-1 border-t border-line px-4 py-2.5 font-mono text-[11.5px] sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <Readout tick={hovered} />
        <span className="shrink-0 text-[10.5px] text-faint">Fig. 1 · sample data, not live</span>
      </figcaption>
    </figure>
  );
}
