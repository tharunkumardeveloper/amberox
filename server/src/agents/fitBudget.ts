import { inr } from '../lib/format.js';
import type { PlanDraft } from '../types.js';
import { budgetTotal, CONTINGENCY_MIN, isReserve, reserveTotal } from '../validators/index.js';

/** Trims reserve lines, but never below the required contingency share. Returns what is still over. */
function trimReserve(draft: PlanDraft, limit: number, changes: string[]): number {
  let excess = budgetTotal(draft.budget) - limit;
  let room = reserveTotal(draft.budget, limit) - Math.ceil(limit * CONTINGENCY_MIN.required);
  for (const line of draft.budget.filter(isReserve)) {
    const cut = Math.min(excess, line.amount - 1, Math.max(0, room));
    if (cut <= 0) continue;
    line.amount -= cut;
    excess -= cut;
    room -= cut;
    changes.push(`trimmed ${line.category} by ${inr(cut)}`);
  }
  return excess;
}

/** Scales every non-reserve line down so reserve + the rest fit the limit. */
function scaleOthers(draft: PlanDraft, limit: number, changes: string[]) {
  const others = draft.budget.filter((l) => !isReserve(l));
  const target = limit - budgetTotal(draft.budget.filter(isReserve));
  const factor = Math.max(0, target) / Math.max(1, budgetTotal(others));
  for (const line of others) line.amount = Math.max(1, Math.floor(line.amount * factor));
  changes.push(`scaled the other lines by ${Math.round(factor * 1000) / 10}%`);
}

/**
 * Deterministically brings the budget within the limit: trims reserve lines
 * (contingency, buffer) down to the required 5% first, then scales the other
 * lines down proportionally. Returns a human-readable description of the change.
 */
export function fitBudget(draft: PlanDraft, limit: number): string {
  const changes: string[] = [];
  if (trimReserve(draft, limit, changes) > 0) scaleOthers(draft, limit, changes);
  const now = inr(budgetTotal(draft.budget));
  return `${changes.join(', then ')} so the plan fits the ${inr(limit)} budget (now ${now}).`;
}
