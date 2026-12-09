import { describe, expect, it } from 'vitest';
import { sanitizeBrief } from '../src/agents/concierge.js';
import { sectionsFor } from '../src/agents/editPlan.js';
import { fitBudget } from '../src/agents/fitBudget.js';
import { eventKind, ruleBudget } from '../src/agents/rulePlanner.js';
import { errorMessage } from '../src/app.js';
import { AgentOutputError } from '../src/lib/agentJson.js';
import { LlmError, retryDelayMs } from '../src/lib/llm.js';
import { replayDelays } from '../src/lib/recordedRun.js';
import { friendlyError } from '../src/routes/plan.js';
import { parseDue } from '../src/schemas/plan.js';
import { validatePerGuest } from '../src/validators/perGuest.js';
import { validateSchedule } from '../src/validators/schedule.js';
import type { StreamEvent } from '../src/types.js';
import { baseInput, TODAY } from './helpers.js';

const slot = (time_start: string, time_end: string) => ({
  time_start,
  time_end,
  activity: 'A',
  owner: 'B',
});
const window = { start: '09:00', end: '18:00' };
const codes = (issues: { code: string }[]) => issues.map((i) => i.code);

describe('parseDue', () => {
  it.each([
    ['T-14d', 14],
    ['t - 7 days', 7],
    ['3 days before the event', 3],
    ['  T-1  day ', 1],
    ['Day of event', 0],
    ['on the day', 0],
    ['next week', null],
    ['', null],
  ])('%j → %j', (label, days) => expect(parseDue(label)).toBe(days));

  it('stays fast on long whitespace input', () => {
    const started = Date.now();
    parseDue(`1${' '.repeat(100_000)}x`);
    expect(Date.now() - started).toBeLessThan(50);
  });
});

describe('validateSchedule', () => {
  it('flags an empty schedule', () =>
    expect(codes(validateSchedule([], window))).toEqual(['schedule.empty']));
  it('flags a slot that ends before it starts', () =>
    expect(codes(validateSchedule([slot('11:00', '10:00')], window))).toContain(
      'schedule.invalid_range',
    ));
  it('flags a slot outside the window', () =>
    expect(codes(validateSchedule([slot('08:00', '09:30')], window))).toContain(
      'schedule.out_of_window',
    ));
  it('flags unsorted and overlapping slots', () => {
    const found = codes(validateSchedule([slot('10:00', '11:00'), slot('09:00', '10:30')], window));
    expect(found).toEqual(expect.arrayContaining(['schedule.unsorted', 'schedule.overlap']));
  });
  it('passes back-to-back slots', () =>
    expect(validateSchedule([slot('09:00', '10:00'), slot('10:00', '11:00')], window)).toEqual([]));
});

describe('validatePerGuest', () => {
  const line = (category: string, amount: number) => ({ category, amount, notes: '' });
  it('warns when there is no food line', () =>
    expect(validatePerGuest([line('Venue', 1000)], 10, 10_000)[0]).toMatchObject({
      code: 'perGuest.no_food',
      severity: 'warning',
    }));
  it('errors when food is too low for a budget that could do better', () =>
    expect(validatePerGuest([line('Food', 100)], 100, 100_000)[0]).toMatchObject({
      code: 'perGuest.food_too_low',
      severity: 'error',
    }));
  it('only warns when the whole budget is too small', () =>
    expect(validatePerGuest([line('Food', 100)], 100, 1_000)[0]).toMatchObject({
      severity: 'warning',
    }));
  it('flags implausibly high food and venue spend', () => {
    const found = codes(
      validatePerGuest([line('Food', 1_000_000), line('Venue hall', 1_000_000)], 10, 2_000_000),
    );
    expect(found).toEqual(['perGuest.food_too_high', 'perGuest.venue_too_high']);
  });
});

