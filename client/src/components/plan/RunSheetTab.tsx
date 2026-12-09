/*
 * How might the plan help on the day itself, not just before it?
 * → A run sheet: what is happening now, what is next and when, and a
 *   "running late" button that shifts the rest of the day and re-checks the
 *   end time in code instantly (no AI call).
 */
import { useEffect, useState } from 'react';
import { todayIst, toMinutes } from '../../lib/format';
import {
  countdown,
  currentSlot,
  nextSlot,
  overrunMinutes,
  shiftSchedule,
} from '../../lib/runSheet';
import type { EventInput, ScheduleItem } from '../../types';

const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Live clock on the event day; a time slider ("preview") on any other day. */
function useEventClock(live: boolean, start: number) {
  const [now, setNow] = useState(() => (live ? nowMinutes() : start));
  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => setNow(nowMinutes()), 30_000);
    return () => window.clearInterval(timer);
  }, [live]);
  return [now, setNow] as const;
}

function SlotCard({ label, slot, note }: { label: string; slot?: ScheduleItem; note: string }) {
  return (
    <div className="rounded-xl border border-stone-800 bg-stone-950/50 p-3">
      <p className="text-xs tracking-wide text-stone-400 uppercase">{label}</p>
      <p className="mt-1 font-semibold">{slot ? slot.activity : '—'}</p>
      <p className="text-sm text-stone-400">
        {slot ? `${slot.time_start}–${slot.time_end} · ${slot.owner} · ${note}` : note}
      </p>
    </div>
  );
}

/** Preview mode: a slider stands in for the clock so the day can be rehearsed. */
function ClockSlider({
  now,
  start,
  end,
  onChange,
}: {
  now: number;
  start: number;
  end: number;
  onChange: (minutes: number) => void;
}) {
  return (
    <div>
      <label htmlFor="runsheet-clock" className="text-sm text-stone-300">
        Clock: <output className="tabular-nums text-stone-100">{hhmm(now)}</output>
      </label>
      <input
        id="runsheet-clock"
        type="range"
        min={start}
        max={end}
        step={5}
        value={now}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-amber-400"
      />
    </div>
  );
}

/** Re-checked in code after every delay: does the day still end on time? */
function FitStatus({ overrun, endTime }: { overrun: number; endTime: string }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={`rounded-xl border p-3 text-sm ${overrun > 0 ? 'border-rose-400/50 text-rose-200' : 'border-emerald-400/30 text-emerald-200'}`}
    >
      {overrun > 0
        ? `⚠ The day now ends ${overrun} min after ${endTime}. Shorten a later slot or cut one.`
        : `✓ Still fits: everything ends by ${endTime}, no clashes.`}
    </p>
  );
}

function slotTone(slot: ScheduleItem, isCurrent: boolean, now: number): string {
  if (isCurrent) return 'bg-amber-400/15 text-amber-100';
  return toMinutes(slot.time_end) <= now ? 'text-stone-400 line-through' : 'text-stone-200';
}

/** The whole day, with past slots struck through and the current one highlighted. */
function DayList({ items, current, now }: { items: ScheduleItem[]; current: number; now: number }) {
  return (
    <ol className="space-y-1">
      {items.map((slot, i) => (
        <li
          key={`${slot.activity}-${i}`}
          aria-current={i === current ? 'step' : undefined}
          className={`flex gap-3 rounded-lg px-3 py-1.5 text-sm ${slotTone(slot, i === current, now)}`}
        >
          <span className="w-24 shrink-0 tabular-nums">
            {slot.time_start}–{slot.time_end}
          </span>
          <span className="min-w-0 flex-1">{slot.activity}</span>
        </li>
      ))}
    </ol>
  );
}

/** Event-day mode: now / next, a timeline, and "running late" that re-validates in code. */
export function RunSheetTab({ input, schedule }: { input: EventInput; schedule: ScheduleItem[] }) {
  const live = todayIst() === input.date;
  const start = schedule.length > 0 ? toMinutes(schedule[0].time_start) : 9 * 60;
  const end = schedule.length > 0 ? toMinutes(schedule[schedule.length - 1].time_end) : 18 * 60;
  const [now, setNow] = useEventClock(live, start);
  const [items, setItems] = useState(schedule);
  const current = currentSlot(items, now);
  const next = nextSlot(items, now);
  const endTime = input.endTime ?? hhmm(end);
  const overrun = overrunMinutes(items, endTime);
  const late = () =>
    setItems((s) => shiftSchedule(s, current >= 0 ? current + 1 : Math.max(0, next), 15));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-stone-300">
          {live ? 'Live: it is the event day.' : 'Preview: drag the clock to rehearse the day.'}
        </p>
        <button type="button" className="btn-ghost min-h-11" onClick={late}>
          We&apos;re running 15 min late
        </button>
        <button
          type="button"
          className="btn-ghost min-h-11"
          onClick={() => setItems(schedule)}
          disabled={items === schedule}
        >
          Reset
        </button>
      </div>
      {live ? null : <ClockSlider now={now} start={start} end={end} onChange={setNow} />}
      <FitStatus overrun={overrun} endTime={endTime} />
      <div className="grid gap-3 sm:grid-cols-2">
        <SlotCard
          label="Now"
          slot={items[current]}
          note={
            current >= 0
              ? `ends ${countdown(toMinutes(items[current].time_end) - now)}`
              : 'Nothing running'
          }
        />
        <SlotCard
          label="Next"
          slot={items[next]}
          note={
            next >= 0
              ? `starts ${countdown(toMinutes(items[next].time_start) - now)}`
              : 'That was the last slot'
          }
        />
      </div>
      <DayList items={items} current={current} now={now} />
    </div>
  );
}
