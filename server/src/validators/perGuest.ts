import { inr } from '../lib/format.js';
import type { BudgetItem } from '../schemas/plan.js';
import type { Issue } from '../types.js';

/**
 * Plausible per-guest spend in INR. Food below the minimum means guests go
 * hungry; above the maximum (or venue above its cap) usually means the model
 * misplaced a zero.
 */
export const PER_GUEST_LIMITS = {
  foodMin: 40,
  foodMax: 3000,
  venueMax: 2500,
} as const;

const FOOD_RE =
  /food|cater|meal|lunch|dinner|breakfast|snack|refresh|beverage|drink|cake|buffet|tea|coffee/i;
const VENUE_RE = /venue|hall|auditorium|banquet|space rental|location|ground rent/i;

const issue = (code: string, message: string, severity: Issue['severity'] = 'error'): Issue => ({
  code,
  check: 'perGuest',
  section: 'budget',
  severity,
  message,
});

const sumWhere = (items: BudgetItem[], re: RegExp) =>
  items.filter((i) => re.test(i.category)).reduce((s, i) => s + i.amount, 0);

/**
 * Checks food and venue spend per guest against plausible ranges. If the total
 * budget itself is too small to feed everyone, the issue is a warning (the user
 * must decide) rather than an error Workhorse is asked to fix.
 */
export function validatePerGuest(
  items: BudgetItem[],
  guests: number,
  totalBudget: number,
): Issue[] {
  const issues: Issue[] = [];
  const food = sumWhere(items, FOOD_RE);
  const venue = sumWhere(items, VENUE_RE);
  const foodPerGuest = food / guests;
  const venuePerGuest = venue / guests;
  const budgetPerGuest = totalBudget / guests;

  if (food === 0) {
    issues.push(
      issue('perGuest.no_food', 'No food or refreshments line in the budget.', 'warning'),
    );
  } else if (foodPerGuest < PER_GUEST_LIMITS.foodMin) {
    const infeasible = budgetPerGuest < PER_GUEST_LIMITS.foodMin * 1.5;
    issues.push(
      issue(
        'perGuest.food_too_low',
        infeasible
          ? `The whole budget is only ${inr(budgetPerGuest)} per guest, so food at ${inr(foodPerGuest)}/guest is unavoidable; consider sponsors, potluck or a higher budget.`
          : `Food is ${inr(foodPerGuest)} per guest, below the plausible minimum of ${inr(PER_GUEST_LIMITS.foodMin)}.`,
        infeasible ? 'warning' : 'error',
      ),
    );
  } else if (foodPerGuest > PER_GUEST_LIMITS.foodMax) {
    issues.push(
      issue(
        'perGuest.food_too_high',
        `Food is ${inr(foodPerGuest)} per guest, above the plausible maximum of ${inr(PER_GUEST_LIMITS.foodMax)}.`,
      ),
    );
  }

  if (venuePerGuest > PER_GUEST_LIMITS.venueMax) {
    issues.push(
      issue(
        'perGuest.venue_too_high',
        `Venue is ${inr(venuePerGuest)} per guest, above the plausible maximum of ${inr(PER_GUEST_LIMITS.venueMax)}.`,
      ),
    );
  }
  return issues;
}
