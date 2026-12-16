import {
  ArrowRight,
  BarChart3,
  CircleAlert,
  Database,
  Keyboard,
  LayoutGrid,
  Moon,
  Plus,
  Radio,
  Search,
  Settings,
  Sun,
  Waypoints,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { demoApi } from '../../services/hooktrace.js';
import { countOf } from '../../utils/format.js';
import { cx, Kbd } from './ui.jsx';

/**
 * Ctrl/Cmd + K command palette: jump to pages, open an event by id, search
 * events, switch theme or run quick actions. Fully keyboard driven.
 */
export function CommandPalette({ open, onClose, onShowShortcuts }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { resolvedTheme, setTheme } = usePreferences();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
    }
  }, [open]);

  const commands = useMemo(() => {
    const go = (path) => () => navigate(path);
    const base = [
      { id: 'dash', label: 'Overview', icon: LayoutGrid, run: go('/dashboard'), group: 'Go to' },
      { id: 'events', label: 'Event explorer', icon: Radio, run: go('/events'), group: 'Go to' },
      { id: 'failed', label: 'Failed events', icon: CircleAlert, run: go('/events?status=failed'), group: 'Go to' },
      { id: 'endpoints', label: 'Endpoints', icon: Waypoints, run: go('/endpoints'), group: 'Go to' },
      { id: 'analytics', label: 'Analytics', icon: BarChart3, run: go('/analytics'), group: 'Go to' },
      { id: 'settings', label: 'Settings', icon: Settings, run: go('/settings'), group: 'Go to' },
      { id: 'new-endpoint', label: 'Create endpoint', icon: Plus, run: go('/endpoints?new=1'), group: 'Actions' },
      {
        id: 'demo',
        label: 'Load demo data',
        icon: Database,
        group: 'Actions',
        run: async () => {
          try {
            const result = await demoApi.seed();
            toast.success('Demo data loaded', `${countOf(result.endpoints, 'endpoint')} · ${countOf(result.events, 'event')}`);
            navigate('/dashboard');
          } catch (err) {
            toast.error('Could not load demo data', err.message);
          }
        },
      },
      {
        id: 'theme',
        label: resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        icon: resolvedTheme === 'dark' ? Sun : Moon,
        group: 'Preferences',
        run: () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'),
      },
      { id: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard, group: 'Preferences', run: () => onShowShortcuts?.() },
    ];
    const q = query.trim().toLowerCase();
    const filtered = q ? base.filter((c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)) : base;
    if (!q) return filtered;
    const dynamic = [];
    if (/^evt_[a-z0-9]{16}$/.test(q)) {
      dynamic.push({ id: 'open-evt', label: `Open ${q}`, icon: ArrowRight, run: go(`/events/${q}`), group: 'Event' });
    }
    dynamic.push({ id: 'search', label: `Search events for “${query.trim()}”`, icon: Search, run: go(`/events?q=${encodeURIComponent(query.trim())}`), group: 'Event' });
    return [...dynamic, ...filtered];
  }, [query, navigate, toast, resolvedTheme, setTheme, onShowShortcuts]);

  useEffect(() => setActive(0), [query]);

  // Keep the highlighted row visible while arrowing through a long list.
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const execute = (command) => {
    onClose();
    command?.run();
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, commands.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      execute(commands[active]);
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  let lastGroup = null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[14vh]">
      <div className="absolute inset-0 animate-fade-in bg-[var(--overlay)] backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-[560px] animate-rise overflow-hidden rounded-[12px] border border-line bg-panel shadow-pop" role="dialog" aria-label="Command palette">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 text-faint" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search commands, or paste an event id (evt_…)"
            className="h-[52px] flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint"
            aria-label="Command"
          />
          <Kbd>Esc</Kbd>
        </div>
        <ul ref={listRef} className="max-h-[340px] overflow-y-auto p-1.5" role="listbox">
          {commands.map((command, index) => {
            const header = command.group !== lastGroup ? command.group : null;
            lastGroup = command.group;
            const Icon = command.icon;
            const selected = index === active;
            return (
              <li key={command.id}>
                {header && <div className="eyebrow px-2.5 pt-2.5 pb-1">{header}</div>}
                <button
                  role="option"
                  aria-selected={selected}
                  onMouseMove={() => setActive(index)}
                  onClick={() => execute(command)}
                  className={cx(
                    'flex h-9 w-full cursor-pointer items-center gap-3 rounded-[7px] px-2.5 text-left text-[13.5px]',
                    selected ? 'bg-subtle text-fg' : 'text-muted',
                  )}
                >
                  <Icon className={cx('size-4', selected ? 'text-fg' : 'text-faint')} />
                  <span className="flex-1 truncate">{command.label}</span>
                  {selected && <span className="font-mono text-[11px] text-faint">↵</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center gap-4 border-t border-line bg-subtle/50 px-4 py-2 text-[11.5px] text-faint">
          <span className="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> navigate</span>
          <span className="flex items-center gap-1.5"><Kbd>↵</Kbd> run</span>
          <span className="ml-auto font-mono">{commands.length} results</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
