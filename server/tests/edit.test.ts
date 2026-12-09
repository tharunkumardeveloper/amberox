import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { editPlan, sectionsFor } from '../src/agents/editPlan.js';
import { createApp } from '../src/app.js';
import { LlmError } from '../src/lib/llm.js';
import { baseInput, fakeLlm, goodBudget, goodChecklist, goodSchedule, TODAY } from './helpers.js';

const plan = {
  input: baseInput,
  schedule: goodSchedule,
  budget: goodBudget,
  checklist: goodChecklist,
  summary: 'Fest',
  verified: true,
};

describe('edit a plan in your own words', () => {
  it('routes a request to the sections it touches', () => {
    expect(sectionsFor('Move lunch to 1:30 pm')).toEqual(['schedule']);
    expect(sectionsFor('Cut decor to ₹3,000')).toEqual(['budget']);
    expect(sectionsFor('Add a task to hire a photographer')).toEqual(['checklist']);
    expect(sectionsFor('make it more fun')).toEqual(['schedule', 'budget', 'checklist']);
  });

  it('applies only the requested section and re-runs every code check', async () => {
    const llm = fakeLlm(() => ({
      items: [...goodChecklist, { task: 'Hire a photographer', due: 'T-10d', priority: 'medium' }],
      changes: 'Added a photographer task.',
    }));
    const result = await editPlan(plan, 'Add a task to hire a photographer', { llm, today: TODAY });
    expect(llm.calls).toHaveLength(1);
    expect(llm.calls[0].prompt).toContain('hire a photographer');
    expect(result.checklist.some((c) => c.task === 'Hire a photographer')).toBe(true);
    expect(result.schedule).toEqual(plan.schedule);
    expect(result.checks).toHaveLength(5);
    expect(result.readiness.score).toBeGreaterThan(0);
  });

  it('never lets an edit overspend: the code safety net fits the budget', async () => {
    const llm = fakeLlm(() => ({
      items: [...goodBudget, { category: 'Extra decor', amount: 20000, notes: 'Requested' }],
      changes: 'Added decor.',
    }));
    const result = await editPlan(plan, 'Spend ₹20,000 more on decor', { llm, today: TODAY });
    expect(result.budget.reduce((s, b) => s + b.amount, 0)).toBeLessThanOrEqual(baseInput.budget);
    expect(result.changes.some((c) => c.changes.startsWith('Safety net (code)'))).toBe(true);
  });

  it('POST /api/edit validates input and reports a model outage as 503', async () => {
    const down = fakeLlm(() => {
      throw new LlmError('All models busy', true);
    });
    const app = createApp({ config: { allowedOrigins: [] }, llm: down, today: () => TODAY });
    expect((await request(app).post('/api/edit').send({ plan, request: '' })).status).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/edit')
          .send({ plan: { nope: 1 }, request: 'Move lunch' })
      ).status,
    ).toBe(400);
    expect(
      (await request(app).post('/api/edit').send({ plan, request: 'Move lunch to 1 pm' })).status,
    ).toBe(503);
  });
});