describe('fitBudget (safety net)', () => {
  const draft = (budget: { category: string; amount: number; notes: string }[]) => ({
    schedule: [],
    checklist: [],
    budget,
  });
  it('trims the reserve first, never below 5%', () => {
    const d = draft([line('Food', 90_000), line('Contingency', 20_000)]);
    fitBudget(d, 100_000);
    expect(d.budget.reduce((s, l) => s + l.amount, 0)).toBeLessThanOrEqual(100_000);
    expect(d.budget[1].amount).toBeGreaterThanOrEqual(5_000);
  });
  it('then scales the other lines and says so', () => {
    const d = draft([line('Food', 150_000), line('Decor', 50_000), line('Contingency', 5_000)]);
    expect(fitBudget(d, 100_000)).toMatch(/scaled the other lines/);
    expect(d.budget.reduce((s, l) => s + l.amount, 0)).toBeLessThanOrEqual(100_000);
  });
  function line(category: string, amount: number) {
    return { category, amount, notes: '' };
  }
});

describe('sectionsFor (edit routing)', () => {
  it.each([
    ['Move lunch to 1 pm', ['schedule']],
    ['Spend ₹20,000 more on decor', ['budget']],
    ['Hire a photographer', ['checklist']],
    ['Make it nicer', ['schedule', 'budget', 'checklist']],
  ])('%j → %j', (request, sections) => expect(sectionsFor(request)).toEqual(sections));
});

describe('rule planner', () => {
  it.each([
    ['AI workshop', 'workshop'],
    ['Cultural fest', 'fest'],
    ['Birthday party', 'party'],
    ['Book club', 'general'],
  ])('%j is a %s', (type, kind) => expect(eventKind(type)).toBe(kind));

  it('never overspends and keeps a reserve', () => {
    for (const budget of [5_000, 50_000, 500_000]) {
      const items = ruleBudget({ ...baseInput, budget }, 'fest');
      expect(items.reduce((s, l) => s + l.amount, 0)).toBeLessThanOrEqual(budget);
      expect(items.some((l) => /contingency/i.test(l.category))).toBe(true);
    }
  });
});

describe('sanitizeBrief (concierge)', () => {
  it('keeps valid fields and rejects invalid ones', () => {
    const { brief, rejected } = sanitizeBrief(
      { eventType: 'Meetup', budget: -5, guests: 40, date: '2020-01-01' },
      () => TODAY,
    );
    expect(brief).toMatchObject({ eventType: 'Meetup', guests: 40 });
    expect(rejected).toEqual(expect.arrayContaining(['budget', 'date']));
  });
  it('drops an end time before the start time', () => {
    const { brief, rejected } = sanitizeBrief(
      { startTime: '18:00', endTime: '09:00' },
      () => TODAY,
    );
    expect(brief.endTime).toBeUndefined();
    expect(rejected).toContain('endTime');
  });
  it('ignores blank values', () =>
    expect(sanitizeBrief({ city: '', notes: null }, () => TODAY).rejected).toEqual([]));
});

describe('errors shown to users', () => {
  it.each([
    [{ type: 'entity.parse.failed' }, 400, /valid JSON/],
    [{ type: 'entity.too.large' }, 413, /too large/],
    [undefined, 404, /Bad request/],
    [{}, 500, /Internal server error/],
  ])('%j %i', (error, status, message) => expect(errorMessage(error, status)).toMatch(message));

  it('maps agent failures to friendly text', () => {
    expect(friendlyError(new AgentOutputError('Workhorse', 'bad'))).toMatch(/unusable answer/);
    expect(friendlyError(new LlmError('quota', true))).toMatch(/rate limit/);
    expect(friendlyError(new LlmError('down', false))).toMatch(/could not reach/);
    expect(friendlyError(new Error('x'))).toMatch(/went wrong/);
  });
});

describe('timing helpers', () => {
  it.each([
    ['Please retry in 2.5s', 3000],
    ['try again in 400ms', 900],
    ['{"retryDelay": "7s"}', 7500],
    ['no hint', 10_500],
    ['retry in 999s', 30_000],
  ])('retryDelayMs(%j) = %i', (message, ms) => expect(retryDelayMs(new Error(message))).toBe(ms));

  it('compresses and clamps replay gaps', () => {
    const events = [0, 10, 5_000].map((t) => ({ t }) as StreamEvent);
    expect(replayDelays(events)).toEqual([0, 80, 1400]);
  });
});
