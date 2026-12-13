import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CopyButton } from './CopyButton.jsx';
import { cx, SegmentedControl } from './ui.jsx';

/*
 * Read-only JSON viewer with two modes:
 *   Tree: collapsible objects/arrays with indent guides
 *   Raw:  pretty-printed text with line numbers and syntax colouring
 *
 * Security note: webhook payloads are untrusted input. Every value is rendered
 * as a React text node (never dangerouslySetInnerHTML), so React escapes it and
 * a payload like "<img onerror=...>" is displayed as text, not executed.
 */
export function JsonViewer({ data, title, meta, maxHeight = 'max-h-[30rem]', defaultExpandDepth = 3, bare = false }) {
  const [mode, setMode] = useState('tree');
  // Changing the key remounts the tree, which is how "expand all / collapse all" resets every node.
  const [expandDepth, setExpandDepth] = useState(defaultExpandDepth);
  const [treeKey, setTreeKey] = useState(0);
  const raw = JSON.stringify(data, null, 2) ?? 'null';
  const lineCount = raw.split('\n').length;

  const setAll = (depth) => {
    setExpandDepth(depth);
    setTreeKey((k) => k + 1);
  };

  return (
    <div className={cx('overflow-hidden', !bare && 'rounded-[8px] border border-line')}>
      <div className="flex items-center justify-between gap-2 border-b border-line bg-subtle/60 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="eyebrow truncate">{title ?? 'JSON'}</span>
          {meta && <span className="font-mono text-[10.5px] text-faint">{meta}</span>}
        </div>
        <div className="flex items-center gap-1">
          {mode === 'tree' && (
            <>
              <IconBtn label="Expand all" onClick={() => setAll(99)}><ChevronsUpDown className="size-3.5" /></IconBtn>
              <IconBtn label="Collapse all" onClick={() => setAll(1)}><ChevronsDownUp className="size-3.5" /></IconBtn>
            </>
          )}
          <SegmentedControl
            size="sm"
            ariaLabel="JSON view mode"
            value={mode}
            onChange={setMode}
            options={[{ value: 'tree', label: 'Tree' }, { value: 'raw', label: 'Raw' }]}
          />
          <CopyButton value={raw} label="Copy JSON" />
        </div>
      </div>
      <div className={cx('overflow-auto bg-sunken', maxHeight)}>
        {mode === 'tree' ? (
          <pre className="px-3 py-2.5 pl-6 font-mono text-[12.5px] leading-[1.7]">
            <JsonNode key={treeKey} value={data} depth={0} expandDepth={expandDepth} isLast />
          </pre>
        ) : (
          <RawJson text={raw} lineCount={lineCount} />
        )}
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, children }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className="grid size-6 cursor-pointer place-items-center rounded-[5px] text-faint hover:bg-panel hover:text-fg">
      {children}
    </button>
  );
}

const PUNCT = 'text-faint';

