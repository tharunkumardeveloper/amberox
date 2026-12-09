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

/**
 * Checks the schedule: each slot ends after it starts, sits inside the event
 * window, the list is chronological, and no two slots overlap.
 */
export function validateSchedule(items: ScheduleItem[], window: TimeWindow): Issue[] {
  if (items.length === 0) return [issue('schedule.empty', 'The schedule has no time slots.')];

  const issues: Issue[] = [];
  const windowStart = toMinutes(window.start);
  const windowEnd = toMinutes(window.end);

  for (const item of items) {
    const start = toMinutes(item.time_start);
    const end = toMinutes(item.time_end);
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
      issues.push(
        issue('schedule.invalid_range', `${slot(item)} must end after it starts, on the same day.`),
      );
      continue;
    }
    if (start < windowStart || end > windowEnd) {
      issues.push(
        issue(
          'schedule.out_of_window',
          `${slot(item)} falls outside the event window ${window.start}–${window.end}.`,
        ),
      );
    }
  }

  for (let i = 1; i < items.length; i++) {
    if (toMinutes(items[i].time_start) < toMinutes(items[i - 1].time_start)) {
      issues.push(issue('schedule.unsorted', 'Time slots are not in chronological order.'));
      break;
    }
  }

  const sorted = sortSchedule(items);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (toMinutes(curr.time_start) < toMinutes(prev.time_end)) {
      issues.push(issue('schedule.overlap', `${slot(prev)} overlaps ${slot(curr)}.`));
    }
  }
  return issues;
}
