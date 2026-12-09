import { describe, expect, it } from 'vitest';
import { buildGraph, eventsFromPlan, type GraphState } from './graph';
import { ev, PLAN, STEPS } from './fixtures';
import type { Step, StreamEvent } from '../types';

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
    expect(before.nodes.map((n) => n.id)).toEqual(['brief', 'mastermind', 'final']);
    expect(before.nodes.find((n) => n.id === 'final')?.status).toBe('pending');

    const after = buildGraph(events, 1);
    expect(after.nodes).toHaveLength(6);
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

/** A longer run: 4 steps (diamond), two rejected reviews with fixes, then approval. */
const DIAMOND: Step[] = [
  { ...STEPS[0], id: 'a', dependsOn: [] },
  { ...STEPS[1], id: 'b', dependsOn: ['a'] },
  { ...STEPS[2], id: 'c', dependsOn: ['a'] },
  { ...STEPS[2], id: 'd', dependsOn: ['b', 'c'], output: 'checklist' },
];
const twoRounds: StreamEvent[] = [
  ev({ type: 'run_started', cached: false }),
  ev({ type: 'agent_thinking', agent: 'mastermind' }),
  ev({ type: 'graph_created', steps: DIAMOND, constraints: [], summary: '' }),
  ...DIAMOND.flatMap((s) => [
    ev({ type: 'step_started', stepId: s.id }),
    ev({ type: 'step_completed', stepId: s.id, section: s.output, itemCount: 3 }),
  ]),
  ev({ type: 'agent_thinking', agent: 'devils_advocate' }),
  ev({
    type: 'review_completed',
    round: 1,
    passed: false,
    issues: [],
    risks: [],
    sendBack: ['budget', 'schedule'],
  }),
  ev({ type: 'revision_started', round: 1, section: 'budget', feedback: [] }),
  ev({ type: 'revision_started', round: 1, section: 'schedule', feedback: [] }),
  ev({ type: 'revision_completed', round: 1, section: 'budget', changes: '' }),
  ev({ type: 'revision_completed', round: 1, section: 'schedule', changes: '' }),
  ev({ type: 'agent_thinking', agent: 'devils_advocate' }),
  ev({ type: 'agent_thinking', agent: 'system', message: 'Gemini limit reached; waiting 21s' }),
  ev({
    type: 'review_completed',
    round: 2,
    passed: false,
    issues: [],
    risks: [],
    sendBack: ['checklist'],
  }),
  ev({ type: 'revision_started', round: 2, section: 'checklist', feedback: [] }),
  ev({ type: 'revision_completed', round: 2, section: 'checklist', changes: '' }),
  ev({ type: 'agent_thinking', agent: 'devils_advocate' }),
  ev({
    type: 'review_completed',
    round: 3,
    passed: true,
    issues: [],
    risks: [],
    sendBack: [],
  }),
  ev({ type: 'run_completed', result: PLAN }),
];

/** Every edge joins two existing nodes. */
function expectEdgesResolve(graph: GraphState, label: string) {
  const ids = new Set(graph.nodes.map((n) => n.id));
  for (const edge of graph.edges) {
    expect(ids.has(edge.source), `${label}: edge source ${edge.source}`).toBe(true);
    expect(ids.has(edge.target), `${label}: edge target ${edge.target}`).toBe(true);
  }
}

/** Every node but the brief has an incoming edge; every node but the final plan an outgoing one. */
function expectNoDangling(graph: GraphState, label: string) {
  const targets = new Set(graph.edges.map((e) => e.target));
  const sources = new Set(graph.edges.map((e) => e.source));
  for (const { id } of graph.nodes) {
    expect(id === 'brief' || targets.has(id), `${label}: ${id} has no incoming edge`).toBe(true);
    expect(id === 'final' || sources.has(id), `${label}: ${id} has no outgoing edge`).toBe(true);
  }
}

