/*
 * How might we show what a re-plan changed?
 * → A compact before → after card: budget, guests, every budget line that
 *   moved, and checklist tasks added or dropped.
 */
import { diffPlans } from '../../lib/planDiff';
import { formatINR } from '../../lib/format';
import type { PlanResult } from '../../types';

const arrow = (before: string, after: string) =>
  before === after ? after : `${before} → ${after}`;

/** "Re-planned" summary comparing the previous plan with this one. */
export function ReplanDiff({ before, after }: { before: PlanResult; after: PlanResult }) {
  const diff = diffPlans(before, after);
  return (
    <section
      aria-label="What changed after re-planning"
      className="mb-2 rounded-xl border border-sky-400/30 bg-sky-400/5 p-3 text-sm"
    >
      <p className="font-semibold text-sky-100">
        Re-planned · budget {arrow(formatINR(diff.budget.before), formatINR(diff.budget.after))} ·
        guests {arrow(String(diff.guests.before), String(diff.guests.after))}
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-300">
        {diff.lines.slice(0, 6).map((line) => (
          <li key={line.category}>
            {line.category}: {formatINR(line.before)} → {formatINR(line.after)}{' '}
            <span className={line.after > line.before ? 'text-amber-300' : 'text-emerald-300'}>
              ({line.after > line.before ? '+' : '−'}
              {formatINR(Math.abs(line.after - line.before))})
            </span>
          </li>
        ))}
        <li>
          Checklist: +{diff.checklist.added.length} / −{diff.checklist.removed.length} tasks
        </li>
      </ul>
    </section>
  );
}
