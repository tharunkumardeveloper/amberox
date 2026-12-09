import { describe, expect, it } from 'vitest';
import { buildGraph, eventsFromPlan } from './graph';
import { ev, PLAN, STEPS } from './fixtures';

const events = [
  ev({ type: 'run_started', cached: false }),
  ev({ type: 'graph_created', steps: STEPS, constraints: [], summary: '' }),
  ev({ type: 'step_started', stepId: 's1' }),
  ev({ type: 'step_completed', stepId: 's1', section: 'budget', itemCount: 5 }),
  ev({ type: 'agent_thinking', agent: 'devils_advocate' }),
  ev({
    type: 'review_completed',
    round: 1,
    passed: false,
    issues: [],
    risks: [],
    sendBack: ['budget'],
  }),
  ev({ type: 'revision_started', round: 1, section: 'budget', feedback: ['₹2,000 over'] }),
  ev({ type: 'revision_completed', round: 1, section: 'budget', changes: 'Trimmed decor' }),
  ev({ type: 'run_completed', result: PLAN }),
];

describe('buildGraph', () => {
  it('grows step nodes and dependency edges once Mastermind plans', () => {
    const before = buildGraph(events, 0);
    expect(before.nodes.map((n) => n.id)).toEqual(['brief', 'mastermind']);

    const after = buildGraph(events, 1);
    expect(after.nodes).toHaveLength(5);
    expect(after.edges.map((e) => e.id)).toEqual(
      expect.arrayContaining(['mastermind->step-s1', 'step-s1->step-s2', 'step-s1->step-s3']),
    );
    const s2 = after.nodes.find((n) => n.id === 'step-s2');
    const s1 = after.nodes.find((n) => n.id === 'step-s1');
    expect(s2!.x).toBeGreaterThan(s1!.x); // dependants sit in a later column
  });

  it('appends review and fix nodes, then a verified final node', () => {
    const midReview = buildGraph(events, 5);
    const review = midReview.nodes.find((n) => n.id === 'review-1');
    expect(review?.status).toBe('rejected');
    expect(midReview.edges.some((e) => e.target === 'review-1' && e.source === 'step-s2')).toBe(
      true,
    );

    const full = buildGraph(events);
    expect(full.nodes.find((n) => n.id === 'fix-1-budget')?.status).toBe('fixed');
    expect(full.edges.find((e) => e.id === 'review-1->fix-1-budget')?.kind).toBe('sendback');
    const final = full.nodes.find((n) => n.id === 'final');
    expect(final?.title).toContain('Verified');
    expect(full.edges.some((e) => e.source === 'fix-1-budget' && e.target === 'final')).toBe(true);
  });

  it('replays a saved plan from synthesised events', () => {
    const synthetic = eventsFromPlan(PLAN);
    expect(synthetic.at(-1)?.type).toBe('run_completed');
    expect(buildGraph(synthetic).nodes.some((n) => n.id === 'final' && n.status === 'done')).toBe(
      true,
    );
  });
});
