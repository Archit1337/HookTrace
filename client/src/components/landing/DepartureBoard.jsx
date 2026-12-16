import { useEffect, useState } from 'react';
import { cx } from '../common/ui.jsx';
import { STAGES } from './heroJourney.js';

/*
 * The hero as an airport-style split-flap departures board. Each row is one
 * step in the life of a sample webhook (see heroJourney.js). A row shows
 * SCHEDULED until the journey reaches it, then its status flips into place
 * (DELAYED for the 503, DELIVERED for the replay that worked). The headline
 * flips in the same way when the page loads.
 *
 * The board is always dark (it sets data-theme="dark" on itself, so the theme
 * variables inside it switch), like a real board in a bright hall.
 * Screen readers get the real text; the flapping letters are aria-hidden.
 * With reduced motion everything is shown straight away.
 */

const FLAP_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#.:-';
const FLAP_MS = 55; // one flip
const SETTLE_BASE = 6; // flips before the first character settles
const SETTLE_STEP = 2; // extra flips for each next character

/** Flip step at which character `i` stops on its real value. */
export function settleStep(i) {
  return SETTLE_BASE + i * SETTLE_STEP;
}

/**
 * Text shown after `step` flips. step < 0: not started (blank flaps).
 * Spaces never flip. `random` is injectable for tests.
 */
export function flapFrame(target, step, random = Math.random) {
  return [...target]
    .map((ch, i) => {
      if (ch === ' ' || step >= settleStep(i)) return ch;
      if (step < 0) return ' ';
      return FLAP_CHARS[Math.floor(random() * FLAP_CHARS.length)];
    })
    .join('');
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Current flip step for `target`, starting after `delay` ms; Infinity once settled. */
function useFlapStep(target, delay) {
  const [step, setStep] = useState(() => (prefersReducedMotion() ? Infinity : -1));

  useEffect(() => {
    if (step === Infinity) return undefined;
    const last = settleStep(target.length - 1);
    let n = 0;
    let interval;
    const timeout = setTimeout(() => {
      interval = setInterval(() => {
        n += 1;
        setStep(n >= last ? Infinity : n);
        if (n >= last) clearInterval(interval);
      }, FLAP_MS);
    }, delay);
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
    // Runs once on mount; target and delay are constants for a given cell.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return step;
}

/** Text drawn as split-flap cells. Each word stays on one line. */
export function FlapText({ text, delay = 0, className }) {
  const shown = flapFrame(text, useFlapStep(text, delay));
  let offset = 0;
  const words = text.split(' ').map((word) => {
    const start = offset;
    offset += word.length + 1;
    return { word, start };
  });

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex flex-wrap gap-x-[0.35em] gap-y-[0.14em]">
        {words.map(({ word, start }) => (
          <span key={start} className="inline-flex whitespace-nowrap">
            {[...word].map((_, j) => (
              <span
                key={j}
                className="relative mr-[0.06em] inline-grid h-[1.18em] w-[0.72em] place-items-center rounded-[0.1em] bg-[#1b1d22] leading-none"
              >
                {shown[start + j]}
                {/* the hinge line across the middle of each flap */}
                <span className="absolute inset-x-0 top-1/2 h-px bg-black/60" />
              </span>
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * `stage`: index of the last journey stage reached (-1 = none yet).
 * `onSelect(i)`, when given, makes every row clickable (jump to that step).
 * `children` go in a strip under the rows (the signal line).
 */
export function DepartureBoard({ stage = STAGES.length - 1, onSelect, className, children }) {
  return (
    <div data-theme="dark" className={cx('overflow-hidden rounded-[14px] border border-line bg-[#0b0c0f] text-fg', className)}>
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5 font-mono text-[11px] tracking-[0.14em] text-muted uppercase sm:px-6">
        <span>
          Departures<span className="max-sm:hidden"> · inbound webhooks</span>
        </span>
        <span className="text-faint">sample board</span>
      </div>

      <h1 className="px-4 pt-5 pb-4 font-mono text-[19px] font-medium sm:px-6 sm:text-[32px] xl:text-[42px] short:pt-4 short:pb-3 short:xl:text-[34px]">
        <FlapText text="EVERY DELIVERY," className="block" />
        <FlapText text="ON THE RECORD." delay={300} className="mt-[0.18em] block text-muted" />
      </h1>

      <table className="w-full table-fixed border-t border-line font-mono text-[12px] sm:text-[12.5px]">
        <thead>
          <tr className="text-left text-[10.5px] tracking-[0.14em] text-faint uppercase">
            <th className="w-[84px] py-2 pl-4 font-normal sm:w-[96px] sm:pl-6">Time</th>
            <th className="py-2 font-normal">Event</th>
            <th className="py-2 font-normal max-sm:hidden">Gate</th>
            <th className="w-[150px] py-2 pr-4 text-right font-normal sm:w-[200px] sm:pr-6">Status</th>
          </tr>
        </thead>
        <tbody>
          {STAGES.map((row, i) => {
            const reached = i <= stage;
            const current = i === stage;
            return (
              <tr
                key={row.status}
                className={cx('relative border-t border-line/70 transition-colors duration-300', current && 'bg-white/[0.04]')}
                aria-current={current ? 'step' : undefined}
              >
                <td className={cx('py-1.5 pl-4 sm:pl-6 short:py-1', reached ? 'text-muted' : 'text-faint')}>
                  {/* current row: a lit bar on the left edge */}
                  <span className={cx('absolute inset-y-0 left-0 w-[3px] bg-accent transition-opacity', current ? 'opacity-100' : 'opacity-0')} />
                  {row.time}
                  {onSelect && (
                    // covers the whole row (the row is position: relative)
                    <button
                      type="button"
                      onClick={() => onSelect(i)}
                      className="absolute inset-0 z-10 cursor-pointer hover:bg-white/[0.03] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                      aria-label={`Go to step ${i + 1}: ${row.status}`}
                    />
                  )}
                </td>
                <td className={cx('truncate py-1.5 short:py-1', !reached && 'text-faint')}>{row.event}</td>
                <td className="truncate py-1.5 text-muted max-sm:hidden short:py-1">{row.gate}</td>
                <td className={cx('py-1.5 pr-4 text-right sm:pr-6 short:py-1', reached ? row.tone : 'text-faint')}>
                  {reached ? (
                    // keyed by status so reaching the row remounts it and the flaps flip
                    <FlapText key="reached" text={row.status} className="text-[12px] sm:text-[13px]" />
                  ) : (
                    <span className="tracking-[0.1em]">SCHEDULED</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {children && <div className="border-t border-line px-4 pt-4 pb-5 sm:px-6 short:pt-3 short:pb-3">{children}</div>}
    </div>
  );
}
