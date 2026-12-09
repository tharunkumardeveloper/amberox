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

export type EdgeKind = 'flow' | 'sendback' | 'pending';

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  /** flow = dependency, sendback = review sent work back, pending = waiting on the final plan. */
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

/** Rendered node size (px); the layout grid is derived from it. */
export const NODE_WIDTH = 190;
export const NODE_HEIGHT = 70;
export const COLUMN_WIDTH = NODE_WIDTH + 44;
export const ROW_HEIGHT = NODE_HEIGHT + 16;

/**
 * Longest dependency chain length for every step (roots have depth 0), plus
 * the dependency list with self-references, unknown ids and cycle back-edges
 * removed, so every kept edge points strictly "forward" in the layout.
 */
function stepLayering(steps: Step[]): { depth: Map<string, number>; deps: Map<string, string[]> } {
  const byId = new Map(steps.map((s) => [s.id, s]));
  const depth = new Map<string, number>();
  const visit = (id: string, trail: Set<string>): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    const step = byId.get(id);
    if (!step || trail.has(id)) return -1;
    trail.add(id);
    const value = Math.max(
      0,
      ...step.dependsOn.filter((d) => d !== id && byId.has(d)).map((d) => visit(d, trail) + 1),
    );
    trail.delete(id);
    depth.set(id, value);
    return value;
  };
  steps.forEach((s) => visit(s.id, new Set()));
  const deps = new Map<string, string[]>();
  for (const step of steps) {
    const own = depth.get(step.id) ?? 0;
    deps.set(
      step.id,
      [...new Set(step.dependsOn)].filter(
        (d) => d !== step.id && byId.has(d) && (depth.get(d) ?? 0) < own,
      ),
    );
  }
  return { depth, deps };
}

type DraftNode = Omit<GraphNode, 'x' | 'y'> & { col: number };

type EventOf<T extends StreamEvent['type']> = Extract<StreamEvent, { type: T }>;

/** Subtitle of the brief node: where the run came from. */
function briefSubtitle(event: EventOf<'run_started'>): string {
  if (event.recorded) return 'Recorded real run';
  return event.cached ? 'Replayed from cache' : 'Your inputs, treated as data';
}

/** Title, subtitle and status of the final node once the run ends. */
function finalPatch(event: EventOf<'run_completed'> | EventOf<'run_failed'>): Partial<GraphNode> {
  if (event.type === 'run_failed') {
    return { title: 'Run stopped', subtitle: 'The agents hit a snag', status: 'attention' };
  }
  return event.result.verified
    ? {
        title: 'Final plan · Verified ✓',
        subtitle: 'Every deterministic check passed',
        status: 'done',
      }
    : { title: 'Final plan', subtitle: 'Needs attention: see audit trail', status: 'attention' };
}

/** One-line outcome of a Devil's Advocate review. */
function reviewSubtitle(event: EventOf<'review_completed'>): string {
  if (event.passed) return 'Approved: all checks pass';
  const errors = event.issues.filter((issue) => issue.severity === 'error').length;
  const found = errors + event.risks.filter((r) => r.blocking).length;
  const sections = event.sendBack.map((s) => SECTION_LABEL[s]).join(', ') || 'work';
  return `Sent back ${sections} · ${found} issue${found === 1 ? '' : 's'}`;
}

/**
 * Incrementally builds the graph from stream events. Each event type has its
 * own small handler; `frontier` is the set of nodes the next stage connects from.
 */
class GraphBuilder {
  readonly nodes = new Map<string, DraftNode>();
  readonly edges: GraphEdge[] = [];
  private maxCol = 1;
  private frontier: string[] = [];
  private frontierIsReview = false;
  private reviewCount = 0;
  private currentReviewId: string | null = null;
  private final: DraftNode | null = null;

  apply(event: StreamEvent, index: number) {
    switch (event.type) {
      case 'run_started':
        return this.onStart(event, index);
      case 'agent_thinking':
        if (event.agent === 'devils_advocate') this.openReview(index);
        return;
      case 'graph_created':
        return this.onGraph(event, index);
      case 'step_started':
        return this.update(`step-${event.stepId}`, {
          status: 'working',
          subtitle: 'Workhorse drafting…',
        });
      case 'step_completed':
        return this.update(`step-${event.stepId}`, {
          status: 'done',
          subtitle: `${event.itemCount} ${SECTION_LABEL[event.section].toLowerCase()} items`,
        });
      case 'review_completed':
        return this.onReviewDone(event, index);
      case 'revision_started':
        return this.onRevisionStart(event, index);
      case 'revision_completed':
        return this.update(`fix-${this.reviewCount}-${event.section}`, {
          status: 'fixed',
          subtitle: `Round ${event.round} · fixed ✓`,
        });
      default:
        return this.onFinish(event, index);
    }
  }

