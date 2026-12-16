import { cx } from '../common/ui.jsx';
import { STAGES } from './heroJourney.js';

/*
 * The hero's delivery receipt: one line appears for each journey stage the
 * sample webhook reaches, then the total. Lines not reached yet keep their
 * space, so the receipt never changes height (the hero is pinned, and a
 * growing receipt would make it jump).
 *
 * `onSelect(i)`, when given, makes printed lines clickable (jump to that step).
 * `note` is the fine print; `actions` sit below the tear line and are always usable.
 */
export function DeliveryReceipt({ stage = STAGES.length - 1, onSelect, note, actions, className }) {
  const done = stage >= STAGES.length - 1;

  return (
    <div className={cx('font-mono text-[12px]', className)}>
      <div>
        <div className="rounded-t-[6px] border border-b-0 border-line-strong bg-panel px-5 pt-5 pb-4 shadow-pop short:pt-4 short:pb-3">
          <div className="text-center">
            <div className="text-[11px] tracking-[0.2em] text-muted uppercase">Delivery receipt</div>
            <div className="mt-1 text-[15px] font-medium">payment.success</div>
            <div className="mt-0.5 text-[11px] text-faint">evt_u5jcnw5hxzvtdyve · 412 B</div>
          </div>

          <div className="my-3 border-t border-dashed border-line-strong short:my-2" />

          <ol className="space-y-1.5 short:space-y-1" aria-label="Delivery steps">
            {STAGES.map((s, i) => {
              const printed = i <= stage;
              const [label, value] = s.receipt;
              return (
                <li key={s.status} className="relative" aria-hidden={printed ? undefined : 'true'}>
                  <span
                    className={cx(
                      'flex items-baseline gap-2 transition-[opacity,transform] duration-300',
                      printed ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
                    )}
                  >
                    <span className="truncate">{label}</span>
                    <span className="min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-line-strong" />
                    <span className={cx('shrink-0 font-medium whitespace-nowrap', s.tone)}>{value}</span>
                  </span>
                  {printed && onSelect && (
                    <button
                      type="button"
                      onClick={() => onSelect(i)}
                      className="absolute -inset-x-1 inset-y-0 cursor-pointer rounded-[3px] hover:bg-fg/[0.05] focus-visible:outline-2 focus-visible:outline-accent"
                      aria-label={`Go to step ${i + 1}: ${s.status}`}
                    />
                  )}
                </li>
              );
            })}
          </ol>

          <div className="my-3 border-t border-dashed border-line-strong short:my-2" />

          <div className={cx('flex items-baseline justify-between transition-opacity duration-300', done ? 'opacity-100' : 'opacity-30')}>
            <span className="tracking-[0.12em] uppercase">Attempts kept</span>
            <span className="text-[15px] font-medium">#n = 2</span>
          </div>
          <div className="mt-0.5 text-right text-[11px] text-faint">never overwritten</div>

          {note && <p className="mt-4 font-sans text-[12.5px] leading-relaxed text-muted short:mt-3 short:leading-snug">{note}</p>}

          <div className="mt-4 flex items-center gap-2 text-[10.5px] text-faint short:mt-3" aria-hidden="true">
            <span className="flex-1 border-t border-dashed border-line-strong" />
            tear here
            <span className="flex-1 border-t border-dashed border-line-strong" />
          </div>

          <div className="mt-4 font-sans short:mt-3">{actions}</div>
        </div>
        {/* scalloped paper edge */}
        <div
          aria-hidden="true"
          className="h-2 bg-[radial-gradient(circle_at_6px_8px,transparent_5px,var(--panel)_5.5px)] bg-[length:12px_8px] bg-repeat-x"
        />
      </div>
    </div>
  );
}
