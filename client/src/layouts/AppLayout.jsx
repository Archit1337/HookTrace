import {
  BarChart3,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Keyboard,
  LayoutGrid,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Radio,
  Search,
  Settings,
  Sun,
  Waypoints,
  X,
} from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Logo, LogoMark } from '../components/common/Brand.jsx';
import { CommandPalette } from '../components/common/CommandPalette.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { cx, Dot, Kbd, SegmentedControl } from '../components/common/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useHotkey } from '../hooks/useMisc.js';
import { EVENTS_CHANGED, eventsApi, systemApi } from '../services/hooktrace.js';
import { formatCompact } from '../utils/format.js';

const NAV_GROUPS = [
  {
    label: 'Monitor',
    items: [
      { to: '/dashboard', label: 'Overview', icon: LayoutGrid, key: 'o' },
      { to: '/events', label: 'Events', icon: Radio, key: 'e', badge: 'failed' },
      { to: '/analytics', label: 'Analytics', icon: BarChart3, key: 'a' },
    ],
  },
  {
    label: 'Configure',
    items: [
      { to: '/endpoints', label: 'Endpoints', icon: Waypoints, key: 'n' },
      { to: '/settings', label: 'Settings', icon: Settings, key: 's' },
    ],
  },
];
const ALL_NAV = NAV_GROUPS.flatMap((g) => g.items);

/* Detail pages publish a readable breadcrumb label (e.g. the endpoint's name). */
const CrumbContext = createContext(() => {});
export function useCrumb(label) {
  const setCrumb = useContext(CrumbContext);
  useEffect(() => {
    setCrumb(label ?? null);
    return () => setCrumb(null);
  }, [label, setCrumb]);
}

const isTyping = (target) =>
  target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;

/**
 * Shell for every logged-in page: sidebar navigation, top bar with
 * breadcrumbs, and an <Outlet/> where React Router renders the current page.
 */
export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ht-sidebar') === 'rail');
  const [crumb, setCrumb] = useState(null);
  const { toggleTheme } = usePreferences();

  // Failed-event count for the sidebar badge, refreshed in the background,
  // on every page change, and right after anything changes the events.
  const counts = useApi(() => eventsApi.list({ limit: 1 }), [], { pollMs: 15000 });
  const reloadCounts = counts.reload;
  useEffect(() => {
    const refresh = () => reloadCounts({ silent: true });
    window.addEventListener(EVENTS_CHANGED, refresh);
    return () => window.removeEventListener(EVENTS_CHANGED, refresh);
  }, [reloadCounts]);
  const firstPath = useRef(location.pathname);
  useEffect(() => {
    if (location.pathname === firstPath.current) return; // the initial load already covers the first page
    firstPath.current = null;
    reloadCounts({ silent: true });
  }, [location.pathname, reloadCounts]);
  // Real API round trip + database state for the status block.
  const health = useApi(() => systemApi.health(), [], { pollMs: 20000 });

  useHotkey('k', () => setPaletteOpen((o) => !o), { meta: true });

  // "G then O/E/A/N/S" navigation (like GitHub and Linear), "?" for the
  // shortcut sheet and "T" for theme. Ignored while typing or with a dialog open.
  const pendingG = useRef(0);
  useEffect(() => {
    const onKeyDown = (event) => {
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const key = event.key.toLowerCase();
      if (event.key === '?') {
        event.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      if (Date.now() - pendingG.current < 1200) {
        pendingG.current = 0;
        const item = ALL_NAV.find((n) => n.key === key);
        if (item) {
          event.preventDefault();
          navigate(item.to);
        }
        return;
      }
      if (key === 'g') pendingG.current = Date.now();
      else if (key === 't') toggleTheme();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, toggleTheme]);

  useEffect(() => setMobileOpen(false), [location.pathname]);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem('ht-sidebar', c ? 'full' : 'rail');
      return !c;
    });
  };

  const badges = { failed: counts.data?.statusCounts?.failed ?? 0 };

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-panel transition-[width] duration-200 lg:block',
          collapsed ? 'w-[60px]' : 'w-[244px]',
        )}
      >
        <Sidebar
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
          onSearch={() => setPaletteOpen(true)}
          badges={badges}
          health={health}
          onShortcuts={() => setShortcutsOpen(true)}
        />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-[var(--overlay)]" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[264px] animate-rise border-r border-line bg-panel">
            <Sidebar onSearch={() => setPaletteOpen(true)} badges={badges} health={health} onClose={() => setMobileOpen(false)} onShortcuts={() => setShortcutsOpen(true)} />
          </aside>
        </div>
      )}

      <div className={cx('transition-[padding] duration-200', collapsed ? 'lg:pl-[60px]' : 'lg:pl-[244px]')}>
        <TopBar crumb={crumb} onMenu={() => setMobileOpen(true)} onSearch={() => setPaletteOpen(true)} onShortcuts={() => setShortcutsOpen(true)} />
        <main className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <CrumbContext.Provider value={setCrumb}>
            <Outlet />
          </CrumbContext.Provider>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onShowShortcuts={() => setShortcutsOpen(true)} />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}

