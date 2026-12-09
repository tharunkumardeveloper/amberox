import { dueLabel, formatDate } from './format';
import type { ChecklistItem, EventInput, ScheduleItem } from '../types';

/** Checklist task text → the person it is assigned to. */
export type Assignments = Record<string, string>;

/** Tasks grouped by the person they are assigned to (unassigned tasks are left out). */
export function tasksByPerson(
  items: ChecklistItem[],
  assignments: Assignments,
): Map<string, ChecklistItem[]> {
  const byPerson = new Map<string, ChecklistItem[]>();
  for (const item of items) {
    const person = assignments[item.task]?.trim();
    if (person) byPerson.set(person, [...(byPerson.get(person) ?? []), item]);
  }
  return byPerson;
}

/** A short, readable WhatsApp message listing one volunteer's tasks, soonest first. */
export function buildTaskMessage(
  person: string,
  tasks: ChecklistItem[],
  input: EventInput,
): string {
  const lines = [...tasks]
    .sort((a, b) => dueOrder(b.due) - dueOrder(a.due))
    .map(
      (t) => `• ${t.task} (${dueLabel(t.due)}${t.priority === 'high' ? ', high priority' : ''})`,
    );
  return [
    `Hi ${person}! Your tasks for *${input.eventType}* on ${formatDate(input.date)}:`,
    ...lines,
    '',
    'Planned and checked with Amberox.',
  ].join('\n');
}

const dueOrder = (due: string) => Number(/T-(\d+)d/.exec(due)?.[1] ?? 0);

/** WhatsApp "click to chat" link that opens with the message filled in (no API, no number). */
export function whatsappLink(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/** The day's agenda as a WhatsApp message for guests or the team. */
export function buildAgendaMessage(input: EventInput, schedule: ScheduleItem[]): string {
  const where = input.city ? ` in ${input.city}` : '';
  return [
    `*${input.eventType}*: ${formatDate(input.date)}${where}`,
    '',
    '*Agenda*',
    ...[...schedule]
      .sort((a, b) => a.time_start.localeCompare(b.time_start))
      .map((s) => `${s.time_start}–${s.time_end}  ${s.activity}`),
    '',
    'See you there!',
  ].join('\n');
}