/** Breadth-first walk along edges from the brief. */
function reachableFromBrief(graph: GraphState): Set<string> {
  const seen = new Set(['brief']);
  const queue = ['brief'];
  while (queue.length) {
    const id = queue.shift()!;
    const next = graph.edges.filter((e) => e.source === id && !seen.has(e.target));
    next.forEach((e) => {
      seen.add(e.target);
      queue.push(e.target);
    });
  }
  return seen;
}

/** Asserts the graph has no dangling nodes and every node lies on a brief → final path. */
function expectConnected(graph: GraphState, label: string) {
  expectEdgesResolve(graph, label);
  expectNoDangling(graph, label);
  const seen = reachableFromBrief(graph);
  const unreachable = graph.nodes.map((n) => n.id).filter((id) => !seen.has(id));
  expect(unreachable, `${label}: unreachable`).toEqual([]);
  // Edges always point to a later column (left-to-right layout, no back-edges).
  const x = new Map(graph.nodes.map((n) => [n.id, n.x]));
  for (const e of graph.edges) {
    expect(x.get(e.target)!, `${label}: ${e.id} points backwards`).toBeGreaterThan(
      x.get(e.source)!,
    );
  }
}

describe('graph connectivity', () => {
  it.each([
    ['simple run', events],
    ['two revision rounds', twoRounds],
    ['saved plan', eventsFromPlan({ ...PLAN, audit: [], rounds: 1 })],
    [
      'saved plan with fixes',
      eventsFromPlan({
        ...PLAN,
        rounds: 2,
        audit: [
          {
            round: 1,
            section: 'budget',
            source: 'validator',
            code: 'budget.over_total',
            issue: 'Over budget',
            status: 'fixed',
            fix: 'Trimmed decor',
          },
          {
            round: 2,
            section: 'schedule',
            source: 'ai_review',
            code: 'ai.gap',
            issue: 'No buffer',
            status: 'fixed',
            fix: 'Added buffer',
          },
        ],
      }),
    ],
  ])('has no dangling nodes at any replay position (%s)', (_name, list) => {
    for (let upTo = 0; upTo < list.length; upTo++) {
      expectConnected(buildGraph(list, upTo), `${_name} @${upTo}`);
    }
  });

  it('keeps the two-round run fully linked: review → fixes → next review → final', () => {
    const full = buildGraph(twoRounds);
    const edgeIds = full.edges.map((e) => e.id);
    expect(edgeIds).toEqual(
      expect.arrayContaining([
        'step-d->review-1',
        'review-1->fix-1-budget',
        'review-1->fix-1-schedule',
        'fix-1-budget->review-2',
        'fix-1-schedule->review-2',
        'review-2->fix-2-checklist',
        'fix-2-checklist->review-3',
        'review-3->final',
      ]),
    );
    expect(full.edges.some((e) => e.kind === 'pending')).toBe(false);
    // While running, the frontier flows into a pending final node.
    const mid = buildGraph(twoRounds, 5);
    expect(mid.edges.filter((e) => e.target === 'final').every((e) => e.kind === 'pending')).toBe(
      true,
    );
  });

  it('survives self-references, unknown ids and dependency cycles', () => {
    const weird: Step[] = [
      { ...STEPS[0], id: 'x', dependsOn: ['x', 'ghost'] },
      { ...STEPS[1], id: 'y', dependsOn: ['z'] },
      { ...STEPS[2], id: 'z', dependsOn: ['y'] },
    ];
    const list = [
      ev({ type: 'run_started', cached: false }),
      ev({ type: 'graph_created', steps: weird, constraints: [], summary: '' }),
      ev({ type: 'revision_started', round: 1, section: 'budget', feedback: [] }),
      ev({ type: 'run_failed', error: 'boom' }),
    ];
    for (let upTo = 0; upTo < list.length; upTo++) {
      expectConnected(buildGraph(list, upTo), `weird @${upTo}`);
    }
  });
});