  private addNode(node: DraftNode) {
    this.nodes.set(node.id, node);
    this.maxCol = Math.max(this.maxCol, node.col);
  }

  private addEdge(source: string, target: string, kind: EdgeKind = 'flow') {
    const id = `${source}->${target}`;
    if (this.nodes.has(source) && this.nodes.has(target) && !this.edges.some((e) => e.id === id)) {
      this.edges.push({ id, source, target, kind, active: false });
    }
  }

  private update(id: string, patch: Partial<GraphNode>) {
    const node = id === 'final' ? this.final : this.nodes.get(id);
    if (node) Object.assign(node, patch);
  }

  /** Ensures a review node exists for the review currently in progress. */
  private openReview(index: number): string {
    if (this.currentReviewId) return this.currentReviewId;
    this.reviewCount += 1;
    const id = `review-${this.reviewCount}`;
    this.addNode({
      id,
      kind: 'review',
      title: `Devil's Advocate · Review ${this.reviewCount}`,
      subtitle: 'Checking budget, timings, coverage…',
      status: 'working',
      bornAt: index,
      col: this.maxCol + 1,
    });
    this.frontier.forEach((source) => this.addEdge(source, id));
    this.frontier = [id];
    this.frontierIsReview = true;
    this.currentReviewId = id;
    return id;
  }

  private onStart(event: EventOf<'run_started'>, index: number) {
    const base = { bornAt: index, status: 'done' as NodeStatus };
    this.addNode({
      ...base,
      id: 'brief',
      kind: 'brief',
      title: 'Event brief',
      subtitle: briefSubtitle(event),
      col: 0,
    });
    this.addNode({
      ...base,
      id: 'mastermind',
      kind: 'mastermind',
      title: 'Mastermind',
      subtitle: 'Breaking the job into steps…',
      status: 'working',
      col: 1,
    });
    this.addEdge('brief', 'mastermind');
    this.frontier = ['mastermind'];
    this.final = {
      ...base,
      id: 'final',
      kind: 'final',
      title: 'Final plan',
      subtitle: 'Waiting for the trio…',
      status: 'pending',
      col: 0,
    };
  }

  private onGraph(event: EventOf<'graph_created'>, index: number) {
    this.update('mastermind', { status: 'done', subtitle: `Assigned ${event.steps.length} steps` });
    const { depth, deps } = stepLayering(event.steps);
    const base = this.maxCol + 1;
    for (const step of event.steps.filter((s) => !this.nodes.has(`step-${s.id}`))) {
      this.addNode({
        id: `step-${step.id}`,
        kind: 'step',
        title: step.title,
        subtitle: `${SECTION_LABEL[step.output]} · queued`,
        status: 'pending',
        section: step.output,
        bornAt: index,
        col: base + (depth.get(step.id) ?? 0),
      });
    }
    this.linkSteps(event.steps, deps);
  }

  /** Roots hang off the current frontier; leaves become the new frontier. */
  private linkSteps(steps: Step[], deps: Map<string, string[]>) {
    const dependedOn = new Set<string>();
    for (const step of steps) {
      const mine = deps.get(step.id) ?? [];
      if (mine.length === 0)
        this.frontier.forEach((source) => this.addEdge(source, `step-${step.id}`));
      for (const d of mine) {
        dependedOn.add(d);
        this.addEdge(`step-${d}`, `step-${step.id}`);
      }
    }
    const leaves = steps.filter((s) => !dependedOn.has(s.id)).map((s) => `step-${s.id}`);
    if (leaves.length > 0) {
      this.frontier = [...new Set(leaves)];
      this.frontierIsReview = false;
    }
  }

  private onReviewDone(event: EventOf<'review_completed'>, index: number) {
    const id = this.openReview(index);
    this.update(id, {
      status: event.passed ? 'done' : 'rejected',
      subtitle: reviewSubtitle(event),
    });
    this.currentReviewId = null;
  }

