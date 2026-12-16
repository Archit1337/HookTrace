import { useEffect, useId, useState } from 'react';
import { cx } from '../common/ui.jsx';

/*
 * The landing headline block: a recorder timecode, the headline, and a signal
 * line that draws itself once under it (flat → red dip where a delivery fails
 * → green spike where its replay succeeds → a live dot at the end).
 *
 * The timecode is real: it counts the time since this page was opened, in
 * broadcast HH:MM:SS:FF form (25 frames per second). It is decorative, so it
 * is hidden from screen readers.
 */

const FPS = 25;

/** 754_160 ms → "00:12:34:04" (hours:minutes:seconds:frames). */
export function formatTimecode(ms) {
  const totalFrames = Math.max(0, Math.floor((ms / 1000) * FPS));
  const frames = totalFrames % FPS;
  const totalSeconds = Math.floor(totalFrames / FPS);
  const parts = [Math.floor(totalSeconds / 3600) % 100, Math.floor(totalSeconds / 60) % 60, totalSeconds % 60, frames];
  return parts.map((n) => String(n).padStart(2, '0')).join(':');
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function RecTimecode({ className }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = performance.now();
    // Frame-accurate normally; once a second when the user asks for less motion.
    const id = setInterval(() => setElapsed(performance.now() - start), prefersReducedMotion() ? 1000 : 1000 / FPS);
    return () => clearInterval(id);
  }, []);

  return (
    <div className={cx('flex items-center gap-2.5 font-mono text-[11.5px] text-muted', className)} title="Time since you opened this page">
      <span className="size-[7px] animate-[blink_1s_steps(1)_infinite] rounded-full bg-fail motion-reduce:animate-none" aria-hidden="true" />
      <span className="font-medium tracking-[0.08em] text-fg">REC</span>
      <span className="tabular text-fg" aria-hidden="true" data-testid="timecode">{formatTimecode(elapsed)}</span>
      <span className="text-faint max-sm:hidden">· CH-01 · inbound webhooks</span>
    </div>
  );
}

/*
 * Signal path in a 600 × 64 box. pathLength="1" lets CSS draw it with
 * stroke-dasharray/offset of 1 without measuring it in JavaScript.
 * Markers are HTML (positioned in %), so their text never gets stretched.
 */
export const SIGNAL = 'M0 40 H150 L160 40 L168 60 L176 16 L184 40 H360 L370 40 L378 6 L386 54 L394 40 H600';
const DRAW_SECONDS = 2.6;

const MARKERS = [
  { x: 168, y: 60, tone: 'fail', label: '503 · attempt #1', at: 0.27, below: true },
  { x: 378, y: 6, tone: 'ok', label: 'replay #2 · 200', at: 0.62 },
];

/**
 * `progress` (0–1, optional): when given, the line follows it instead of drawing
 * itself once. It is cut off at that horizontal position (a clip, so the 503 and
 * 200 markers line up exactly with x), and a playhead marks where it is.
 */
export function SignalTrace({ className, progress }) {
  const driven = typeof progress === 'number';
  const x = driven ? progress * 600 : 600;
  const clipId = useId();

  return (
    <div className={cx('relative h-16', className)} aria-hidden="true">
      <svg className="absolute inset-0 size-full overflow-visible" viewBox="0 0 600 64" preserveAspectRatio="none">
        {driven && (
          <defs>
            <clipPath id={clipId}>
              <rect x="-2" y="-20" width={x + 2} height="104" />
            </clipPath>
          </defs>
        )}
        <line x1="0" y1="40" x2="600" y2="40" stroke="var(--line)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
        <path
          d={SIGNAL}
          pathLength="1"
          fill="none"
          stroke="var(--fg)"
          strokeWidth="1.5"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          clipPath={driven ? `url(#${clipId})` : undefined}
          className={driven ? undefined : 'animate-draw'}
          style={driven ? undefined : { strokeDasharray: 1, animationDuration: `${DRAW_SECONDS}s` }}
        />
      </svg>

      {MARKERS.map((m) => {
        const shown = !driven || x >= m.x;
        return (
          <span
            key={m.label}
            className={cx('absolute', driven ? 'transition-opacity duration-300' : 'animate-fade-in', shown ? 'opacity-100' : 'opacity-0')}
            style={{ left: `${(m.x / 600) * 100}%`, top: `${(m.y / 64) * 100}%`, animationDelay: driven ? undefined : `${m.at * DRAW_SECONDS}s` }}
          >
            <span className={cx('absolute -top-1 -left-1 size-2 rounded-full ring-4 ring-canvas', m.tone === 'fail' ? 'bg-fail' : 'bg-ok')} />
            <span
              className={cx(
                'absolute left-3 font-mono text-[11px] whitespace-nowrap',
                m.below ? '-top-1' : '-top-2',
                m.tone === 'fail' ? 'text-fail' : 'text-ok',
              )}
            >
              {m.label}
            </span>
          </span>
        );
      })}

      {driven ? (
        // playhead: where the webhook is right now
        <span className="absolute -inset-y-2 w-px bg-accent" style={{ left: `${progress * 100}%` }}>
          <span className="absolute top-[44px] -left-[3px] size-[7px] rounded-full bg-accent" />
        </span>
      ) : (
        /* where the line ends: still recording */
        <span className="absolute top-[62.5%] right-0 animate-fade-in" style={{ animationDelay: `${DRAW_SECONDS}s` }}>
          <span className="absolute -top-1 -right-1 size-2 animate-beacon rounded-full bg-fg text-fg" />
        </span>
      )}
    </div>
  );
}
