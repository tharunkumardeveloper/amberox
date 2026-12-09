/*
 * How might we make forgotten items unlikely?
 * → Group tasks by when they are due (weeks before → event day), make each
 *   one tickable with a real checkbox, remember ticks in this browser, and
 *   show progress so the remaining work is obvious.
 */
import { useEffect, useMemo, useState } from 'react';
import { dueDays, dueLabel, hashString } from '../lib/format';
import type { ChecklistItem, Priority } from '../types';

const BUCKETS = [
  { label: '4+ weeks before', test: (d: number) => d >= 28 },
  { label: '1–4 weeks before', test: (d: number) => d >= 7 && d < 28 },
  { label: 'Final week', test: (d: number) => d >= 1 && d < 7 },
  { label: 'Event day', test: (d: number) => d === 0 },
] as const;

const PRIORITY_CLASS: Record<Priority, string> = {
  high: 'border-rose-400/50 text-rose-300',
  medium: 'border-amber-400/50 text-amber-300',
  low: 'border-stone-600 text-stone-300',
};

function loadTicks(key: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

/** Tickable checklist grouped by due date, with progress saved locally. */
export function ChecklistTab({ items, planKey }: { items: ChecklistItem[]; planKey: string }) {
  const storageKey = useMemo(() => `amberox:ticks:${hashString(planKey)}`, [planKey]);
  const [ticked, setTicked] = useState<Set<string>>(() => loadTicks(storageKey));

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify([...ticked]));
  }, [storageKey, ticked]);

  if (items.length === 0) {
    return <p className="py-10 text-center text-stone-400">No checklist items were produced.</p>;
  }

  const sorted = [...items].sort((a, b) => dueDays(b.due) - dueDays(a.due));
  const done = items.filter((i) => ticked.has(i.task)).length;
  const pct = Math.round((done / items.length) * 100);

  const toggle = (task: string) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(task)) next.delete(task);
      else next.add(task);
      return next;
    });

  return (
    <div>
      <div className="mb-6">
        <div className="mb-2 flex justify-between text-sm">
          <span className="font-medium text-stone-200">Progress</span>
          <span className="tabular-nums text-stone-300" aria-live="polite">
            {done} of {items.length} done
          </span>
        </div>
        <div
          className="h-2.5 overflow-hidden rounded-full bg-stone-800"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label="Checklist progress"
        >
          <div
            className="h-full bg-linear-to-r from-emerald-400 to-teal-400 transition-[width]"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {BUCKETS.map((bucket) => {
          const group = sorted.filter((i) => bucket.test(dueDays(i.due)));
          if (group.length === 0) return null;
          return (
            <fieldset key={bucket.label} className="rounded-xl border border-stone-800 p-4">
              <legend className="px-1 text-sm font-semibold text-amber-300">
                {bucket.label} <span className="font-normal text-stone-400">({group.length})</span>
              </legend>
              <ul className="space-y-1">
                {group.map((item) => {
                  const id = `task-${hashString(item.task)}`;
                  const checked = ticked.has(item.task);
                  return (
                    <li
                      key={item.task}
                      className="flex items-start gap-3 rounded-lg p-1.5 hover:bg-stone-800/40"
                    >
                      <input
                        id={id}
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(item.task)}
                        className="mt-0.5 h-4.5 w-4.5 shrink-0 cursor-pointer accent-emerald-400"
                      />
                      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer text-sm">
                        <span
                          className={checked ? 'text-stone-400 line-through' : 'text-stone-100'}
                        >
                          {item.task}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-stone-400">
                          {dueLabel(item.due)}
                          <span
                            className={`rounded-full border px-1.5 py-px capitalize ${PRIORITY_CLASS[item.priority]}`}
                          >
                            {item.priority}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}