  private onRevisionStart(event: EventOf<'revision_started'>, index: number) {
    const reviewId = `review-${this.reviewCount}`;
    const id = `fix-${this.reviewCount}-${event.section}`;
    if (this.nodes.has(id)) return;
    const reviewNode = this.nodes.get(reviewId);
    // A fix always hangs off the review that requested it; if no review
    // exists (unexpected order), it continues from the current frontier.
    const sources = reviewNode ? [reviewId] : this.frontier;
    this.addNode({
      id,
      kind: 'fix',
      title: `Fix ${SECTION_LABEL[event.section].toLowerCase()}`,
      subtitle: `Round ${event.round} · Workhorse revising…`,
      status: 'working',
      section: event.section,
      bornAt: index,
      col: (reviewNode?.col ?? this.maxCol) + 1,
    });
    sources.forEach((source) => this.addEdge(source, id, reviewNode ? 'sendback' : 'flow'));
    this.frontier = reviewNode && !this.frontierIsReview ? [...this.frontier, id] : [id];
    this.frontierIsReview = false;
  }

  private onFinish(event: EventOf<'run_completed'> | EventOf<'run_failed'>, index: number) {
    this.update('final', { ...finalPatch(event), bornAt: index });
    if (event.type === 'run_completed') this.update('mastermind', { status: 'done' });
  }

  /** The final plan sits one column after everything else and collects the frontier. */
  closeFinal() {
    if (!this.final) return;
    this.addNode({ ...this.final, col: this.maxCol + 1 });
    const kind = this.final.status === 'pending' ? 'pending' : 'flow';
    this.frontier.forEach((source) => this.addEdge(source, 'final', kind));
  }
}

/** Layered layout: x by column, rows centred vertically within each column. */
function layout(nodes: DraftNode[]): GraphNode[] {
  const columns = new Map<number, string[]>();
  for (const node of nodes) columns.set(node.col, [...(columns.get(node.col) ?? []), node.id]);
  return nodes.map(({ col, ...rest }) => {
    const column = columns.get(col) ?? [rest.id];
    const row = column.indexOf(rest.id);
    return { ...rest, x: col * COLUMN_WIDTH, y: (row - (column.length - 1) / 2) * ROW_HEIGHT };
  });
}

/**
 * Rebuilds the task graph as it looked after `events[0..upTo]` (inclusive).
 * Pure and deterministic: the live view, the replay scrubber and saved plans
 * all call this, so "the graph growing over time" is just a slider over upTo.
 *
 * Connectivity guarantee (tested for every prefix of a run): every node except
 * the brief has an incoming edge and every node except the final plan has an
 * outgoing edge. A "Final plan" node is present from the first event, and the
 * current frontier always flows into it, so nothing ever dangles mid-run.
 */
export function buildGraph(events: StreamEvent[], upTo: number = events.length - 1): GraphState {
  const builder = new GraphBuilder();
  events.slice(0, Math.min(upTo, events.length - 1) + 1).forEach((e, i) => builder.apply(e, i));
  builder.closeFinal();
  const positioned = layout([...builder.nodes.values()]);
  const working = new Set(positioned.filter((n) => n.status === 'working').map((n) => n.id));
  return {
    nodes: positioned,
    edges: builder.edges.map((edge) => ({ ...edge, active: working.has(edge.target) })),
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

  pushAuditRounds(plan, push);
  push({
    type: 'run_completed',
    agent: 'system',
    message: plan.verified ? 'Plan verified ✓' : 'Plan ready (needs attention)',
    result: plan,
  });
  return events;
}

/** Sections Workhorse fixed in one review round, per the audit trail. */
function fixedSections(entries: AuditEntry[]): Section[] {
  const sections = entries
    .filter((a) => a.status === 'fixed')
    .map((a) => a.section)
    .filter((s): s is Section => s === 'schedule' || s === 'budget' || s === 'checklist');
  return [...new Set(sections)];
}

/** Replays each audit round as review → revision events (for saved plans). */
function pushAuditRounds(plan: PlanResult, push: (event: NewEvent) => void) {
  const rounds = [...new Set(plan.audit.map((a) => a.round))].sort((a, b) => a - b);
  for (const round of rounds) {
    const entries = plan.audit.filter((a) => a.round === round);
    const sections = fixedSections(entries);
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
      const changes = entries.find((a) => a.section === section && a.fix)?.fix ?? 'Revised';
      const base = { agent: 'workhorse' as const, round, section };
      push({
        ...base,
        type: 'revision_started',
        message: `Workhorse revising ${section}`,
        feedback: [],
      });
      push({
        ...base,
        type: 'revision_completed',
        message: `Workhorse fixed ${section} ✓`,
        changes,
      });
    }
  }
  if (rounds.length === 0) return;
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

function auditToIssue(entry: AuditEntry): Issue {
  return {
    code: entry.code,
    check: 'budget',
    section: entry.section === 'general' ? 'graph' : entry.section,
    severity: entry.status === 'noted' ? 'warning' : 'error',
    message: entry.issue,
  };
}