/* ------------------------------------------------------------------ sidebar */

function Sidebar({ collapsed = false, onToggleCollapsed, onSearch, badges, health, onClose, onShortcuts }) {
  return (
    <div className="flex h-full flex-col">
      <div className={cx('flex h-14 shrink-0 items-center border-b border-line', collapsed ? 'justify-center' : 'justify-between px-4')}>
        <NavLink to="/dashboard" aria-label="HookTrace overview">{collapsed ? <LogoMark /> : <Logo />}</NavLink>
        {onClose && (
          <button className="grid size-7 place-items-center rounded-[6px] text-muted hover:bg-subtle" onClick={onClose} aria-label="Close menu">
            <X className="size-4" />
          </button>
        )}
      </div>

      <div className={cx('pt-3', collapsed ? 'px-2.5' : 'px-3')}>
        <button
          onClick={onSearch}
          title="Search (Ctrl K)"
          className={cx(
            'flex h-8 w-full cursor-pointer items-center gap-2 rounded-[7px] border border-line bg-subtle/70 text-[13px] text-faint transition-colors hover:border-line-strong hover:text-muted',
            collapsed ? 'justify-center' : 'px-2.5',
          )}
        >
          <Search className="size-3.5 shrink-0" />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">Search or jump to…</span>
              <span className="max-lg:hidden">
                <Kbd>Ctrl K</Kbd>
              </span>
            </>
          )}
        </button>
      </div>

      <nav className="mt-3 flex-1 space-y-5 overflow-y-auto px-2.5" aria-label="Main">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && <div className="eyebrow px-2.5 pb-1.5">{group.label}</div>}
            {collapsed && <div className="mx-auto mb-2 h-px w-6 bg-line" />}
            <div className="space-y-px">
              {group.items.map((item) => (
                <NavItem key={item.to} item={item} collapsed={collapsed} badge={item.badge ? badges[item.badge] : 0} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className={cx('space-y-2 border-t border-line', collapsed ? 'p-2' : 'p-3')}>
        <SystemStatus health={health} collapsed={collapsed} />
        <UserMenu collapsed={collapsed} onShortcuts={onShortcuts} />
        {onToggleCollapsed && (
          <button
            onClick={onToggleCollapsed}
            className={cx('flex h-7 w-full cursor-pointer items-center gap-2 rounded-[6px] text-[12px] text-faint hover:bg-subtle hover:text-muted', collapsed ? 'justify-center' : 'px-2')}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronsRight className="size-3.5" /> : <><ChevronsLeft className="size-3.5" /> Collapse</>}
          </button>
        )}
      </div>
    </div>
  );
}

