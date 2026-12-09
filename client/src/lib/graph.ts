import { SECTION_LABEL } from './format';
import type { AuditEntry, Issue, PlanResult, Section, Step, StreamEvent } from '../types';

export type NodeKind = 'brief' | 'mastermind' | 'step' | 'review' | 'fix' | 'final';
export type NodeStatus = 'pending' | 'working' | 'done' | 'rejected' | 'fixed' | 'attention';

export interface GraphNode {
  id: string;
  kind: NodeKind;
  title: string;
  subtitle: string;
  status: NodeStatus;
  section?: Section;
  /** Index of the event that created this node, so the UI can highlight new arrivals. */
  bornAt: number;
  x: number;
  y: number;
}

export type EdgeKind = 'flow' | 'sendback';

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  /** True while the target node is still being worked on. */
  active: boolean;
}

export interface GraphState {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** A stream event before the server stamps `seq` and `t` (distributive Omit). */
type NewEvent = StreamEvent extends infer E
  ? E extends StreamEvent
    ? Omit<E, 'seq' | 't'>
    : never
  : never;

export const COLUMN_WIDTH = 250;
export const ROW_HEIGHT = 110;

/** Longest dependency chain length for every step (roots have depth 0). */
function stepDepths(steps: Step[]): Map<string, number> {
  const byId = new Map(steps.map((s) => [s.id, s]));
  const depth = new Map<string, number>();
  const visit = (id: string, trail: Set<string>): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    const step = byId.get(id);
    if (!step || trail.has(id)) return 0;
    trail.add(id);
    const deps = step.dependsOn.filter((d) => byId.has(d));
    const value = deps.length ? Math.max(...deps.map((d) => visit(d, trail))) + 1 : 0;
    trail.delete(id);
    depth.set(id, value);
    return value;
  };
  steps.forEach((s) => visit(s.id, new Set()));
  return depth;
}

/**
 * Rebuilds the task graph as it looked after `events[0..upTo]` (inclusive).
 * Pure and deterministic: the live view, the replay scrubber and saved plans
 * all call this, so "the graph growing over time" is just a slider over upTo.
 */
