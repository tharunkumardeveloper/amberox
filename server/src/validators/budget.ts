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

/** Sum of all budget line items. */
export function budgetTotal(items: BudgetItem[]): number {
  return items.reduce((sum, item) => sum + item.amount, 0);
}

/**
 * Checks the budget split: every line must be positive, and the lines must add
 * up to no more than the user's total. Over-budget issues state the exact gap
 * so Workhorse knows precisely how much to cut.
 */
export function validateBudget(items: BudgetItem[], totalBudget: number): Issue[] {
  if (items.length === 0) return [issue('budget.empty', 'The budget has no line items.')];

  const issues: Issue[] = [];
  for (const item of items) {
    if (!(item.amount > 0)) {
      issues.push(
        issue(
          'budget.non_positive',
          `"${item.category}" has an invalid amount (${inr(item.amount)}); every line must be above ₹0.`,
        ),
      );
    }
  }

  const seen = new Set<string>();
  for (const item of items) {
    const key = item.category.trim().toLowerCase();
    if (seen.has(key)) {
      issues.push(
        issue('budget.duplicate_category', `"${item.category}" appears twice.`, 'warning'),
      );
    }
    seen.add(key);
  }

  const sum = budgetTotal(items);
  if (sum > totalBudget) {
    issues.push(
      issue(
        'budget.over_total',
        `Line items add up to ${inr(sum)}, which is ${inr(sum - totalBudget)} over the ${inr(totalBudget)} budget.`,
      ),
    );
  } else if (sum < totalBudget * UNDERSPEND_WARNING_RATIO) {
    issues.push(
      issue(
        'budget.underused',
        `Only ${inr(sum)} of ${inr(totalBudget)} is allocated; ${inr(totalBudget - sum)} is unassigned.`,
        'warning',
      ),
    );
  }
  return issues;
}
