import { dueLabel } from './format';
import { randomId } from './id';
import type { PlanResult } from '../types';

/** Escapes text per RFC 5545 §3.3.11 (backslash, semicolon, comma, newline). */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Folds a content line at 75 octets (UTF-8) with CRLF + space, per RFC 5545 §3.1. */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines start with a space
    if (currentBytes + bytes > limit) {
      parts.push(current);
      current = '';
      currentBytes = 0;
    }
    current += char;
    currentBytes += bytes;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

const compactDate = (iso: string) => iso.replace(/-/g, '');
const compactTime = (hhmm: string) => `${hhmm.replace(':', '')}00`;

function utcStamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

const uid = () => randomId() + '@amberox';

const vevent = (stamp: string, fields: string[]) => [
  'BEGIN:VEVENT',
  'UID:' + uid(),
  'DTSTAMP:' + stamp,
  ...fields,
  'END:VEVENT',
];

/** Start and end of the whole event: first to last slot, else the brief's window, else all day. */
function eventTimes(plan: PlanResult, day: string): string[] {
  const first = plan.schedule[0]?.time_start ?? plan.input.startTime;
  const last = plan.schedule[plan.schedule.length - 1]?.time_end ?? plan.input.endTime;
  if (!first || !last) return [`DTSTART;VALUE=DATE:${day}`];
  return [`DTSTART:${day}T${compactTime(first)}`, `DTEND:${day}T${compactTime(last)}`];
}

/** The main event: summary, checklist in the description, location. */
function mainEvent(plan: PlanResult, day: string): string[] {
  const { input } = plan;
  const title = input.city ? `${input.eventType} · ${input.city}` : input.eventType;
  const checklist = plan.checklist
    .map((item) => `☐ ${item.task} (${dueLabel(item.due)}, ${item.priority})`)
    .join('\n');
  const description = `${plan.summary}\n\nChecklist:\n${checklist}`;
  return [
    ...eventTimes(plan, day),
    'SUMMARY:' + escapeIcsText(title),
    'DESCRIPTION:' + escapeIcsText(description),
    ...(input.city ? ['LOCATION:' + escapeIcsText(input.city)] : []),
  ];
}

/**
 * Builds an iCalendar (.ics) file: one VEVENT for the whole event plus one per
 * schedule slot, using floating local times on the event date. Checklist
 * items are included in the main event's description.
 */
export function buildIcs(plan: PlanResult, now: Date = new Date()): string {
  const day = compactDate(plan.input.date);
  const stamp = utcStamp(now);
  const slots = plan.schedule.flatMap((slot) =>
    vevent(stamp, [
      `DTSTART:${day}T${compactTime(slot.time_start)}`,
      `DTEND:${day}T${compactTime(slot.time_end)}`,
      'SUMMARY:' + escapeIcsText(slot.activity),
      'DESCRIPTION:' + escapeIcsText('Owner: ' + slot.owner),
    ]),
  );
  const header = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Amberox//Event Planner//EN'];
  const lines = [
    ...header,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...vevent(stamp, mainEvent(plan, day)),
    ...slots,
    'END:VCALENDAR',
  ];
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

/** Triggers a browser download of the plan's .ics file. */
export function downloadIcs(plan: PlanResult): void {
  const blob = new Blob([buildIcs(plan)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `amberox-${plan.input.date}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
