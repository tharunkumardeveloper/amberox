import { inr } from '../lib/format.js';
import type { BudgetItem } from '../schemas/plan.js';
import type { Issue } from '../types.js';

const issue = (code: string, message: string, severity: Issue['severity'] = 'error'): Issue => ({
  code,
  check: 'budget',
  section: 'budget',
  severity,
  message,
});

/** Share of the budget that may stay unallocated before we warn. */
const UNDERSPEND_WARNING_RATIO = 0.5;

/** Minimum contingency reserve (blocking) and the recommended level (warning). */
export const CONTINGENCY_MIN = { required: 0.05, recommended: 0.08 };

const RESERVE_RE = /contingenc|buffer|reserve|emergenc/i;

/** Sum of all budget line items. */
export function budgetTotal(items: BudgetItem[]): number {
  return items.reduce((sum, item) => sum + item.amount, 0);
}

/** True for a contingency / buffer / reserve line. */
export function isReserve(item: BudgetItem): boolean {
  return RESERVE_RE.test(item.category);
}

/** Money kept back for surprises: reserve lines plus anything left unallocated. */
export function reserveTotal(items: BudgetItem[], totalBudget: number): number {
  const lines = budgetTotal(items.filter(isReserve));
  return lines + Math.max(0, totalBudget - budgetTotal(items));
}

/** Contingency rule: at least 5% kept back (blocking), 8% recommended (warning). */
function contingencyIssues(items: BudgetItem[], totalBudget: number): Issue[] {
  const reserve = reserveTotal(items, totalBudget);
  const share = reserve / totalBudget;
  if (share >= CONTINGENCY_MIN.recommended) return [];
  const pct = Math.round(share * 1000) / 10;
  if (share < CONTINGENCY_MIN.required) {
    return [
      issue(
        'budget.no_contingency',
        `Only ${inr(reserve)} (${pct}%) is kept back for surprises; add a contingency line of at least ${CONTINGENCY_MIN.required * 100}% (${inr(Math.ceil(totalBudget * CONTINGENCY_MIN.required))}).`,
      ),
    ];
  }
  return [
    issue(
      'budget.low_contingency',
      `Contingency is ${pct}%; ${CONTINGENCY_MIN.recommended * 100}% is safer for price changes.`,
      'warning',
    ),
  ];
}

function nonPositive(items: BudgetItem[]): Issue[] {
  return items
    .filter((item) => !Number.isFinite(item.amount) || item.amount <= 0)
    .map((item) =>
      issue(
        'budget.non_positive',
        `"${item.category}" has an invalid amount (${inr(item.amount)}); every line must be above ₹0.`,
      ),
    );
}

function duplicates(items: BudgetItem[]): Issue[] {
  const seen = new Set<string>();
  const issues: Issue[] = [];
  for (const item of items) {
    const key = item.category.trim().toLowerCase();
    if (seen.has(key)) {
      issues.push(
        issue('budget.duplicate_category', `"${item.category}" appears twice.`, 'warning'),
      );
    }
    seen.add(key);
  }
  return issues;
}

function totalIssues(items: BudgetItem[], totalBudget: number): Issue[] {
  const sum = budgetTotal(items);
  if (sum > totalBudget) {
    return [
      issue(
        'budget.over_total',
        `Line items add up to ${inr(sum)}, which is ${inr(sum - totalBudget)} over the ${inr(totalBudget)} budget.`,
      ),
    ];
  }
  if (sum < totalBudget * UNDERSPEND_WARNING_RATIO) {
    return [
      issue(
        'budget.underused',
        `Only ${inr(sum)} of ${inr(totalBudget)} is allocated; ${inr(totalBudget - sum)} is unassigned.`,
        'warning',
      ),
    ];
  }
  return contingencyIssues(items, totalBudget);
}

/**
 * Checks the budget split: every line must be positive, the lines must add up
 * to no more than the user's total, and at least 5% must be kept back as a
 * contingency. Over-budget issues state the exact gap so Workhorse knows
 * precisely how much to cut.
 */
export function validateBudget(items: BudgetItem[], totalBudget: number): Issue[] {
  if (items.length === 0) return [issue('budget.empty', 'The budget has no line items.')];
  return [...nonPositive(items), ...duplicates(items), ...totalIssues(items, totalBudget)];
}
