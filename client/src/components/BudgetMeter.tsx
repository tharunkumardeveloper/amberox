/*
 * How might we make overspending impossible to miss?
 * → A single bar of allocated vs total budget; anything over the limit turns
 *   into a rose overflow segment with the exact rupee gap written out.
 */
import { formatINR } from '../lib/format';

function meterStatus(over: number, reserve: number): string {
  if (over > 0) return `${formatINR(over)} over budget`;
  return reserve > 0 ? `${formatINR(reserve)} unallocated reserve` : 'fully allocated';
}

/** Horizontal meter of allocated budget against the total. */
export function BudgetMeter({ allocated, total }: { allocated: number; total: number }) {
  const over = allocated - total;
  const scale = Math.max(allocated, total) || 1;
  const fillPct = (Math.min(allocated, total) / scale) * 100;
  const overPct = over > 0 ? (over / scale) * 100 : 0;
  const reserve = total - allocated;
  const status = meterStatus(over, reserve);
  const label = `${formatINR(allocated)} of ${formatINR(total)} · ${status}`;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-stone-200">Budget used</span>
        <span className={over > 0 ? 'font-semibold text-rose-300' : 'text-stone-300'}>
          {over > 0 ? '✕ ' : ''}
          {label}
        </span>
      </div>
      <div
        className="flex h-3.5 w-full overflow-hidden rounded-full bg-stone-800"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={allocated}
        aria-valuetext={label}
        aria-label="Budget used"
      >
        <div
          className="h-full bg-linear-to-r from-amber-400 to-orange-500"
          style={{ width: `${fillPct}%` }}
        />
        {overPct > 0 ? (
          <div
            className="h-full bg-[repeating-linear-gradient(45deg,#fb7185_0_6px,#e11d48_6px_12px)]"
            style={{ width: `${overPct}%` }}
          />
        ) : null}
      </div>
    </div>
  );
}