function JsonNode({ name, value, depth, expandDepth, isLast }) {
  const [open, setOpen] = useState(depth < expandDepth);
  const comma = isLast ? '' : <span className={PUNCT}>,</span>;
  const key = name !== undefined && (
    <>
      <span className="text-fg">&quot;{name}&quot;</span>
      <span className={PUNCT}>: </span>
    </>
  );
  const nested = depth > 0 ? 'ml-[7px] border-l border-line pl-4' : '';

  if (value !== null && typeof value === 'object') {
    const isArray = Array.isArray(value);
    const entries = isArray ? value.map((v, i) => [i, v]) : Object.entries(value);
    const [openBracket, closeBracket] = isArray ? ['[', ']'] : ['{', '}'];

    if (entries.length === 0) {
      return <div className={nested}>{key}<span className={PUNCT}>{openBracket}{closeBracket}</span>{comma}</div>;
    }
    return (
      <div className={nested}>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="-ml-[18px] inline-flex w-[18px] cursor-pointer justify-center align-middle text-faint hover:text-fg"
          aria-label={open ? 'Collapse' : 'Expand'}
        >
          {open ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
        </button>
        {key}
        <span className={PUNCT}>{openBracket}</span>
        {open ? (
          <>
            {entries.map(([k, v], i) => (
              <JsonNode key={k} name={isArray ? undefined : k} value={v} depth={depth + 1} expandDepth={expandDepth} isLast={i === entries.length - 1} />
            ))}
            <span className={PUNCT}>{closeBracket}</span>
            {comma}
          </>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className="cursor-pointer rounded-[3px] px-1 text-faint hover:bg-panel hover:text-fg">
            {`${entries.length} ${isArray ? 'items' : 'keys'}`}
            <span className="ml-1">{closeBracket}</span>
            {comma}
          </button>
        )}
      </div>
    );
  }

  return <div className={cx(nested, 'break-all')}>{key}<Primitive value={value} />{comma}</div>;
}

function Primitive({ value }) {
  if (typeof value === 'string') return <span className="text-ok">&quot;{value}&quot;</span>;
  if (typeof value === 'number') return <span className="text-accent">{value}</span>;
  if (typeof value === 'boolean') return <span className="text-run">{String(value)}</span>;
  return <span className="text-faint italic">null</span>;
}

// Splits one pretty-printed JSON line into coloured tokens (keys, strings, numbers, literals).
const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false)\b|\b(null)\b/g;

function tokenize(line) {
  const parts = [];
  let last = 0;
  for (const match of line.matchAll(TOKEN)) {
    if (match.index > last) parts.push([PUNCT, line.slice(last, match.index)]);
    const [, str, colon, num, bool, nul] = match;
    if (str && colon) parts.push(['text-fg', str], [PUNCT, colon]);
    else if (str) parts.push(['text-ok', str]);
    else if (num) parts.push(['text-accent', num]);
    else if (bool) parts.push(['text-run', bool]);
    else if (nul) parts.push(['text-faint italic', nul]);
    last = match.index + match[0].length;
  }
  if (last < line.length) parts.push([PUNCT, line.slice(last)]);
  return parts;
}

function RawJson({ text, lineCount }) {
  const lines = useMemo(() => text.split('\n').map(tokenize), [text]);
  const gutter = String(lineCount).length;
  return (
    <pre className="py-2.5 font-mono text-[12.5px] leading-[1.7]">
      {lines.map((parts, i) => (
        <div key={i} className="flex hover:bg-panel/70">
          <span className="sticky left-0 shrink-0 bg-sunken pr-3 pl-3 text-right text-faint/70 select-none" style={{ width: `${gutter + 3}ch` }}>
            {i + 1}
          </span>
          <span className="pr-4 whitespace-pre">
            {parts.map(([cls, chunk], j) => <span key={j} className={cls}>{chunk}</span>)}
          </span>
        </div>
      ))}
    </pre>
  );
}

/** Two-column table for HTTP headers. Redacted credentials are visibly marked. */
export function HeadersTable({ headers }) {
  const entries = Object.entries(headers ?? {}).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return <p className="text-sm text-muted">No headers captured.</p>;
  return (
    <div className="overflow-hidden rounded-[8px] border border-line">
      <table className="w-full text-left font-mono text-[12px]">
        <thead className="bg-subtle/60">
          <tr className="border-b border-line">
            <th className="eyebrow w-[38%] px-3 py-2 font-medium">Header</th>
            <th className="eyebrow px-3 py-2 font-medium">Value</th>
          </tr>
        </thead>
        <tbody className="bg-sunken">
          {entries.map(([name, value]) => (
            <tr key={name} className="border-b border-line/70 last:border-0">
              <td className="px-3 py-2 align-top text-muted">{name}</td>
              <td className={cx('px-3 py-2 break-all', value === '[REDACTED]' ? 'text-wait italic' : 'text-fg')}>{String(value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
