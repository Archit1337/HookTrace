import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatNumber } from '../../utils/format.js';
import { Button, Select } from './ui.jsx';

/** Page footer: "1–20 of 248", page size picker and previous/next. */
export function Pagination({ pagination, onPageChange, onLimitChange, limits = [20, 50, 100] }) {
  if (!pagination) return null;
  const { page, limit, total, totalPages } = pagination;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[12.5px] text-muted">
      <span className="font-mono text-[12px]">
        <span className="text-fg">{formatNumber(from)}–{formatNumber(to)}</span> of {formatNumber(total)}
      </span>
      <div className="flex items-center gap-3">
        {onLimitChange && (
          <label className="hidden items-center gap-2 sm:flex">
            <span>Rows</span>
            <Select value={limit} onChange={(e) => onLimitChange(Number(e.target.value))} className="h-7 w-[72px] text-[12px]" aria-label="Rows per page">
              {limits.map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </label>
        )}
        <div className="flex items-center gap-1">
          <Button size="icon-sm" variant="secondary" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page">
            <ChevronLeft className="size-3.5" />
          </Button>
          <span className="min-w-[56px] text-center font-mono text-[12px]">{page} / {totalPages}</span>
          <Button size="icon-sm" variant="secondary" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} aria-label="Next page">
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
