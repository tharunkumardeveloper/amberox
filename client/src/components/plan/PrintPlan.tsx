import type { ReactNode } from 'react';
import { allocatedTotal } from '../../lib/budget';
import { dueLabel, formatINR } from '../../lib/format';
import type { PlanResult } from '../../types';

/** A plain print table: headings plus one row of cells per item. */
function PrintTable<T>({
  head,
  rows,
  cells,
  rowKey,
}: {
  head: string[];
  rows: T[];
  cells: (row: T) => ReactNode[];
  rowKey: (row: T) => string;
}) {
  return (
    <table>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={rowKey(row)}>
            {cells(row).map((cell, i) => (
              <td key={head[i]}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Print-only rendering with every section expanded (used by window.print()). */
export function PrintPlan({ plan }: { plan: PlanResult }) {
  return (
    <div className="print-only print-plan">
      <h2>Schedule</h2>
      <PrintTable
        head={['Time', 'Activity', 'Owner']}
        rows={plan.schedule}
        rowKey={(s) => `${s.time_start}-${s.activity}`}
        cells={(s) => [`${s.time_start}–${s.time_end}`, s.activity, s.owner]}
      />
      <div className="print-section">
        <h2>
          Budget ({formatINR(allocatedTotal(plan.budget))} of {formatINR(plan.input.budget)})
        </h2>
        <PrintTable
          head={['Category', 'Amount', 'Notes']}
          rows={plan.budget}
          rowKey={(b) => b.category}
          cells={(b) => [b.category, formatINR(b.amount), b.notes]}
        />
      </div>
      <div className="print-section">
        <h2>Checklist</h2>
        <PrintTable
          head={['Done', 'Task', 'Due', 'Priority']}
          rows={plan.checklist}
          rowKey={(c) => c.task}
          cells={(c) => ['☐', c.task, dueLabel(c.due), c.priority]}
        />
        {plan.audit.length > 0 ? (
          <>
            <h2>Audit trail</h2>
            <ul>
              {plan.audit.map((a, i) => (
                <li key={`${a.code}-${i}`}>
                  [{a.status}] {a.issue}
                  {a.fix ? ` → ${a.fix}` : ''}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </div>
  );
}
