import { daysBetween, todayIso } from '../lib/time.js';
import type { EventInput } from '../schemas/input.js';
import type { Step } from '../schemas/plan.js';
import type { CheckName, CheckResult, Issue, PlanDraft } from '../types.js';
import { validateBudget } from './budget.js';
import { validateChecklist } from './checklist.js';
import { validateGraph } from './graph.js';
import { validatePerGuest } from './perGuest.js';
import { DEFAULT_WINDOW, validateSchedule } from './schedule.js';

export { budgetTotal, CONTINGENCY_MIN, isReserve, reserveTotal, validateBudget } from './budget.js';
export { essentialsFor, isOutdoor, LARGE_EVENT_GUESTS, validateChecklist } from './checklist.js';
export { validateGraph } from './graph.js';
export { PER_GUEST_LIMITS, validatePerGuest } from './perGuest.js';
export { DEFAULT_WINDOW, sortSchedule, validateSchedule } from './schedule.js';

export const CHECK_LABELS: Record<CheckName, string> = {
  graph: 'Task graph has no cycles',
  budget: 'Budget fits, with a reserve',
  schedule: 'Schedule has no clashes',
  perGuest: 'Per-guest costs are plausible',
  checklist: 'Checklist covers essentials',
};

/**
 * Runs the five deterministic checks. A check passes when it has no
 * error-severity issues; warnings are reported but never block "Verified".
 */
export function runAllChecks(
  draft: PlanDraft,
  { steps, input, today = todayIso() }: { steps: Step[]; input: EventInput; today?: string },
): CheckResult[] {
  const window = {
    start: input.startTime ?? DEFAULT_WINDOW.start,
    end: input.endTime ?? DEFAULT_WINDOW.end,
  };
  const byCheck: Record<CheckName, Issue[]> = {
    graph: validateGraph(steps).issues,
    budget: validateBudget(draft.budget, input.budget),
    schedule: validateSchedule(draft.schedule, window),
    perGuest: validatePerGuest(draft.budget, input.guests, input.budget),
    checklist: validateChecklist(draft.checklist, {
      eventType: input.eventType,
      daysUntilEvent: daysBetween(today, input.date),
      guests: input.guests,
      notes: input.notes,
    }),
  };
  return (Object.keys(byCheck) as CheckName[]).map((check) => ({
    check,
    label: CHECK_LABELS[check],
    passed: byCheck[check].every((i) => i.severity !== 'error'),
    issues: byCheck[check],
  }));
}

/** Flattens check results into the list of blocking (error) issues. */
export function blockingIssues(checks: CheckResult[]): Issue[] {
  return checks.flatMap((c) => c.issues.filter((i) => i.severity === 'error'));
}
