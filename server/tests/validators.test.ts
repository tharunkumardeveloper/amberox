import { describe, expect, it } from 'vitest';
import type { Step } from '../src/schemas/plan.js';
import {
  runAllChecks,
  validateBudget,
  validateChecklist,
  validateGraph,
  validatePerGuest,
  validateSchedule,
} from '../src/validators/index.js';
import { baseInput, goodBudget, goodChecklist, goodSchedule, TODAY } from './helpers.js';

const step = (id: string, dependsOn: string[] = []): Step => ({
  id,
  title: id,
  description: id,
  dependsOn,
  assignedTo: 'workhorse',
  output: 'schedule',
});

describe('validators', () => {
  it('budget: reports the exact rupee gap when over the total and rejects zero/negative lines', () => {
    const issues = validateBudget(
      [...goodBudget, { category: 'DJ', amount: 4_000, notes: '' }], // 52,000 vs 50,000
      50_000,
    );
    const over = issues.find((i) => i.code === 'budget.over_total');
    expect(over?.severity).toBe('error');
    expect(over?.message).toContain('₹2,000 over');
    expect(validateBudget(goodBudget, 50_000)).toEqual([]);

    const invalid = validateBudget(
      [
        { category: 'Venue', amount: 0, notes: '' },
        { category: 'Food', amount: -500, notes: '' },
      ],
      10_000,
    );
    expect(invalid.filter((i) => i.code === 'budget.non_positive')).toHaveLength(2);
  });

  it('schedule: detects overlapping slots, out-of-window slots and wrong order', () => {
    const issues = validateSchedule(
      [
        { time_start: '10:00', time_end: '11:30', activity: 'Talk', owner: 'Host' },
        { time_start: '08:00', time_end: '09:30', activity: 'Setup', owner: 'Crew' },
        { time_start: '11:00', time_end: '12:00', activity: 'Quiz', owner: 'Host' },
      ],
      { start: '09:00', end: '18:00' },
    );
    const codes = issues.map((i) => i.code);
    expect(codes).toContain('schedule.overlap'); // 10:00–11:30 vs 11:00–12:00
    expect(codes).toContain('schedule.out_of_window'); // setup at 08:00
    expect(codes).toContain('schedule.unsorted');
    expect(validateSchedule(goodSchedule, { start: '09:00', end: '18:00' })).toEqual([]);
  });

  it('per-guest: flags implausible food and venue spend, but only warns when the budget makes it unavoidable', () => {
    const tooLow = validatePerGuest(
      [
        { category: 'Food', amount: 2_000, notes: '' }, // ₹10/guest
        { category: 'Venue hall', amount: 40_000, notes: '' },
      ],
      200,
      50_000,
    );
    expect(tooLow.find((i) => i.code === 'perGuest.food_too_low')?.severity).toBe('error');

    const venueHigh = validatePerGuest(
      [{ category: 'Venue', amount: 300_000, notes: '' }],
      100,
      400_000,
    );
    expect(venueHigh.some((i) => i.code === 'perGuest.venue_too_high')).toBe(true);

    const tinyBudget = validatePerGuest(
      [{ category: 'Snacks', amount: 1_000, notes: '' }],
      200,
      1_000,
    );
    expect(tinyBudget.find((i) => i.code === 'perGuest.food_too_low')?.severity).toBe('warning');
  });

  it('graph: detects cycles and unknown references, and orders valid graphs into parallel levels', () => {
    expect(validateGraph([step('a', ['b']), step('b', ['a'])]).issues[0].code).toBe('graph.cycle');
    expect(validateGraph([step('a', ['zzz'])]).issues[0].code).toBe('graph.unknown_reference');

    const ok = validateGraph([step('c', ['a', 'b']), step('a'), step('b', ['a'])]);
    expect(ok.issues).toEqual([]);
    expect(ok.order).toEqual(['a', 'b', 'c']);
    expect(ok.levels).toEqual([['a'], ['b'], ['c']]);
  });

  it('checklist: requires event-type essentials and rejects tasks due before today', () => {
    const issues = validateChecklist(
      [
        { task: 'Book the venue', due: 'T-30d', priority: 'high' },
        { task: 'Order lunch', due: 'T-5d', priority: 'high' },
      ],
      { eventType: 'AI workshop', daysUntilEvent: 10 }, // T-30d is impossible
    );
    const messages = issues.map((i) => i.message).join(' ');
    expect(messages).toContain('invitations / registration');
    expect(messages).toContain('speakers / trainers');
    expect(issues.some((i) => i.code === 'checklist.due_in_past')).toBe(true);

    const all = runAllChecks(
      { schedule: goodSchedule, budget: goodBudget, checklist: goodChecklist },
      { steps: [step('a')], input: baseInput, today: TODAY },
    );
    expect(all.every((c) => c.passed)).toBe(true);
  });

  it('checklist: adds safety essentials by scale and setting (first aid, crowd, rain plan)', () => {
    const tasks = [
      { task: 'Book the lawn venue', due: 'T-20d', priority: 'high' as const },
      { task: 'Order dinner buffet', due: 'T-7d', priority: 'high' as const },
      { task: 'Send invitations', due: 'T-15d', priority: 'high' as const },
      { task: 'Order decorations', due: 'T-5d', priority: 'medium' as const },
    ];
    const small = validateChecklist(tasks, {
      eventType: 'Birthday party',
      daysUntilEvent: 30,
      guests: 40,
    });
    expect(small).toEqual([]);
    const big = validateChecklist(tasks, {
      eventType: 'Birthday party',
      daysUntilEvent: 30,
      guests: 150,
      notes: 'Outdoor garden party',
    });
    const text = big.map((i) => i.message).join(' ');
    expect(text).toContain('first aid');
    expect(text).toContain('crowd management');
    expect(text).toContain('rain / weather backup');
  });

  it('budget: blocks a plan with under 5% contingency and warns under 8%', () => {
    const full = [
      { category: 'Venue', amount: 20_000, notes: '' },
      { category: 'Food', amount: 30_000, notes: '' },
    ];
    expect(validateBudget(full, 50_000).map((i) => i.code)).toEqual(['budget.no_contingency']);
    const thin = [
      { category: 'Venue', amount: 20_000, notes: '' },
      { category: 'Food', amount: 27_000, notes: '' },
      { category: 'Contingency', amount: 3_000, notes: '6%' },
    ];
    const warn = validateBudget(thin, 50_000);
    expect(warn.map((i) => [i.code, i.severity])).toEqual([['budget.low_contingency', 'warning']]);
  });
});
