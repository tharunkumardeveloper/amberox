import type { BudgetItem } from '../types';

export interface DonutSlice {
  label: string;
  value: number;
}

/** Categorical palette tuned for contrast on the dark background. */
export const PALETTE = [
  '#f59e0b',
  '#38bdf8',
  '#fb7185',
  '#34d399',
  '#a78bfa',
  '#f97316',
  '#facc15',
  '#2dd4bf',
  '#a8a29e',
];

/** Groups slices beyond the top `max - 1` into "Other". */
export function topSlices(slices: DonutSlice[], max = 8): DonutSlice[] {
  const sorted = [...slices].filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  if (sorted.length <= max) return sorted;
  const head = sorted.slice(0, max - 1);
  const rest = sorted.slice(max - 1).reduce((sum, s) => sum + s.value, 0);
  return [...head, { label: 'Other', value: rest }];
}

/** Sum of all budget line items. */
export function allocatedTotal(items: BudgetItem[]): number {
  return items.reduce((sum, item) => sum + item.amount, 0);
}