export function buildGraph(events: StreamEvent[], upTo: number = events.length - 1): GraphState {
  const nodes = new Map<string, Omit<GraphNode, 'x' | 'y'> & { col: number }>();
  const edges: GraphEdge[] = [];
  let maxCol = 1;
  let frontier: string[] = [];
  let frontierIsReview = false;
  let reviewCount = 0;
  let currentReviewId: string | null = null;

  const addNode = (node: Omit<GraphNode, 'x' | 'y'> & { col: number }) => {
    nodes.set(node.id, node);
    maxCol = Math.max(maxCol, node.col);
  };
  const addEdge = (source: string, target: string, kind: EdgeKind = 'flow') => {
    if (nodes.has(source) && nodes.has(target)) {
      edges.push({ id: `${source}->${target}`, source, target, kind, active: false });
    }
  };
  const update = (id: string, patch: Partial<GraphNode>) => {
    const node = nodes.get(id);
    if (node) Object.assign(node, patch);
  };
  /** Ensures a review node exists for the review currently in progress. */
  const openReview = (index: number) => {
    if (currentReviewId) return currentReviewId;
    reviewCount += 1;
    const id = `review-${reviewCount}`;
    addNode({
      id,
      kind: 'review',
      title: `Devil's Advocate · Review ${reviewCount}`,
      subtitle: 'Checking budget, timings, coverage…',
      status: 'working',
      bornAt: index,
      col: maxCol + 1,
    });
    frontier.forEach((source) => addEdge(source, id));
    frontier = [id];
    frontierIsReview = true;
    currentReviewId = id;
    return id;
  };

  const last = Math.min(upTo, events.length - 1);
  for (let i = 0; i <= last; i++) {
    const event = events[i];
    switch (event.type) {
      case 'run_started':
        addNode({
          id: 'brief',
          kind: 'brief',
          title: 'Event brief',
          subtitle: event.cached ? 'Replayed from cache' : 'Your inputs, treated as data',
          status: 'done',
          bornAt: i,
          col: 0,
        });
        addNode({
          id: 'mastermind',
          kind: 'mastermind',
          title: 'Mastermind',
          subtitle: 'Breaking the job into steps…',
          status: 'working',
          bornAt: i,
          col: 1,
        });
        addEdge('brief', 'mastermind');
        frontier = ['mastermind'];
        break;
      case 'agent_thinking':
        if (event.agent === 'devils_advocate') openReview(i);
        break;
      case 'graph_created': {
        update('mastermind', {
          status: 'done',
          subtitle: `Assigned ${event.steps.length} steps`,
        });
        const depths = stepDepths(event.steps);
        const ids = new Set(event.steps.map((s) => s.id));
        const dependedOn = new Set(event.steps.flatMap((s) => s.dependsOn));
        for (const step of event.steps) {
          addNode({
            id: `step-${step.id}`,
            kind: 'step',
            title: step.title,
            subtitle: `${SECTION_LABEL[step.output]} · queued`,
            status: 'pending',
            section: step.output,
            bornAt: i,
            col: 2 + (depths.get(step.id) ?? 0),
          });
        }
        for (const step of event.steps) {
          const deps = step.dependsOn.filter((d) => ids.has(d));
          if (deps.length === 0) addEdge('mastermind', `step-${step.id}`);
          deps.forEach((d) => addEdge(`step-${d}`, `step-${step.id}`));
        }
        frontier = event.steps.filter((s) => !dependedOn.has(s.id)).map((s) => `step-${s.id}`);
        frontierIsReview = false;
        break;
      }
      case 'step_started':
        update(`step-${event.stepId}`, { status: 'working', subtitle: 'Workhorse drafting…' });
        break;
      case 'step_completed':
        update(`step-${event.stepId}`, {
          status: 'done',
          subtitle: `${event.itemCount} ${SECTION_LABEL[event.section].toLowerCase()} items`,
        });
        break;
      case 'review_completed': {
        const id = openReview(i);
        const errors = event.issues.filter((issue) => issue.severity === 'error').length;
        const blocking = event.risks.filter((r) => r.blocking).length;
        update(id, {
          status: event.passed ? 'done' : 'rejected',
          subtitle: event.passed
            ? 'Approved: all checks pass'
            : `Sent back ${event.sendBack.map((s) => SECTION_LABEL[s]).join(', ') || 'work'} · ${errors + blocking} issue${errors + blocking === 1 ? '' : 's'}`,
        });
        currentReviewId = null;
        break;
      }
      case 'revision_started': {
        const reviewId = `review-${reviewCount}`;
        const id = `fix-${reviewCount}-${event.section}`;
        if (!nodes.has(id)) {
          const reviewNode = nodes.get(reviewId);
          addNode({
            id,
            kind: 'fix',
            title: `Fix ${SECTION_LABEL[event.section].toLowerCase()}`,
            subtitle: `Round ${event.round} · Workhorse revising…`,
            status: 'working',
            section: event.section,
            bornAt: i,
            col: (reviewNode?.col ?? maxCol) + 1,
          });
          addEdge(reviewId, id, 'sendback');
          frontier = frontierIsReview ? [id] : [...frontier, id];
          frontierIsReview = false;
        }
        break;
      }
      case 'revision_completed':
        update(`fix-${reviewCount}-${event.section}`, {
          status: 'fixed',
          subtitle: `Round ${event.round} · fixed ✓`,
        });
        break;
      case 'run_completed':
      case 'run_failed': {
        const failed = event.type === 'run_failed';
        const verified = event.type === 'run_completed' && event.result.verified;
        addNode({
          id: 'final',
          kind: 'final',
          title: failed ? 'Run stopped' : verified ? 'Final plan · Verified ✓' : 'Final plan',
          subtitle: failed
            ? 'The agents hit a snag'
            : verified
              ? 'Every deterministic check passed'
              : 'Needs attention: see audit trail',
          status: verified ? 'done' : 'attention',
          bornAt: i,
          col: maxCol + 1,
        });
        frontier.forEach((source) => addEdge(source, 'final'));
        if (event.type === 'run_completed') update('mastermind', { status: 'done' });
        break;
      }
    }
  }

  // Layered layout: x by column, rows centred vertically within each column.
  const columns = new Map<number, string[]>();
  for (const node of nodes.values()) {
    columns.set(node.col, [...(columns.get(node.col) ?? []), node.id]);
  }
  const positioned: GraphNode[] = [];
  for (const node of nodes.values()) {
    const column = columns.get(node.col) ?? [node.id];
    const row = column.indexOf(node.id);
    const { col, ...rest } = node;
    positioned.push({
      ...rest,
      x: col * COLUMN_WIDTH,
      y: (row - (column.length - 1) / 2) * ROW_HEIGHT,
    });
  }
  const working = new Set(positioned.filter((n) => n.status === 'working').map((n) => n.id));
  return {
    nodes: positioned,
    edges: edges.map((edge) => ({ ...edge, active: working.has(edge.target) })),
  };
}

