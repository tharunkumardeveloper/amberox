import { describe, expect, it } from 'vitest';
import { diffPlans, scaleBy } from './planDiff';
import { countdown, currentSlot, nextSlot, overrunMinutes, shiftSchedule } from './runSheet';
import { buildTaskMessage, tasksByPerson, whatsappLink } from './whatsapp';
import type { EventInput, PlanResult } from '../types';

const input: EventInput = {
  eventType: 'Tech fest',
  date: '2027-01-08',
  budget: 50000,
  guests: 200,
};
const schedule = [
  { time_start: '09:00', time_end: '10:00', activity: 'Registration', owner: 'Volunteers' },
  { time_start: '10:00', time_end: '13:00', activity: 'Hackathon', owner: 'Tech lead' },
  { time_start: '13:00', time_end: '14:00', activity: 'Lunch', owner: 'Caterer' },
];
const checklist = [
  { task: 'Book the venue', due: 'T-25d', priority: 'high' as const },
  { task: 'Confirm caterer', due: 'T-10d', priority: 'medium' as const },
  { task: 'Brief volunteers & security', due: 'T-2d', priority: 'high' as const },
];

describe('event-day run sheet', () => {
  it('finds the current and next slot', () => {
    expect(currentSlot(schedule, 9 * 60 + 30)).toBe(0);
    expect(nextSlot(schedule, 9 * 60 + 30)).toBe(1);
    expect(currentSlot(schedule, 8 * 60)).toBe(-1);
    expect(countdown(65)).toBe('in 1 h 05 min');
  });

  it('shifts the remaining slots when running late and reports the overrun', () => {
    const late = shiftSchedule(schedule, 1, 15);
    expect(late[0].time_start).toBe('09:00');
    expect(late[1]).toMatchObject({ time_start: '10:15', time_end: '13:15' });
    expect(late[2]).toMatchObject({ time_start: '13:15', time_end: '14:15' });
    expect(overrunMinutes(late, '14:00')).toBe(15);
    expect(overrunMinutes(schedule, '14:00')).toBe(0);
  });
});

describe('assign + WhatsApp share', () => {
  it('groups tasks per person and builds an encoded wa.me link', () => {
    const byPerson = tasksByPerson(checklist, {
      'Book the venue': 'Asha',
      'Brief volunteers & security': 'Asha ',
    });
    expect([...byPerson.keys()]).toEqual(['Asha']);
    const message = buildTaskMessage('Asha', byPerson.get('Asha')!, input);
    expect(message.split('\n')[1]).toContain('Book the venue'); // soonest due last → T-25d first
    expect(message).toContain('high priority');
    const link = whatsappLink(message);
    expect(link.startsWith('https://wa.me/?text=')).toBe(true);
    expect(link).not.toContain(' ');
    expect(link).toContain('%26'); // "&" is encoded, so it cannot break the URL
  });
});

describe('what-if re-plan diff', () => {
  const plan = (budget: number, lines: [string, number][], tasks = checklist): PlanResult =>
    ({
      input: { ...input, budget },
      schedule,
      checklist: tasks,
      budget: lines.map(([category, amount]) => ({ category, amount, notes: '' })),
    }) as unknown as PlanResult;

  it('reports changed, new and dropped budget lines and checklist changes', () => {
    const before = plan(50000, [
      ['Venue', 10000],
      ['Food', 30000],
      ['DJ', 5000],
    ]);
    const after = plan(
      40000,
      [
        ['Venue', 10000],
        ['Food', 24000],
        ['Contingency', 4000],
      ],
      [...checklist.slice(0, 2), { task: 'Arrange first aid', due: 'T-3d', priority: 'high' }],
    );
    const diff = diffPlans(before, after);
    expect(diff.budget).toEqual({ before: 50000, after: 40000 });
    expect(diff.lines).toEqual([
      { category: 'Food', before: 30000, after: 24000 },
      { category: 'Contingency', before: 0, after: 4000 },
      { category: 'DJ', before: 5000, after: 0 },
    ]);
    expect(diff.checklist.added).toEqual(['Arrange first aid']);
    expect(diff.checklist.removed).toEqual(['Brief volunteers & security']);
  });

  it('scales slider values to tidy numbers', () => {
    expect(scaleBy(50000, -20, 500)).toBe(40000);
    expect(scaleBy(200, 25)).toBe(250);
  });
});
