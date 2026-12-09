import { SECTION_LABEL } from './format';
import { stepLayering } from './graphLayering';
import type { Step, StreamEvent } from '../types';
import type {
  DraftNode,
  EdgeKind,
  EventOf,
  GraphEdge,
  GraphNode,
  NodeKind,
  NodeStatus,
} from './graphTypes';

type ProgressEvent =
  | EventOf<'step_started'>
  | EventOf<'step_completed'>
  | EventOf<'revision_completed'>
  | EventOf<'run_completed'>
  | EventOf<'run_failed'>;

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
export class GraphBuilder {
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
      case 'review_completed':
        return this.onReviewDone(event, index);
      case 'revision_started':
        return this.onRevisionStart(event, index);
      default:
        return this.onProgress(event, index);
    }
  }

  /** Step and fix progress, or the end of the run. */
  private onProgress(event: ProgressEvent, index: number) {
    if (event.type === 'step_started') {
      this.update(`step-${event.stepId}`, { status: 'working', subtitle: 'Workhorse drafting…' });
    } else if (event.type === 'step_completed') {
      const subtitle = `${event.itemCount} ${SECTION_LABEL[event.section].toLowerCase()} items`;
      this.update(`step-${event.stepId}`, { status: 'done', subtitle });
    } else if (event.type === 'revision_completed') {
      const subtitle = `Round ${event.round} · fixed ✓`;
      this.update(`fix-${this.reviewCount}-${event.section}`, { status: 'fixed', subtitle });
    } else {
      this.onFinish(event, index);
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
    const node = (id: NodeKind, status: NodeStatus, [title, subtitle]: [string, string]) => ({
      ...{ id, kind: id, title, subtitle, status },
      ...{ bornAt: index, col: id === 'mastermind' ? 1 : 0 },
    });
    this.addNode(node('brief', 'done', ['Event brief', briefSubtitle(event)]));
    this.addNode(node('mastermind', 'working', ['Mastermind', 'Breaking the job into steps…']));
    this.addEdge('brief', 'mastermind');
    this.frontier = ['mastermind'];
    this.final = node('final', 'pending', ['Final plan', 'Waiting for the trio…']);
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
