import { useEffect, useState } from 'react';

/*
 * The journey of one sample webhook, shared by the hero's departures board,
 * the four fact tags and the delivery receipt. On large screens the hero is
 * pinned and scrolling moves the webhook through these stages; scrolling back
 * rewinds it. Elsewhere (phones, reduced motion) the finished state is shown.
 *
 * `at` is the position along the signal line (0–1) where the stage happens.
 * The 503 dip and the 200 spike sit where the signal path draws them.
 */
export const STAGES = [
  { at: 0.04, time: '14:02:11', event: 'payment.success', gate: 'ep_qvdw29', status: '202 STORED', tone: 'text-fg', receipt: ['Received and stored', '202'] },
  { at: 0.14, time: '14:02:11', event: 'signature', gate: 'HMAC-SHA256', status: 'HMAC VERIFIED', tone: 'text-fg', receipt: ['Signature checked', 'HMAC ✓'] },
  { at: 0.28, time: '14:02:12', event: 'attempt #1', gate: 'handler', status: '503 DELAYED', tone: 'text-fail', receipt: ['Attempt #1, handler failed', '503'] },
  { at: 0.47, time: '14:03:40', event: 'replay #3', gate: 'while #2 runs', status: '409 HELD', tone: 'text-wait', receipt: ['Second replay refused', '409'] },
  { at: 0.63, time: '14:03:41', event: 'replay #2', gate: 'same payload', status: '200 DELIVERED', tone: 'text-ok', receipt: ['Replay #2 delivered', '200'] },
];

/** How many of the four facts (202, HMAC, 409, #n) are lit after each stage. */
const FACTS_LIT = [1, 2, 2, 3, 4];

/** Index of the last stage reached at line progress `p`, or -1 before the first. */
export function stageAt(p) {
  let index = -1;
  STAGES.forEach((s, i) => {
    if (p >= s.at) index = i;
  });
  return index;
}

export function factsLit(stage) {
  return stage < 0 ? 0 : FACTS_LIT[stage];
}

/** Which journey stage shows each of the four facts (202, HMAC, 409, #n). */
export const FACT_STAGE = [0, 1, 3, 4];

/**
 * Scroll fraction (0–1) that lands just past stage `i` (-1 = the start).
 * Inverse of lineProgress, nudged a little past the stage so it counts as reached.
 */
export function scrollFractionFor(i) {
  return i < 0 ? 0 : Math.min(1, (STAGES[i].at + 0.015) * 0.85);
}

/** The line is fully drawn at 85 % of the scroll, leaving a moment to read the end state. */
export function lineProgress(scroll) {
  return Math.min(1, Math.max(0, scroll / 0.85));
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** True on screens wide enough to pin the hero (Tailwind's lg breakpoint). */
function isWide() {
  return typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches;
}

/**
 * Scroll progress (0–1) through the element in `ref`: 0 when its top reaches
 * the header, 1 when its bottom reaches the bottom of the viewport.
 * Returns { progress, pinned }. When not pinned, progress is 1 (finished state).
 */
export function useHeroJourney(ref) {
  const [pinned, setPinned] = useState(() => isWide() && !prefersReducedMotion());
  const [progress, setProgress] = useState(pinned ? 0 : 1);

  useEffect(() => {
    const media = window.matchMedia?.('(min-width: 1024px)');
    const onMedia = () => setPinned(isWide() && !prefersReducedMotion());
    media?.addEventListener?.('change', onMedia);
    return () => media?.removeEventListener?.('change', onMedia);
  }, []);

  useEffect(() => {
    if (!pinned) {
      setProgress(1);
      return undefined;
    }
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const travel = rect.height - window.innerHeight;
      setProgress(travel > 0 ? Math.min(1, Math.max(0, -rect.top / travel)) : 1);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [ref, pinned]);

  return { progress, pinned };
}
