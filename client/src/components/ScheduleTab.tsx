/*
 * How might we make clashing timings visible at a glance?
 * → A day timeline where every slot is a block sized by its duration; any
 *   overlap is outlined in rose and labelled. A table view gives the same
 *   data in an accessible, copyable form.
 */
import { useState } from 'react';
import { toMinutes } from '../lib/format';
import type { ScheduleItem } from '../types';

const PX_PER_MIN = 1.1;

/** Indices of slots that overlap the previous slot (after sorting by start). */
function overlapping(items: ScheduleItem[]): Set<number> {
  const result = new Set<number>();
  for (let i = 1; i < items.length; i++) {
    if (toMinutes(items[i].time_start) < toMinutes(items[i - 1].time_end)) {
      result.add(i);
      result.add(i - 1);
    }
  }
  return result;
}

interface SlotView {
  sorted: ScheduleItem[];
  clashes: Set<number>;
}

/** Day timeline: hour lines plus one block per slot, sized by duration. */
function Timeline({ sorted, clashes }: SlotView) {
  const dayStart = Math.floor(toMinutes(sorted[0].time_start) / 60) * 60;
  const dayEnd = Math.ceil(Math.max(...sorted.map((s) => toMinutes(s.time_end))) / 60) * 60;
  const hours = Array.from({ length: (dayEnd - dayStart) / 60 + 1 }, (_, i) => dayStart + i * 60);
  return (
    <div
      className="relative overflow-hidden rounded-xl border border-stone-800 bg-stone-950/50"
      style={{ height: (dayEnd - dayStart) * PX_PER_MIN + 24 }}
    >
      {hours.map((h) => (
        <div
          key={h}
          className="absolute left-0 right-0 flex items-start border-t border-stone-800/80"
          style={{ top: (h - dayStart) * PX_PER_MIN + 12 }}
          aria-hidden="true"
        >
          <span className="-mt-2.5 w-14 bg-stone-950/50 pl-2 text-[11px] tabular-nums text-stone-400">
            {String(Math.floor(h / 60) % 24).padStart(2, '0')}:00
          </span>
        </div>
      ))}
      <ol aria-label="Schedule timeline">
        {sorted.map((slot, i) => (
          <TimelineSlot
            key={`${slot.time_start}-${slot.activity}`}
            slot={slot}
            dayStart={dayStart}
            clash={clashes.has(i)}
          />
        ))}
      </ol>
    </div>
  );
}

function TimelineSlot({
  slot,
  dayStart,
  clash,
}: {
  slot: ScheduleItem;
  dayStart: number;
  clash: boolean;
}) {
  const top = (toMinutes(slot.time_start) - dayStart) * PX_PER_MIN + 12;
  const height = Math.max(
    26,
    (toMinutes(slot.time_end) - toMinutes(slot.time_start)) * PX_PER_MIN - 3,
  );
  return (
    <li
      className={`absolute left-16 right-3 overflow-hidden rounded-lg border-l-4 px-3 py-1 text-sm sm:left-20 ${clash ? 'border-rose-400 bg-rose-500/15 ring-1 ring-rose-400/60' : 'border-amber-400 bg-amber-400/10'}`}
      style={{ top, height }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium text-stone-100">
          {clash ? '✕ ' : ''}
          {slot.activity}
        </span>
        <span className="hidden shrink-0 rounded-full bg-stone-900/80 px-2 text-[11px] text-stone-300 sm:inline">
          {slot.owner}
        </span>
      </div>
      {height > 40 ? (
        <p className="text-xs tabular-nums text-stone-400">
          {slot.time_start}–{slot.time_end}
        </p>
      ) : null}
    </li>
  );
}

/** The same schedule as an accessible, copyable table. */
function ScheduleTable({ sorted, clashes }: SlotView) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Event schedule</caption>
        <thead className="text-stone-400">
          <tr className="border-b border-stone-800">
            {['Time', 'Activity', 'Owner'].map((h) => (
              <th key={h} scope="col" className="py-2 pr-4 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((slot, i) => (
            <tr
              key={`${slot.time_start}-${slot.activity}`}
              className="border-b border-stone-800/60"
            >
              <td className="whitespace-nowrap py-2 pr-4 tabular-nums text-stone-300">
                {slot.time_start}–{slot.time_end}
              </td>
              <td className={`py-2 pr-4 ${clashes.has(i) ? 'text-rose-300' : 'text-stone-100'}`}>
                {clashes.has(i) ? '✕ Overlaps · ' : ''}
                {slot.activity}
              </td>
              <td className="py-2 text-stone-300">{slot.owner}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type View = 'timeline' | 'table';

function ViewToggle({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  return (
    <div
      className="inline-flex rounded-xl border border-stone-700 p-0.5"
      role="group"
      aria-label="Schedule view"
    >
      {(['timeline', 'table'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          onClick={() => onChange(v)}
          className={`rounded-lg px-3 py-1 text-sm capitalize ${view === v ? 'bg-amber-400 font-semibold text-stone-950' : 'text-stone-300 hover:text-stone-100'}`}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

/** Schedule as a visual day timeline or a table. */
export function ScheduleTab({ items }: { items: ScheduleItem[] }) {
  const [view, setView] = useState<View>('timeline');
  if (items.length === 0) {
    return <p className="py-10 text-center text-stone-400">No schedule items were produced.</p>;
  }
  const sorted = [...items].sort((a, b) => toMinutes(a.time_start) - toMinutes(b.time_start));
  const clashes = overlapping(sorted);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-400">
          {sorted.length} slots · {sorted[0].time_start}–{sorted[sorted.length - 1].time_end}
          {clashes.size > 0 ? (
            <span className="ml-2 font-medium text-rose-300">✕ {clashes.size} overlapping</span>
          ) : (
            <span className="ml-2 text-emerald-300">✓ no clashes</span>
          )}
        </p>
        <ViewToggle view={view} onChange={setView} />
      </div>
      {view === 'timeline' ? (
        <Timeline sorted={sorted} clashes={clashes} />
      ) : (
        <ScheduleTable sorted={sorted} clashes={clashes} />
      )}
    </div>
  );
}
