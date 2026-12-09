/*
 * How might we make forgotten items unlikely, and get tasks to the people doing them?
 * → Group tasks by when they are due, make each one tickable (remembered in
 *   this browser), let the organiser assign it to a person, and send each
 *   person their own list on WhatsApp in one tap.
 */
import { useMemo } from 'react';
import { useStoredState } from '../hooks/useStoredState';
import { dueDays, dueLabel, hashString } from '../lib/format';
import { buildTaskMessage, tasksByPerson, whatsappLink, type Assignments } from '../lib/whatsapp';
import type { ChecklistItem, EventInput, Priority } from '../types';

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

interface TaskRowProps {
  item: ChecklistItem;
  checked: boolean;
  person: string;
  onToggle: () => void;
  onAssign: (person: string) => void;
}

function TaskRow({ item, checked, person, onToggle, onAssign }: TaskRowProps) {
  const id = `task-${hashString(item.task)}`;
  return (
    <li className="flex items-start gap-3 rounded-lg p-1.5 hover:bg-stone-800/40">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        className="mt-0.5 h-4.5 w-4.5 shrink-0 cursor-pointer accent-emerald-400"
      />
      <div className="min-w-0 flex-1 text-sm">
        <label
          htmlFor={id}
          className={`cursor-pointer ${checked ? 'text-stone-400 line-through' : 'text-stone-100'}`}
        >
          {item.task}
        </label>
        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-stone-400">
          {dueLabel(item.due)}
          <span
            className={`rounded-full border px-1.5 py-px capitalize ${PRIORITY_CLASS[item.priority]}`}
          >
            {item.priority}
          </span>
          <input
            aria-label={`Assign "${item.task}" to`}
            list="checklist-people"
            value={person}
            onChange={(e) => onAssign(e.target.value)}
            placeholder="Assign to…"
            maxLength={40}
            className="w-28 rounded-md border border-stone-700 bg-stone-950 px-1.5 py-0.5 text-xs text-stone-100 placeholder:text-stone-500"
          />
        </span>
      </div>
    </li>
  );
}

function SharePanel({
  items,
  assignments,
  input,
}: {
  items: ChecklistItem[];
  assignments: Assignments;
  input: EventInput;
}) {
  const byPerson = tasksByPerson(items, assignments);
  if (byPerson.size === 0) {
    return (
      <p className="text-xs text-stone-400">
        Assign tasks to people, then send each person their list on WhatsApp.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-stone-400">Send on WhatsApp:</span>
      {[...byPerson].map(([person, tasks]) => (
        <a
          key={person}
          href={whatsappLink(buildTaskMessage(person, tasks, input))}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-ghost min-h-9 px-2.5 py-1 text-xs"
        >
          {person} ({tasks.length})<span className="sr-only"> (opens WhatsApp)</span>
        </a>
      ))}
    </div>
  );
}

function Progress({ done, total }: { done: number; total: number }) {
  const pct = Math.round((done / total) * 100);
  return (
    <div>
      <div className="mb-2 flex justify-between text-sm">
        <span className="font-medium text-stone-200">Progress</span>
        <span className="tabular-nums text-stone-300" aria-live="polite">
          {done} of {total} done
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
  );
}

interface ChecklistTabProps {
  items: ChecklistItem[];
  planKey: string;
  input: EventInput;
}

/** Tickable, assignable checklist grouped by due date, saved in this browser. */
export function ChecklistTab({ items, planKey, input }: ChecklistTabProps) {
  const hash = useMemo(() => hashString(planKey), [planKey]);
  const [ticks, setTicks] = useStoredState<string[]>(`amberox:ticks:${hash}`, []);
  const [assignments, setAssignments] = useStoredState<Assignments>(`amberox:assign:${hash}`, {});
  if (items.length === 0) {
    return <p className="py-10 text-center text-stone-400">No checklist items were produced.</p>;
  }
  const ticked = new Set(ticks);
  const sorted = [...items].sort((a, b) => dueDays(b.due) - dueDays(a.due));
  const toggle = (task: string) =>
    setTicks((prev) => (prev.includes(task) ? prev.filter((t) => t !== task) : [...prev, task]));
  const assign = (task: string, person: string) =>
    setAssignments((prev) => ({ ...prev, [task]: person }));
  const people = [
    ...new Set(
      Object.values(assignments)
        .map((p) => p.trim())
        .filter(Boolean),
    ),
  ];

  return (
    <div className="space-y-4">
      <Progress done={items.filter((i) => ticked.has(i.task)).length} total={items.length} />
      <SharePanel items={items} assignments={assignments} input={input} />
      <datalist id="checklist-people">
        {people.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <div className="grid gap-4 xl:grid-cols-2">
        {BUCKETS.map((bucket) => {
          const group = sorted.filter((i) => bucket.test(dueDays(i.due)));
          if (group.length === 0) return null;
          return (
            <fieldset key={bucket.label} className="rounded-xl border border-stone-800 p-3">
              <legend className="px-1 text-sm font-semibold text-amber-300">
                {bucket.label} <span className="font-normal text-stone-400">({group.length})</span>
              </legend>
              <ul className="space-y-1">
                {group.map((item) => (
                  <TaskRow
                    key={item.task}
                    item={item}
                    checked={ticked.has(item.task)}
                    person={assignments[item.task] ?? ''}
                    onToggle={() => toggle(item.task)}
                    onAssign={(person) => assign(item.task, person)}
                  />
                ))}
              </ul>
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}