/** Number of items a plan holds for one section. */
function sectionCount(plan: PlanResult, section: Section): number {
  return plan[section].length;
}

/**
 * Rebuilds a plausible event stream from a saved plan (which stores no
 * events), so the replay scrubber still shows how the graph grew.
 */
export function eventsFromPlan(plan: PlanResult): StreamEvent[] {
  const events: StreamEvent[] = [];
  const push = (event: NewEvent) =>
    events.push({ ...event, seq: events.length, t: events.length * 800 } as StreamEvent);

  push({ type: 'run_started', agent: 'system', message: 'Loaded saved plan', cached: true });
  push({
    type: 'graph_created',
    agent: 'mastermind',
    message: `Mastermind assigned ${plan.steps.length} steps`,
    steps: plan.steps,
    constraints: plan.constraints,
    summary: plan.summary,
  });
  for (const step of plan.steps) {
    const sameSection = plan.steps.filter((s) => s.output === step.output).length;
    push({
      type: 'step_completed',
      agent: 'workhorse',
      message: `Workhorse completed “${step.title}”`,
      stepId: step.id,
      section: step.output,
      itemCount: Math.max(1, Math.round(sectionCount(plan, step.output) / sameSection)),
    });
  }

  const rounds = [...new Set(plan.audit.map((a) => a.round))].sort((a, b) => a - b);
  for (const round of rounds) {
    const entries = plan.audit.filter((a) => a.round === round);
    const sections = [
      ...new Set(
        entries
          .filter((a) => a.status === 'fixed')
          .map((a) => a.section)
          .filter((s): s is Section => s === 'schedule' || s === 'budget' || s === 'checklist'),
      ),
    ];
    push({
      type: 'review_completed',
      agent: 'devils_advocate',
      message: `Devil's Advocate flagged ${entries.length} issue${entries.length === 1 ? '' : 's'}`,
      round,
      passed: sections.length === 0,
      issues: entries.map(auditToIssue),
      risks: [],
      sendBack: sections,
    });
    for (const section of sections) {
      const fix = entries.find((a) => a.section === section && a.fix)?.fix ?? 'Revised';
      push({
        type: 'revision_started',
        agent: 'workhorse',
        message: `Workhorse revising ${section}`,
        round,
        section,
        feedback: [],
      });
      push({
        type: 'revision_completed',
        agent: 'workhorse',
        message: `Workhorse fixed ${section} ✓`,
        round,
        section,
        changes: fix,
      });
    }
  }
  if (rounds.length > 0) {
    push({
      type: 'review_completed',
      agent: 'devils_advocate',
      message: plan.verified ? "Devil's Advocate approved the plan" : 'Final review complete',
      round: rounds.length,
      passed: plan.verified,
      issues: [],
      risks: [],
      sendBack: [],
    });
  }
  push({
    type: 'run_completed',
    agent: 'system',
    message: plan.verified ? 'Plan verified ✓' : 'Plan ready (needs attention)',
    result: plan,
  });
  return events;
}

function auditToIssue(entry: AuditEntry): Issue {
  return {
    code: entry.code,
    check: 'budget',
    section: entry.section === 'general' ? 'graph' : entry.section,
    severity: entry.status === 'noted' ? 'warning' : 'error',
    message: entry.issue,
  };
}