function NavItem({ item, collapsed, badge }) {
  const { to, label, icon: Icon, key } = item;
  return (
    <NavLink
      to={to}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        cx(
          'group relative flex h-8 items-center gap-2.5 rounded-[7px] text-[13.5px] transition-colors',
          collapsed ? 'justify-center' : 'px-2.5',
          isActive ? 'bg-subtle font-medium text-fg' : 'text-muted hover:bg-subtle/70 hover:text-fg',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute top-1.5 bottom-1.5 -left-2.5 w-[3px] rounded-r-full bg-fg" />}
          <Icon className={cx('size-4 shrink-0', isActive ? 'text-fg' : 'text-faint group-hover:text-muted')} strokeWidth={1.8} />
          {!collapsed && <span className="flex-1">{label}</span>}
          {badge > 0 && (
            <span
              className={cx(
                'rounded-[4px] bg-fail/10 font-mono text-[10.5px] font-medium text-fail',
                collapsed ? 'absolute top-0.5 right-0.5 px-[3px] text-[9px]' : 'px-1.5 py-px',
              )}
              title={`${badge} failed events`}
            >
              {formatCompact(badge)}
            </span>
          )}
          {!collapsed && !badge && (
            <span className="hidden font-mono text-[10px] text-faint opacity-0 transition-opacity group-hover:opacity-100 xl:inline">G {key.toUpperCase()}</span>
          )}
        </>
      )}
    </NavLink>
  );
}

/** Live system indicator: real API latency from /api/health and the DB connection state. */
function SystemStatus({ health, collapsed }) {
  const ok = health.data?.database === 'connected';
  const unknown = !health.data && !health.error;
  const tone = unknown ? 'off' : ok ? 'ok' : 'fail';
  const label = unknown ? 'Checking…' : ok ? 'Ingestion online' : 'API degraded';
  if (collapsed) {
    return (
      <div className="flex justify-center py-1" title={`${label}${health.data ? ` · ${health.data.latencyMs} ms` : ''}`}>
        <Dot tone={tone} live={ok} />
      </div>
    );
  }
  return (
    <div className="rounded-[8px] border border-line bg-subtle/50 px-2.5 py-2">
      <div className="flex items-center gap-2 text-[12px]">
        <Dot tone={tone} live={ok} />
        <span className="font-medium">{label}</span>
        {health.data && <span className="ml-auto font-mono text-[11px] text-faint">{health.data.latencyMs} ms</span>}
      </div>
      <div className="mt-1 pl-4 font-mono text-[10.5px] text-faint">
        {health.data ? `db ${health.data.database} · up ${formatUptime(health.data.uptimeSeconds)}` : health.error ? 'cannot reach API' : '—'}
      </div>
    </div>
  );
}

