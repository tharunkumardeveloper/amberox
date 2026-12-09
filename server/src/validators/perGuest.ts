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

/** Food spend per guest: missing, implausibly low (warning if the budget can't do better) or high. */
function foodIssue(food: number, guests: number, totalBudget: number): Issue | null {
  const perGuest = food / guests;
  const { foodMin, foodMax } = PER_GUEST_LIMITS;
  if (food === 0)
    return issue('perGuest.no_food', 'No food or refreshments line in the budget.', 'warning');
  if (perGuest > foodMax) {
    return issue(
      'perGuest.food_too_high',
      `Food is ${inr(perGuest)} per guest, above the plausible maximum of ${inr(foodMax)}.`,
    );
  }
  if (perGuest >= foodMin) return null;
  const budgetPerGuest = totalBudget / guests;
  if (budgetPerGuest < foodMin * 1.5) {
    const message = `The whole budget is only ${inr(budgetPerGuest)} per guest, so food at ${inr(perGuest)}/guest is unavoidable; consider sponsors, potluck or a higher budget.`;
    return issue('perGuest.food_too_low', message, 'warning');
  }
  return issue(
    'perGuest.food_too_low',
    `Food is ${inr(perGuest)} per guest, below the plausible minimum of ${inr(foodMin)}.`,
  );
}

function venueIssue(venue: number, guests: number): Issue | null {
  const perGuest = venue / guests;
  if (perGuest <= PER_GUEST_LIMITS.venueMax) return null;
  const max = inr(PER_GUEST_LIMITS.venueMax);
  return issue(
    'perGuest.venue_too_high',
    `Venue is ${inr(perGuest)} per guest, above the plausible maximum of ${max}.`,
  );
}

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
  const found = [
    foodIssue(sumWhere(items, FOOD_RE), guests, totalBudget),
    venueIssue(sumWhere(items, VENUE_RE), guests),
  ];
  return found.filter((i): i is Issue => i !== null);
}
