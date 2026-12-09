import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { runPlanner } from '../src/agents/orchestrator.js';
import { runStressTest } from '../src/agents/stressTest.js';
import { createApp } from '../src/app.js';
import { LlmError } from '../src/lib/llm.js';
import { computeReadiness, READINESS_WEIGHTS } from '../src/validators/readiness.js';
import { stressTest } from '../src/validators/stress.js';
import type { CheckResult } from '../src/types.js';
import {
  baseInput,
  fakeLlm,
  goodBudget,
  goodChecklist,
  goodSchedule,
  isAgent,
  mastermindAnswer,
  TODAY,
} from './helpers.js';

const plan = {
  input: baseInput,
  schedule: goodSchedule,
  budget: goodBudget,
  checklist: goodChecklist,
};
const passing: CheckResult[] = [{ check: 'budget', label: 'Budget', passed: true, issues: [] }];
const down = fakeLlm(() => {
  throw new LlmError('All models busy', true);
});

describe('readiness score', () => {
  it('is 100 for a clean plan and loses fixed points per finding', () => {
    const clean = computeReadiness(
      { input: baseInput, checks: passing, audit: [], risks: [] },
      TODAY,
    );
    expect(clean).toMatchObject({ score: 100, label: 'Ready to use', deductions: [] });

    const failing: CheckResult[] = [
      { check: 'budget', label: 'Budget', passed: false, issues: [] },
    ];
    const risks = [
      {
        section: 'general' as const,
        severity: 'high' as const,
        issue: 'No rain plan',
        suggestion: '',
        blocking: false,
      },
    ];
    const worse = computeReadiness({ input: baseInput, checks: failing, audit: [], risks }, TODAY);
    expect(worse.score).toBe(100 - READINESS_WEIGHTS.failedCheck - READINESS_WEIGHTS.highRisk);
    expect(worse.deductions.map((d) => d.reason).join(' ')).toContain('high risk');
  });

  it('deducts for short notice', () => {
    const soon = computeReadiness(
      { input: { ...baseInput, date: '2026-12-10' }, checks: passing, audit: [], risks: [] },
      '2026-12-09',
    );
    expect(soon.score).toBe(100 - READINESS_WEIGHTS.shortNotice);
  });
});

describe('stress test', () => {
  it('passes shocks the reserve can absorb and fails the ones it cannot, with numbers', () => {
    const report = stressTest(plan);
    const byId = Object.fromEntries(report.scenarios.map((s) => [s.id, s]));
    // Reserve ₹6,000 (₹4,000 contingency + ₹2,000 unallocated) vs biggest line ₹24,000 → needs ₹4,800.
    expect(byId.vendor_cancels.passed).toBe(true);
    // +40 guests at ₹120 each = ₹4,800 → covered.
    expect(byId.more_guests.passed).toBe(true);
    expect(byId.rain.passed).toBe(true); // not outdoors
    // Schedule ends at 18:00 = window end, so a 45-minute delay overruns.
    expect(byId.late_start.passed).toBe(false);
    expect(byId.late_start.detail).toMatch(/overrun the 18:00 end time by \d+ min/);
    expect(report.resilience).toBe(75);

    const outdoor = stressTest({
      ...plan,
      input: { ...baseInput, notes: 'Open-air stage on the lawn' },
    });
    expect(outdoor.scenarios.find((s) => s.id === 'rain')?.passed).toBe(false);
  });

  it('asks the AI once for mitigations, and falls back to templates if it is down', async () => {
    const llm = fakeLlm(() => ({
      mitigations: [{ id: 'late_start', action: 'End the prize ceremony 45 min earlier.' }],
    }));
    const ai = await runStressTest(plan, { llm, today: TODAY });
    expect(llm.calls).toHaveLength(1);
    expect(ai.mitigationSource).toBe('ai');
    expect(ai.scenarios.find((s) => s.id === 'late_start')?.mitigation).toContain('45 min earlier');

    const offline = await runStressTest(plan, { llm: down, today: TODAY });
    expect(offline.mitigationSource).toBe('rules');
    expect(offline.scenarios.find((s) => s.id === 'late_start')?.mitigation).toMatch(/shorten/i);
  });

  it('POST /api/stress-test validates the plan and returns the report', async () => {
    const app = createApp({ config: { allowedOrigins: [] }, llm: down, today: () => TODAY });
    expect(
      (
        await request(app)
          .post('/api/stress-test')
          .send({ plan: { nope: 1 } })
      ).status,
    ).toBe(400);
    const res = await request(app)
      .post('/api/stress-test')
      .send({ plan: { ...plan, summary: 'Fest', verified: true } });
    expect(res.status).toBe(200);
    expect(res.body.resilience).toBe(75);
    expect(res.body.scenarios).toHaveLength(4);
  });
});

describe('run receipt', () => {
  it('counts the AI calls, tokens and models of a real run and adds the readiness score', async () => {
    const llm = fakeLlm((req) => {
      if (isAgent(req, 'Mastermind')) return mastermindAnswer;
      if (isAgent(req, "Devil's Advocate")) return { verdict: 'approve', risks: [] };
      if (req.prompt.includes('Produce "schedule"')) return { items: goodSchedule, note: '' };
      if (req.prompt.includes('Produce "budget"')) return { items: goodBudget, note: '' };
      return { items: goodChecklist, note: '' };
    });
    const result = await runPlanner({ llm, input: baseInput, emit: () => {}, today: TODAY });
    expect(result.receipt).toMatchObject({
      aiCalls: llm.calls.length,
      tokens: llm.calls.length * 100,
      models: ['fake-flash'],
      rounds: 0,
    });
    expect(result.readiness?.score).toBe(100);
    expect(result.source).toBe('ai');
  });
});