function formatUptime(seconds = 0) {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 86400)}d`;
}

function UserMenu({ collapsed, onShortcuts }) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = usePreferences();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const initials = (user?.name ?? '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cx('flex w-full cursor-pointer items-center gap-2.5 rounded-[8px] p-1.5 text-left hover:bg-subtle', collapsed && 'justify-center')}
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-[6px] bg-inverse font-mono text-[11px] font-semibold text-inverse-fg">{initials}</span>
        {!collapsed && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">{user?.name}</span>
            <span className="block truncate text-[11.5px] text-faint">{user?.email}</span>
          </span>
        )}
      </button>

      {open && (
        <div role="menu" className={cx('absolute bottom-full z-50 mb-2 w-[240px] animate-rise rounded-[10px] border border-line bg-panel p-1.5 shadow-pop', collapsed ? 'left-0' : 'left-0 right-0 w-auto')}>
          <div className="px-2 pt-1 pb-2">
            <div className="eyebrow mb-1.5">Theme</div>
            <SegmentedControl
              size="sm"
              ariaLabel="Theme"
              value={theme}
              onChange={setTheme}
              className="w-full [&>button]:flex-1 [&>button]:justify-center"
              options={[
                { value: 'light', label: 'Light', icon: Sun },
                { value: 'dark', label: 'Dark', icon: Moon },
                { value: 'system', label: 'Auto', icon: Monitor },
              ]}
            />
          </div>
          <div className="my-1 h-px bg-line" />
          <MenuItem icon={Settings} onClick={() => { setOpen(false); navigate('/settings'); }}>Settings</MenuItem>
          <MenuItem icon={Keyboard} onClick={() => { setOpen(false); onShortcuts?.(); }} hint="?">Keyboard shortcuts</MenuItem>
          <div className="my-1 h-px bg-line" />
          <MenuItem icon={LogOut} onClick={handleLogout} danger>Log out</MenuItem>
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon: Icon, children, onClick, hint, danger }) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className={cx('flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-[6px] px-2 text-[13px] hover:bg-subtle', danger ? 'text-fail' : 'text-fg')}
    >
      <Icon className={cx('size-3.5', danger ? 'text-fail' : 'text-faint')} />
      <span className="flex-1 text-left">{children}</span>
      {hint && <Kbd>{hint}</Kbd>}
    </button>
  );
}

/* ------------------------------------------------------------------ top bar */

const SECTION_LABELS = { dashboard: 'Overview', events: 'Events', endpoints: 'Endpoints', analytics: 'Analytics', settings: 'Settings' };

function TopBar({ crumb, onMenu, onSearch, onShortcuts }) {
  const location = useLocation();
  const { resolvedTheme, toggleTheme } = usePreferences();
  const [section, id] = location.pathname.split('/').filter(Boolean);

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <button onClick={onMenu} className="grid size-8 place-items-center rounded-[7px] text-muted hover:bg-subtle lg:hidden" aria-label="Open menu">
        <Menu className="size-4.5" />
      </button>

      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
        <span className="hidden text-faint sm:inline">Workspace</span>
        <ChevronRight className="hidden size-3.5 text-line-strong sm:inline" />
        {id ? (
          <>
            <Link to={`/${section}`} className="text-muted hover:text-fg">{SECTION_LABELS[section] ?? section}</Link>
            <ChevronRight className="size-3.5 text-line-strong" />
            <span className={cx('truncate font-medium', !crumb && 'font-mono text-[12.5px]')}>{crumb ?? id}</span>
          </>
        ) : (
          <span className="font-medium">{SECTION_LABELS[section] ?? 'HookTrace'}</span>
        )}
      </nav>

      <div className="ml-auto flex items-center gap-1">
        <button onClick={onSearch} className="grid size-8 place-items-center rounded-[7px] text-muted hover:bg-subtle hover:text-fg lg:hidden" aria-label="Search">
          <Search className="size-4" />
        </button>
        <button onClick={onShortcuts} className="hidden size-8 place-items-center rounded-[7px] text-muted hover:bg-subtle hover:text-fg sm:grid" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">
          <Keyboard className="size-4" />
        </button>
        <button
          onClick={toggleTheme}
          className="grid size-8 place-items-center rounded-[7px] text-muted hover:bg-subtle hover:text-fg"
          aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title="Toggle theme (T)"
        >
          {resolvedTheme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </button>
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ shortcuts */

const SHORTCUTS = [
  ['General', [[['Ctrl', 'K'], 'Command palette'], [['?'], 'This list'], [['T'], 'Toggle light / dark']]],
  ['Go to', [[['G', 'O'], 'Overview'], [['G', 'E'], 'Events'], [['G', 'A'], 'Analytics'], [['G', 'N'], 'Endpoints'], [['G', 'S'], 'Settings']]],
  ['Event explorer', [[['/'], 'Focus search'], [['J'], 'Next row'], [['K'], 'Previous row'], [['↵'], 'Preview event'], [['L'], 'Toggle live updates']]],
  ['Event details', [[['R'], 'Replay (failed events)'], [['1', '2', '3'], 'Payload / headers / response']]],
];

function ShortcutsDialog({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title="Keyboard shortcuts" description="HookTrace is fully usable from the keyboard." size="lg">
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {SHORTCUTS.map(([group, rows]) => (
          <div key={group}>
            <div className="eyebrow mb-2">{group}</div>
            <ul className="divide-y divide-line">
              {rows.map(([keys, label]) => (
                <li key={label} className="flex items-center justify-between py-1.5 text-[13px]">
                  <span className="text-muted">{label}</span>
                  <span className="flex items-center gap-1">
                    {keys.map((k, i) => (
                      <span key={k} className="flex items-center gap-1">
                        {i > 0 && group === 'Go to' && <span className="text-[10px] text-faint">then</span>}
                        <Kbd>{k}</Kbd>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Modal>
  );
}
