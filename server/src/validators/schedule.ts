import { toMinutes } from '../lib/time.js';
import type { ScheduleItem } from '../schemas/plan.js';
import type { Issue } from '../types.js';

/** Default event-day window when the user gives no start/end time. */
export const DEFAULT_WINDOW = { start: '06:00', end: '23:59' } as const;

export interface TimeWindow {
  start: string;
  end: string;
}

const issue = (code: string, message: string): Issue => ({
  code,
  check: 'schedule',
  section: 'schedule',
  severity: 'error',
  message,
});

const slot = (item: ScheduleItem) => `"${item.activity}" (${item.time_start}–${item.time_end})`;

/** Returns a copy of the schedule in chronological order (by start, then end). */
export function sortSchedule(items: ScheduleItem[]): ScheduleItem[] {
  return [...items].sort(
    (a, b) =>
      toMinutes(a.time_start) - toMinutes(b.time_start) ||
      toMinutes(a.time_end) - toMinutes(b.time_end),
  );
}

/** Each slot must end after it starts and sit inside the event window. */
function slotIssue(item: ScheduleItem, window: TimeWindow): Issue | null {
  const start = toMinutes(item.time_start);
  const end = toMinutes(item.time_end);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return issue(
      'schedule.invalid_range',
      `${slot(item)} must end after it starts, on the same day.`,
    );
  }
  if (start < toMinutes(window.start) || end > toMinutes(window.end)) {
    const where = `the event window ${window.start}–${window.end}`;
    return issue('schedule.out_of_window', `${slot(item)} falls outside ${where}.`);
  }
  return null;
}

function orderIssues(items: ScheduleItem[]): Issue[] {
  const unsorted = items.some(
    (item, i) => i > 0 && toMinutes(item.time_start) < toMinutes(items[i - 1].time_start),
  );
  return unsorted ? [issue('schedule.unsorted', 'Time slots are not in chronological order.')] : [];
}

function overlapIssues(items: ScheduleItem[]): Issue[] {
  const sorted = sortSchedule(items);
  return sorted.flatMap((curr, i) => {
    const prev = sorted[i - 1];
    const clash = i > 0 && toMinutes(curr.time_start) < toMinutes(prev.time_end);
    return clash ? [issue('schedule.overlap', `${slot(prev)} overlaps ${slot(curr)}.`)] : [];
  });
}

/**
 * Checks the schedule: each slot ends after it starts, sits inside the event
 * window, the list is chronological, and no two slots overlap.
 */
export function validateSchedule(items: ScheduleItem[], window: TimeWindow): Issue[] {
  if (items.length === 0) return [issue('schedule.empty', 'The schedule has no time slots.')];
  const slots = items.map((item) => slotIssue(item, window)).filter((i): i is Issue => i !== null);
  return [...slots, ...orderIssues(items), ...overlapIssues(items)];
}
