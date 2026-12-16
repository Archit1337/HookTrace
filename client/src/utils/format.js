const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "just now", "3 minutes ago", "yesterday"… */
export function timeAgo(date) {
  if (!date) return '—';
  const seconds = Math.round((new Date(date).getTime() - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 10) return 'just now';
  if (abs < 60) return relative.format(seconds, 'second');
  if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute');
  if (abs < 86400) return relative.format(Math.round(seconds / 3600), 'hour');
  return relative.format(Math.round(seconds / 86400), 'day');
}

/** Compact relative time for tight spaces: "now", "42s ago", "55m ago", "7h ago", "3d ago". */
export function timeAgoShort(date) {
  if (!date) return '—';
  const abs = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 1000));
  if (abs < 10) return 'now';
  if (abs < 60) return `${abs}s ago`;
  if (abs < 3600) return `${Math.round(abs / 60)}m ago`;
  if (abs < 86400) return `${Math.round(abs / 3600)}h ago`;
  return `${Math.round(abs / 86400)}d ago`;
}

export function formatDateTime(date) {
  if (!date) return '—';
  return new Date(date).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDuration(ms) {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function formatNumber(n) {
  return new Intl.NumberFormat('en-IN').format(n ?? 0);
}

/** Short label for chart axes depending on the range granularity. */
export function bucketLabel(iso, range) {
  const d = new Date(iso);
  if (range === '24h') return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export const STATUS_META = {
  success: { label: 'Success', color: 'var(--ok)', tone: 'ok', text: 'text-ok', chip: 'border-ok/25 bg-ok/8 text-ok' },
  failed: { label: 'Failed', color: 'var(--fail)', tone: 'fail', text: 'text-fail', chip: 'border-fail/25 bg-fail/8 text-fail' },
  pending: { label: 'Pending', color: 'var(--wait)', tone: 'wait', text: 'text-wait', chip: 'border-wait/30 bg-wait/8 text-wait' },
  processing: { label: 'Processing', color: 'var(--run)', tone: 'run', text: 'text-run', chip: 'border-run/25 bg-run/8 text-run' },
};

/** "14:03:27": clock time for log-style lists. */
export function formatClock(date) {
  if (!date) return '—';
  return new Date(date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** "12 Dec, 14:03": short date + time for tables. */
export function formatShort(date) {
  if (!date) return '—';
  return new Date(date).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}

/** 1.2k, 34k, 1.1M for compact KPI figures. */
/** "1 event", "3 events": the number formatted, with the word in singular or plural. */
export function countOf(n, word, plural = `${word}s`) {
  return `${formatNumber(n)} ${n === 1 ? word : plural}`;
}

export function formatCompact(n) {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n ?? 0);
}

export function formatPercent(value, digits = 1) {
  if (value === null || value === undefined) return '—';
  return `${Number(value).toFixed(digits)}%`;
}

/** Colour class for an HTTP status code. */
export function httpStatusTone(code) {
  if (!code) return 'text-faint';
  if (code < 300) return 'text-ok';
  if (code < 500) return 'text-wait';
  return 'text-fail';
}
