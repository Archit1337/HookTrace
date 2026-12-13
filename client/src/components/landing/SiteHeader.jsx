import { ArrowRight, Moon, Sun } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Logo } from '../common/Brand.jsx';
import { Button, cx } from '../common/ui.jsx';

/*
 * The landing page header, styled like a recorder's channel selector:
 *
 * - Each section link is a numbered "channel" (01–04).
 * - A pill slides to the link you hover or focus, and back to the active one.
 * - The header's bottom border is a signal line: a small blip (the same
 *   dip-and-spike shape as the hero's signal trace) glides along it to sit
 *   under the same link, and redraws itself when it arrives.
 * - The section currently on screen is "recording": its link gets a red dot.
 *
 * Motion is plain CSS transitions; the global prefers-reduced-motion rule in
 * index.css switches them off for users who ask for less motion.
 */

export const NAV = [
  { id: 'anatomy', n: '01', label: 'Anatomy' },
  { id: 'problem', n: '02', label: 'Problem' },
  { id: 'how', n: '03', label: 'How it works' },
  { id: 'features', n: '04', label: 'Features' },
];

const HEADER_HEIGHT = 56; // h-14
const BLIP_WIDTH = 28;

/**
 * Which section is on screen: the last one whose top has scrolled past the
 * line just under the header. Null while the hero is still in view.
 * Exported for unit tests.
 */
export function pickActiveSection(tops, line = HEADER_HEIGHT + 64) {
  let active = null;
  for (const { id, top } of tops) if (top <= line) active = id;
  return active;
}

function useActiveSection(ids) {
  const [active, setActive] = useState(null);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const tops = ids
        .map((id) => document.getElementById(id))
        .filter(Boolean)
        .map((el) => ({ id: el.id, top: el.getBoundingClientRect().top }));
      // At the very bottom of the page the last section may never reach the line.
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      setActive(atBottom && tops.length ? tops[tops.length - 1].id : pickActiveSection(tops));
    };
    // Measure at most once per animation frame while scrolling.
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
  }, [ids]);

  return active;
}

const NAV_IDS = NAV.map((item) => item.id);

/**
 * The header only renders on the landing page, where the logo's link to "/"
 * would do nothing. Instead, glide back up to the hero and drop any
 * #section from the URL. Ctrl/Cmd/Shift/middle-click keep their normal
 * "open in new tab/window" behaviour.
 */
export function scrollToTop(event) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
}

export function SiteHeader({ authed, resolvedTheme, onToggleTheme }) {
  const active = useActiveSection(NAV_IDS);
  const [hovered, setHovered] = useState(null);
  // Where the pill and blip should be, in px relative to the header row.
  const [mark, setMark] = useState(null);
  const rowRef = useRef(null);
  const linkRefs = useRef({});

  // The pill follows the pointer/focus; with neither, it rests on the active section.
  const target = hovered ?? active;

  const measure = useCallback(() => {
    const link = linkRefs.current[target];
    const row = rowRef.current;
    if (!link || !row) return setMark(null);
    const l = link.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    setMark({ left: l.left - r.left, width: l.width });
  }, [target]);

  useLayoutEffect(measure, [measure]);
  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md">
      <div ref={rowRef} className="relative mx-auto flex h-14 max-w-[1160px] items-center gap-6 px-5">
        <Link to="/" aria-label="Back to top" onClick={scrollToTop}><Logo animated /></Link>

        <nav aria-label="Sections" className="relative hidden items-center md:flex" onMouseLeave={() => setHovered(null)}>
          {NAV.map(({ id, n, label }) => {
            const isActive = active === id;
            return (
              <a
                key={id}
                href={`#${id}`}
                ref={(el) => (linkRefs.current[id] = el)}
                onMouseEnter={() => setHovered(id)}
                onFocus={() => setHovered(id)}
                onBlur={() => setHovered(null)}
                aria-current={isActive ? 'location' : undefined}
                className={cx(
                  'relative z-10 flex items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-[13px] transition-colors duration-200',
                  target === id ? 'text-fg' : 'text-muted',
                  // The pill is the focus indicator; keep a ring only for keyboard users.
                  'focus-visible:outline-offset-0',
                )}
              >
                <span className={cx('font-mono text-[10.5px] tabular transition-colors', target === id ? 'text-accent' : 'text-faint')}>{n}</span>
                {label}
                <span
                  aria-hidden="true"
                  className={cx(
                    'size-[5px] rounded-full bg-fail transition-[opacity,transform] duration-300',
                    isActive ? 'scale-100 animate-[blink_1s_steps(1)_infinite] opacity-100' : 'scale-0 opacity-0',
                  )}
                />
              </a>
            );
          })}
        </nav>

        {/* Sliding pill behind the links (positioned against the whole row so it lines up with the blip). */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 hidden h-8 -translate-y-1/2 rounded-[7px] bg-subtle transition-[left,width,opacity] duration-300 ease-[cubic-bezier(.3,1.3,.5,1)] md:block"
          style={{ left: mark?.left ?? 0, width: mark?.width ?? 0, opacity: mark ? 1 : 0 }}
        />

        {/* Signal blip riding on the header's bottom border. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[5px] hidden h-[11px] transition-[left,opacity] duration-500 ease-[cubic-bezier(.3,1.1,.4,1)] md:block"
          style={{
            width: BLIP_WIDTH,
            left: mark ? mark.left + mark.width / 2 - BLIP_WIDTH / 2 : 0,
            opacity: mark ? 1 : 0,
          }}
        >
          <svg viewBox="0 0 28 11" className="size-full overflow-visible">
            {/* Paint over the border so the blip replaces that piece of the line. */}
            <rect x="0" y="4" width="28" height="3" fill="var(--canvas)" />
            {/* key={target} remounts the path, so it redraws each time it lands on a new link. */}
            <path
              key={target ?? 'none'}
              d="M0 5.5 H8 L11 9.5 L14 1 L17 8 L20 5.5 H28"
              pathLength="1"
              fill="none"
              stroke={hovered && hovered !== active ? 'var(--fg)' : 'var(--fail)'}
              strokeWidth="1.25"
              strokeLinejoin="round"
              className="animate-[draw_0.45s_ease-out_both] [stroke-dasharray:1]"
            />
          </svg>
        </span>

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={onToggleTheme}
            className="group grid size-8 place-items-center rounded-[7px] text-muted transition-colors hover:bg-subtle hover:text-fg"
            aria-label="Toggle theme"
          >
            {/* key swaps remount the icon so it spins in on every toggle. */}
            <span key={resolvedTheme} className="grid animate-[spin-in_0.4s_ease-out] transition-transform duration-300 group-hover:rotate-[20deg]">
              {resolvedTheme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </span>
          </button>
          {authed ? (
            <Link to="/dashboard">
              <Button size="sm" variant="primary" className="group">
                Open dashboard <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/login" className="hidden sm:block"><Button size="sm" variant="ghost">Log in</Button></Link>
              <Link to="/register">
                <Button size="sm" variant="primary" className="group">
                  Get started <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
