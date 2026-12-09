import { describe, expect, it } from 'vitest';
import { MAX_REVISION_ROUNDS, runPlanner } from '../src/agents/orchestrator.js';
import { AgentOutputError, callAgentJson } from '../src/lib/agentJson.js';
import { mastermindOutputSchema } from '../src/schemas/plan.js';
import type { NewEvent } from '../src/types.js';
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

const call = (llm: ReturnType<typeof fakeLlm>) =>
  callAgentJson({
    agent: 'Mastermind',
    llm,
    system: 'You are Mastermind',
    prompt: 'plan',
    schema: mastermindOutputSchema,
  });

const approve = { verdict: 'approve', risks: [] };
const overBudget = [...goodBudget, { category: 'Celebrity DJ', amount: 9_000, notes: '' }]; // ₹57,000

describe('agent JSON parsing', () => {
  it('returns schema-valid JSON on the first try (even inside a ```json fence)', async () => {
    const llm = fakeLlm(() => '```json\n' + JSON.stringify(mastermindAnswer) + '\n```');
    const result = await call(llm);
    expect(result.steps).toHaveLength(3);
    expect(llm.calls).toHaveLength(1);
  });

  it('retries exactly once with the validation error when the first answer is invalid', async () => {
    const llm = fakeLlm((_req, i) => (i === 0 ? '{"summary": "oops"' : mastermindAnswer));
    const result = await call(llm);
    expect(result.summary).toBe(mastermindAnswer.summary);
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1].prompt).toContain('YOUR PREVIOUS ANSWER WAS REJECTED');
  });

  it('gives up with AgentOutputError after two invalid answers', async () => {
    const llm = fakeLlm(() => ({ summary: 'no steps here' }));
    await expect(call(llm)).rejects.toBeInstanceOf(AgentOutputError);
    expect(llm.calls).toHaveLength(2);
  });
});

describe('agent trio revision loop', () => {
  it('sends the over-budget plan back, applies the fix and verifies it', async () => {
    const llm = fakeLlm((req) => {
      if (isAgent(req, 'Mastermind')) return mastermindAnswer;
      if (isAgent(req, "Devil's Advocate")) return approve;
      if (req.prompt.includes('REJECTED the budget'))
        return { items: goodBudget, changes: 'Cut DJ to fit ₹50,000' };
      if (req.prompt.includes('Produce "schedule"')) return { items: goodSchedule, note: '' };
      if (req.prompt.includes('Produce "budget"')) return { items: overBudget, note: '' };
      return { items: goodChecklist, note: '' };
    });
    const events: NewEvent[] = [];
    const result = await runPlanner({
      llm,
      input: baseInput,
      emit: (e) => events.push(e),
      today: TODAY,
    });

    expect(result.verified).toBe(true);
    expect(result.rounds).toBe(1);
    const rejection = events.find((e) => e.type === 'review_completed' && !e.passed);
    expect(rejection?.message).toContain('₹7,000 over');
    expect(result.audit[0]).toMatchObject({
      code: 'budget.over_total',
      status: 'fixed',
      fix: 'Cut DJ to fit ₹50,000',
    });
  });

  it(`stops after ${MAX_REVISION_ROUNDS} revision rounds and does not mark an unfixed plan verified`, async () => {
    const llm = fakeLlm((req) => {
      if (isAgent(req, 'Mastermind')) return mastermindAnswer;
      if (isAgent(req, "Devil's Advocate")) return approve;
      if (req.prompt.includes('REJECTED the budget'))
        return { items: overBudget, changes: 'Tried again' };
      if (req.prompt.includes('Produce "schedule"')) return { items: goodSchedule, note: '' };
      if (req.prompt.includes('Produce "budget"')) return { items: overBudget, note: '' };
      return { items: goodChecklist, note: '' };
    });
    const events: NewEvent[] = [];
    const result = await runPlanner({
      llm,
      input: baseInput,
      emit: (e) => events.push(e),
      today: TODAY,
    });

    const revisions = llm.calls.filter((c) => c.prompt.includes('REJECTED the budget'));
    expect(revisions).toHaveLength(MAX_REVISION_ROUNDS);
    expect(events.filter((e) => e.type === 'review_completed')).toHaveLength(
      MAX_REVISION_ROUNDS + 1,
    );
    expect(result.rounds).toBe(MAX_REVISION_ROUNDS);
    expect(result.verified).toBe(false);
    expect(result.audit.find((a) => a.code === 'budget.over_total')?.status).toBe('unresolved');
  });
});
