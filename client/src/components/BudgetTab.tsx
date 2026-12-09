/*
 * How might we make overspending impossible to miss?
 * → Meter (allocated vs total) + donut (where it goes) + table with per-guest
 *   cost for every line, so the numbers can be checked by hand.
 */
import { BudgetMeter } from './BudgetMeter';
import { DonutChart } from './DonutChart';
import { allocatedTotal } from '../lib/budget';
import { formatINR } from '../lib/format';
import type { BudgetItem } from '../types';

interface BudgetTabProps {
  items: BudgetItem[];
  total: number;
  guests: number;
}

/** Budget split visualisation and table. */
export function BudgetTab({ items, total, guests }: BudgetTabProps) {
  if (items.length === 0) {
    return <p className="py-10 text-center text-stone-400">No budget items were produced.</p>;
  }
  const allocated = allocatedTotal(items);
  const sorted = [...items].sort((a, b) => b.amount - a.amount);

  return (
    <div className="space-y-8">
      <BudgetMeter allocated={allocated} total={total} />
      <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">
        Costs are AI estimates for planning. Confirm prices with vendors before you book.
      </p>
      <DonutChart
        slices={items.map((i) => ({ label: i.category, value: i.amount }))}
        centerLabel={formatINR(allocated)}
      />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Budget line items</caption>
          <thead className="text-stone-400">
            <tr className="border-b border-stone-800">
              <th scope="col" className="py-2 pr-4 font-medium">
                Category
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                Amount
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                % of budget
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                Per guest
              </th>
              <th scope="col" className="py-2 font-medium">
                Notes
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((item) => (
              <tr key={item.category} className="border-b border-stone-800/60 align-top">
                <th scope="row" className="py-2 pr-4 font-medium text-stone-100">
                  {item.category}
                </th>
                <td className="py-2 pr-4 text-right tabular-nums text-stone-200">
                  {formatINR(item.amount)}
                </td>
                <td className="py-2 pr-4 text-right tabular-nums text-stone-400">
                  {total > 0 ? `${Math.round((item.amount / total) * 100)}%` : '–'}
                </td>
                <td className="py-2 pr-4 text-right tabular-nums text-stone-400">
                  {formatINR(item.amount / Math.max(1, guests))}
                </td>
                <td className="py-2 text-stone-400">{item.notes || '–'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="py-2 pr-4 text-stone-200">
                Total allocated
              </th>
              <td className="py-2 pr-4 text-right font-semibold tabular-nums text-stone-100">
                {formatINR(allocated)}
              </td>
              <td className="py-2 pr-4 text-right tabular-nums text-stone-400">
                {total > 0 ? `${Math.round((allocated / total) * 100)}%` : '–'}
              </td>
              <td className="py-2 pr-4 text-right tabular-nums text-stone-400">
                {formatINR(allocated / Math.max(1, guests))}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
