import { Plane } from 'lucide-react';
import { cx } from '../common/ui.jsx';

/*
 * Background for the pinned landing hero: small planes slowly crossing the
 * screen, each towing a payload tag like a banner plane. They fly in fixed
 * lanes: one in the empty band above the hero, two behind the board and the
 * receipt (seen only in the margins), one in the band below. One plane tows a
 * failed delivery (503), another the replay that worked (200).
 * Decorative only: hidden from screen readers and ignores the mouse.
 */

/** lane: index into `lanes`; duration (s) for one crossing; delay (s, negative = already on its way). */
export const FLIGHTS = [
  { tag: 'payment.success · 412 B', lane: 0, duration: 64, delay: -6 },
  { tag: 'invoice.paid · 640 B', lane: 0, duration: 64, delay: -38 },
  { tag: 'order.created · 1.2 KB', lane: 1, duration: 80, delay: -30, scale: 0.85 },
  { tag: 'push · main', lane: 2, duration: 72, delay: -58, scale: 0.85 },
  { tag: 'payment.failed · 503', lane: 3, duration: 70, delay: -12, tone: 'fail' },
  { tag: 'replay #2 · 200', lane: 3, duration: 70, delay: -47, tone: 'ok' },
];

/** `lanes`: the altitude of each lane in px from the top of this layer; null = no room for that lane. */
export function FlightsBackground({ lanes, className, style }) {
  return (
    <div aria-hidden="true" className={cx('pointer-events-none absolute inset-0 overflow-hidden select-none', className)} style={style}>
      {FLIGHTS.map((f) => {
        const top = lanes[f.lane];
        if (top == null) return null;
        const scale = f.scale ?? 1;
        return (
          <div
            key={f.tag}
            className="absolute left-0 flex h-5 items-center"
            style={{ top: top - 10, animation: `fly ${f.duration}s linear ${f.delay}s infinite` }}
          >
            <div className="flex origin-left items-center" style={{ transform: `scale(${scale})`, opacity: scale < 1 ? 0.6 : 0.85 }}>
              {/* the towed banner */}
              <span
                className={cx(
                  'rounded-[4px] border bg-canvas px-2 py-0.5 font-mono text-[11px] whitespace-nowrap',
                  f.tone === 'fail' ? 'border-fail/40 text-fail' : f.tone === 'ok' ? 'border-ok/40 text-ok' : 'border-line-strong text-faint',
                )}
              >
                {f.tag}
              </span>
              {/* tow line */}
              <span className="w-8 border-t border-dashed border-line-strong" />
              {/* lucide's plane points up-right; turn it to fly right */}
              <Plane className="size-4 rotate-45 text-faint" strokeWidth={1.5} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
