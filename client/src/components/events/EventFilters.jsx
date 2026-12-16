import { CalendarRange, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useDebounce } from '../../hooks/useMisc.js';
import { cx, Input, Kbd, Select } from '../common/ui.jsx';

export const TIME_PRESETS = [
  { value: '', label: 'Any time' },
  { value: '1h', label: 'Last hour', ms: 60 * 60 * 1000 },
  { value: '24h', label: 'Last 24 hours', ms: 24 * 60 * 60 * 1000 },
  { value: '7d', label: 'Last 7 days', ms: 7 * 24 * 60 * 60 * 1000 },
  { value: '30d', label: 'Last 30 days', ms: 30 * 24 * 60 * 60 * 1000 },
  { value: 'custom', label: 'Custom range…' },
];

const STATUS_TABS = [
  { value: '', label: 'All', key: 'all' },
  { value: 'failed', label: 'Failed', key: 'failed', dot: 'bg-fail' },
  { value: 'success', label: 'Succeeded', key: 'success', dot: 'bg-ok' },
  { value: 'pending', label: 'Pending', key: 'pending', dot: 'bg-wait' },
  { value: 'processing', label: 'Processing', key: 'processing', dot: 'bg-run' },
];

/** Underlined status tabs with live counts from the API. */
export function StatusTabs({ value, counts, onChange }) {
  return (
    <div role="tablist" aria-label="Filter by status" className="flex gap-1 overflow-x-auto overflow-y-hidden px-3 [scrollbar-width:none]">
      {STATUS_TABS.map((tab) => {
        const active = (value ?? '') === tab.value;
        return (
          <button
            key={tab.key}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cx(
              'relative flex h-10 shrink-0 cursor-pointer items-center gap-2 px-2.5 text-[13px] transition-colors',
              active ? 'font-medium text-fg' : 'text-muted hover:text-fg',
            )}
          >
            {tab.dot && <span className={cx('size-1.5 rounded-full', tab.dot)} />}
            {tab.label}
            <span className={cx('rounded-[4px] px-1 font-mono text-[10.5px]', active ? 'bg-subtle text-fg' : 'text-faint')}>{counts?.[tab.key] ?? '·'}</span>
            {active && <span className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-fg" />}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Search + filter controls. A "controlled" component: the parent owns the
 * values (stored in the URL) and receives changes via onChange. The search box
 * keeps local state and is debounced so we don't send a request per keystroke.
 */
export function EventFilters({ filters, onChange, endpoints = [], eventTypes = [], searchRef }) {
  const [search, setSearch] = useState(filters.q ?? '');
  const debouncedSearch = useDebounce(search, 300);
  const localRef = useRef(null);
  const inputRef = searchRef ?? localRef;

  useEffect(() => {
    if ((filters.q ?? '') !== debouncedSearch) onChange({ q: debouncedSearch });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  // Keep the box in sync when filters change from outside (chips, command palette).
  useEffect(() => setSearch(filters.q ?? ''), [filters.q]);

  const preset = filters.from || filters.to ? 'custom' : filters.range ?? '';
  const [showCustom, setShowCustom] = useState(preset === 'custom');
  useEffect(() => setShowCustom(preset === 'custom'), [preset]);

  const endpointName = endpoints.find((e) => e.id === filters.endpoint)?.name;
  const chips = [
    filters.q && { key: 'q', label: `id or type contains “${filters.q}”` },
    filters.endpoint && { key: 'endpoint', label: `endpoint: ${endpointName ?? filters.endpoint}` },
    filters.eventType && { key: 'eventType', label: `type: ${filters.eventType}` },
    filters.range && { key: 'range', label: TIME_PRESETS.find((p) => p.value === filters.range)?.label },
    (filters.from || filters.to) && { key: 'dates', label: `${filters.from || '…'} → ${filters.to || '…'}` },
  ].filter(Boolean);

  const removeChip = (key) => (key === 'dates' ? onChange({ from: '', to: '' }) : onChange({ [key]: '' }));

  return (
    <div className="border-b border-line">
      <div className="flex flex-col gap-2 p-3 xl:flex-row xl:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-faint" />
          <Input
            ref={inputRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}
            placeholder="Search by event id or type, e.g. evt_7k2… or payment"
            className="pr-10 pl-8 font-mono text-[12.5px]"
            aria-label="Search by event id or type"
          />
          <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2"><Kbd>/</Kbd></span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap xl:shrink-0 xl:flex-nowrap">
          <Select value={filters.endpoint ?? ''} onChange={(e) => onChange({ endpoint: e.target.value })} aria-label="Filter by endpoint" className="sm:w-[170px]">
            <option value="">All endpoints</option>
            {endpoints.map((ep) => <option key={ep.id} value={ep.id}>{ep.name}</option>)}
          </Select>
          <Select value={filters.eventType ?? ''} onChange={(e) => onChange({ eventType: e.target.value })} aria-label="Filter by event type" className="font-mono text-[12.5px] sm:w-[170px]">
            <option value="">All event types</option>
            {eventTypes.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
          <Select
            value={showCustom ? 'custom' : preset}
            onChange={(e) => {
              const value = e.target.value;
              if (value === 'custom') setShowCustom(true);
              else {
                setShowCustom(false);
                onChange({ range: value, from: '', to: '' });
              }
            }}
            aria-label="Time range"
            className="sm:w-[150px]"
          >
            {TIME_PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </Select>
          <Select value={filters.sort || 'newest'} onChange={(e) => onChange({ sort: e.target.value === 'newest' ? '' : e.target.value })} aria-label="Sort order" className="sm:w-[136px]">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </Select>
        </div>
      </div>

      {showCustom && (
        <div className="flex flex-wrap items-center gap-2 px-3 pb-3 text-[12.5px] text-muted">
          <CalendarRange className="size-3.5 text-faint" />
          <Input type="date" value={filters.from ?? ''} onChange={(e) => onChange({ from: e.target.value, range: '' })} aria-label="Received from date" max={filters.to || undefined} className="h-8 w-[150px]" />
          <span>to</span>
          <Input type="date" value={filters.to ?? ''} onChange={(e) => onChange({ to: e.target.value, range: '' })} aria-label="Received to date" min={filters.from || undefined} className="h-8 w-[150px]" />
        </div>
      )}

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-3 pb-3">
          {chips.map((chip) => (
            <button
              key={chip.key}
              onClick={() => removeChip(chip.key)}
              className="group inline-flex h-6 cursor-pointer items-center gap-1 rounded-[5px] border border-line-strong bg-subtle pr-1 pl-2 font-mono text-[11.5px] text-muted hover:border-faint hover:text-fg"
              aria-label={`Remove filter ${chip.label}`}
            >
              {chip.label}
              <X className="size-3 text-faint group-hover:text-fg" />
            </button>
          ))}
          <button
            onClick={() => onChange({ q: '', endpoint: '', eventType: '', range: '', from: '', to: '' })}
            className="ml-1 cursor-pointer text-[12px] text-muted underline-offset-4 hover:text-fg hover:underline"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
