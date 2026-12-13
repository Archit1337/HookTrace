import { useEffect, useState } from 'react';
import { cx } from '../common/ui.jsx';

/*
 * The four facts beside the hero headline. On load, each value "decodes":
 * its characters cycle through random hex and lock in left to right, the way
 * a hash settles, one row after another. A row's description fades in once
 * its value has locked. Hovering a row lights its stretch of the left border.
 *
 * Screen readers always get the real value (the scrambled text is aria-hidden),
 * and with reduced motion the values are shown straight away.
 */

export const FACTS = [
  ['202', 'sent only after the event is stored'],
  ['HMAC', 'SHA-256 over the raw request bytes'],
  ['409', 'when a replay is already running'],
  ['#n', 'every attempt kept, never overwritten'],
];

const HEX = '0123456789abcdef';
const START_DELAY = 250; // ms: let the list's rise animation finish first
const ROW_STAGGER = 220; // ms between rows starting
const FRAME_MS = 45; // one scramble step
const FRAMES_PER_CHAR = 3; // steps before the next character locks

/**
 * The text shown for `target` after `frame` scramble steps: characters before
 * the lock point are final, the rest are random hex. frame < 0 means the row
 * has not started yet (all random). `random` is injectable for tests.
 */
export function scrambleFrame(target, frame, random = Math.random) {
  const locked = frame < 0 ? 0 : Math.floor(frame / FRAMES_PER_CHAR);
  return [...target].map((ch, i) => (i < locked ? ch : HEX[Math.floor(random() * HEX.length)])).join('');
}

/** Scramble steps a row needs before its whole value is locked. */
export function framesToLock(target) {
  return target.length * FRAMES_PER_CHAR;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Milliseconds since mount, updated every animation frame until `until` ms have passed. */
function useElapsed(until) {
  const [elapsed, setElapsed] = useState(() => (prefersReducedMotion() ? Infinity : 0));

  useEffect(() => {
    if (elapsed === Infinity) return undefined;
    const start = performance.now();
    let id;
    const tick = () => {
      const t = performance.now() - start;
      setElapsed(t >= until ? Infinity : t);
      if (t < until) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
    // Runs once on mount; `until` is a constant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return elapsed;
}

const LAST_ROW_DONE =
  START_DELAY + (FACTS.length - 1) * ROW_STAGGER + Math.max(...FACTS.map(([v]) => framesToLock(v))) * FRAME_MS;

export function HeroFacts({ className }) {
  const elapsed = useElapsed(LAST_ROW_DONE);

  return (
    <dl className={className}>
      {FACTS.map(([value, label], i) => {
        const frame = Math.floor((elapsed - START_DELAY - i * ROW_STAGGER) / FRAME_MS);
        const done = frame >= framesToLock(value);
        return (
          <div key={value} className="group relative flex items-baseline gap-4 border-b border-line py-3 last:border-0">
            {/* Hover trace: sits on the list's left border (lg layout only). */}
            <span
              aria-hidden="true"
              className="absolute inset-y-0 -left-[25px] hidden w-px origin-top scale-y-0 bg-accent transition-transform duration-300 ease-out group-hover:scale-y-100 lg:block"
            />
            <dt className="w-14 shrink-0 font-mono text-[17px] font-medium transition-colors group-hover:text-accent">
              <span className="sr-only">{value}</span>
              <span aria-hidden="true" className={cx(!done && 'text-faint')}>
                {done ? value : scrambleFrame(value, frame)}
              </span>
            </dt>
            <dd
              className={cx(
                'text-[12.5px] text-muted transition-[opacity,color] duration-500 group-hover:text-fg',
                done ? 'opacity-100' : 'opacity-0',
              )}
            >
              {label}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
