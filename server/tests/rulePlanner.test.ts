import { describe, expect, it } from 'vitest';
import { buildRulePlan, eventKind } from '../src/agents/rulePlanner.js';
import type { EventInput } from '../src/schemas/input.js';

const TODAY = '2026-12-09';

const brief = (over: Partial<EventInput>): EventInput => ({
  eventType: 'Workshop',
  date: '2027-01-20',
  budget: 100_000,
  guests: 50,
  ...over,
});

describe('rule-based fallback planner', () => {
  it('classifies event kinds', () => {
    expect(eventKind('AI Workshop')).toBe('workshop');
    expect(eventKind('College cultural fest')).toBe('fest');
    expect(eventKind('Birthday party')).toBe('party');
    expect(eventKind('Team offsite')).toBe('general');
  });

  const cases: [string, Partial<EventInput>][] = [
    ['workshop', { eventType: 'Python workshop', guests: 40, budget: 60_000 }],
    ['fest', { eventType: 'College tech fest', guests: 800, budget: 800_000 }],
    [
      'party',
      {
        eventType: 'Birthday party',
        guests: 30,
        budget: 40_000,
        startTime: '19:00',
        endTime: '23:59',
      },
    ],
    ['general', { eventType: 'Alumni meet', guests: 120, budget: 150_000 }],
    ['outdoor', { eventType: 'Garden party', guests: 60, budget: 50_000, notes: 'Outdoor lawn' }],
    ['generous budget', { eventType: 'Wedding reception', guests: 100, budget: 5_000_000 }],
    ['event tomorrow', { eventType: 'Seminar', date: '2026-12-10', guests: 20, budget: 20_000 }],
  ];

  for (const [name, over] of cases) {
    it(`passes every validator: ${name}`, () => {
      const plan = buildRulePlan(brief(over), TODAY);
      const failed = plan.checks.filter((c) => !c.passed);
      expect(failed, JSON.stringify(failed, null, 1)).toEqual([]);
      expect(plan.verified).toBe(true);
      expect(plan.source).toBe('rules');
      expect(plan.model).toBe('rule-based planner');
      const total = plan.budget.reduce((s, b) => s + b.amount, 0);
      expect(total).toBe(plan.input.budget);
    });
  }
});
