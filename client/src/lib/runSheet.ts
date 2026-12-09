import { toMinutes } from './format';
import type { ScheduleItem } from '../types';

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Index of the slot running at `now` (minutes since midnight), or -1. */
export function currentSlot(items: ScheduleItem[], now: number): number {
  return items.findIndex((s) => toMinutes(s.time_start) <= now && now < toMinutes(s.time_end));
}

/** Index of the next slot that has not started yet, or -1. */
export function nextSlot(items: ScheduleItem[], now: number): number {
  return items.findIndex((s) => toMinutes(s.time_start) > now);
}

/**
 * "We're running late": shifts every slot from `fromIndex` onwards by `minutes`,
 * keeping durations. Earlier slots are untouched.
 */
export function shiftSchedule(
  items: ScheduleItem[],
  fromIndex: number,
  minutes: number,
): ScheduleItem[] {
  return items.map((slot, i) =>
    i < fromIndex
      ? slot
      : {
          ...slot,
          time_start: hhmm(Math.min(toMinutes(slot.time_start) + minutes, 24 * 60 - 1)),
          time_end: hhmm(Math.min(toMinutes(slot.time_end) + minutes, 24 * 60 - 1)),
        },
  );
}

/** Minutes the day now runs past the event's end time (0 when it still fits). */
export function overrunMinutes(items: ScheduleItem[], endTime: string): number {
  const last = Math.max(0, ...items.map((s) => toMinutes(s.time_end)));
  return Math.max(0, last - toMinutes(endTime));
}

/** "in 1 h 05 min" / "in 12 min" countdown text. */
export function countdown(minutes: number): string {
  if (minutes < 60) return `in ${minutes} min`;
  return `in ${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}
