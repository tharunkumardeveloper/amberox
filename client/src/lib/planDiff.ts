import type { BudgetItem, PlanResult } from '../types';

export interface LineChange {
  category: string;
  before: number;
  after: number;
}

/** What changed between two plans for the same event (the "what-if" re-plan). */
export interface PlanDiff {
  budget: { before: number; after: number };
  guests: { before: number; after: number };
  lines: LineChange[];
  schedule: { before: number; after: number };
  checklist: { added: string[]; removed: string[] };
}

const key = (category: string) => category.trim().toLowerCase();

function lineChanges(before: BudgetItem[], after: BudgetItem[]): LineChange[] {
  const old = new Map(before.map((b) => [key(b.category), b]));
  const changes: LineChange[] = after.map((a) => ({
    category: a.category,
    before: old.get(key(a.category))?.amount ?? 0,
    after: a.amount,
  }));
  const kept = new Set(after.map((a) => key(a.category)));
  for (const b of before.filter((x) => !kept.has(key(x.category)))) {
    changes.push({ category: b.category, before: b.amount, after: 0 });
  }
  return changes.filter((c) => c.before !== c.after);
}

/** Compares a re-planned result with the previous plan, line by line. */
export function diffPlans(before: PlanResult, after: PlanResult): PlanDiff {
  const oldTasks = new Set(before.checklist.map((c) => c.task));
  const newTasks = new Set(after.checklist.map((c) => c.task));
  return {
    budget: { before: before.input.budget, after: after.input.budget },
    guests: { before: before.input.guests, after: after.input.guests },
    lines: lineChanges(before.budget, after.budget),
    schedule: { before: before.schedule.length, after: after.schedule.length },
    checklist: {
      added: [...newTasks].filter((t) => !oldTasks.has(t)),
      removed: [...oldTasks].filter((t) => !newTasks.has(t)),
    },
  };
}

/** Scales a number by a percentage and rounds it to a tidy step. */
export function scaleBy(value: number, percent: number, step = 1): number {
  return Math.max(step, Math.round((value * (100 + percent)) / 100 / step) * step);
}
