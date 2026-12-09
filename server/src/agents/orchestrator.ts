import type { LlmClient } from '../lib/llm.js';
import { inr } from '../lib/format.js';
import { todayIso } from '../lib/time.js';
import type { EventInput } from '../schemas/input.js';
import type { Risk, Section, Step } from '../schemas/plan.js';
import type { AuditEntry, Issue, NewEvent, PlanDraft, PlanResult, RunReceipt } from '../types.js';
import {
  budgetTotal,
  CONTINGENCY_MIN,
  isReserve,
  reserveTotal,
  validateGraph,
} from '../validators/index.js';
import { emptyReceipt, finalizeResult } from './finalize.js';
import { aiBlockingRisks, reviewPlan, type Review, type ReviewContext } from './devilsAdvocate.js';
import { planSteps } from './mastermind.js';
import {
  executeStep,
  normalizeSection,
  reviseSection,
  type WorkhorseContext,
} from './workhorse.js';

/** Devil's Advocate may send work back at most this many times. */
export const MAX_REVISION_ROUNDS = 2;

export interface RunOptions {
  llm: LlmClient;
  input: EventInput;
  /** Receives each timeline event as it happens (streamed to the browser). */
  emit: (event: NewEvent) => void;
  today?: string;
  signal?: AbortSignal;
}

/** Codes that can occur several times per review, so they are matched by message. */
const PER_INSTANCE_CODES = new Set([
  'checklist.missing_essential',
  'schedule.overlap',
  'schedule.out_of_window',
  'schedule.invalid_range',
  'budget.non_positive',
]);

const sameIssue = (entry: AuditEntry, issue: Issue) =>
  entry.code === issue.code &&
  entry.section === issue.section &&
  (!PER_INSTANCE_CODES.has(issue.code) || entry.issue === issue.message);

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('Run cancelled by client');
}

/** Workhorse executes Mastermind's steps level by level; independent steps run in parallel. */
async function executeGraph(
  ctx: WorkhorseContext,
  steps: Step[],
  emit: RunOptions['emit'],
): Promise<PlanDraft> {
  const draft: PlanDraft = { schedule: [], budget: [], checklist: [] };
  const byId = new Map(steps.map((s) => [s.id, s]));

  for (const level of validateGraph(steps).levels) {
    throwIfAborted(ctx.signal);
    const snapshot = structuredClone(draft);
    const outputs = await Promise.all(
      level.map(async (id) => {
        const step = byId.get(id)!;
        emit({
          type: 'step_started',
          agent: 'workhorse',
          stepId: id,
          message: `Workhorse started "${step.title}"`,
        });
        const result = await executeStep(ctx, step, snapshot);
        emit({
          type: 'step_completed',
          agent: 'workhorse',
          stepId: id,
          section: step.output,
          itemCount: result.items.length,
          message: `Workhorse drafted the ${step.output} (${result.items.length} items) for "${step.title}"`,
        });
        return { step, items: result.items };
      }),
    );
    // Merge in graph order (not completion order) so the result is deterministic.
    for (const { step, items } of outputs) {
      normalizeSection(draft, step.output, [...draft[step.output], ...items]);
    }
  }
  return draft;
}

/** Short timeline line describing a review outcome. */
function reviewMessage(review: Review, round: number): string {
  const passedCount = review.checks.filter((c) => c.passed).length;
  if (review.passed) {
    return round === 0
      ? `Devil's Advocate approved the plan: ${passedCount}/${review.checks.length} checks pass ✓`
      : `Devil's Advocate re-checked round ${round}: ${passedCount}/${review.checks.length} checks pass ✓`;
  }
  const first = review.sendBack[0];
  const reason = review.feedback[first]?.[0] ?? 'issues found';
  const more = review.sendBack.length > 1 ? ` (+ ${review.sendBack.slice(1).join(', ')})` : '';
  return `Devil's Advocate rejected the ${first}: ${reason}${more}`;
}

/** Everything one review round needs to read and update. */
interface LoopState {
  audit: AuditEntry[];
  risks: Risk[];
  review: Review;
  round: number;
}

/**
 * Wraps the client so every call reports rate-limit notices on the timeline
 * and adds its model and token usage to the run receipt.
 */
function meteredClient(base: LlmClient, emit: RunOptions['emit'], receipt: RunReceipt): LlmClient {
  const models = new Set<string>();
  return {
    model: base.model,
    generateJson: (request) =>
      base.generateJson({
        ...request,
        notify: (message) => emit({ type: 'agent_thinking', agent: 'system', message }),
        onUsage: ({ model, tokens }) => {
          receipt.aiCalls += 1;
          receipt.tokens += tokens;
          models.add(model);
          receipt.models = [...models];
        },
      }),
  };
}

/** Step 1: Mastermind turns the brief into a dependency graph of steps. */
async function planGraph(llm: LlmClient, input: EventInput, today: string, opts: RunOptions) {
  opts.emit({
    type: 'agent_thinking',
    agent: 'mastermind',
    message: 'Mastermind is breaking the event into steps…',
  });
  const plan = await planSteps(llm, input, today, opts.signal);
  opts.emit({
    type: 'graph_created',
    agent: 'mastermind',
    steps: plan.steps,
    constraints: plan.constraints,
    summary: plan.summary,
    message: `Mastermind assigned ${plan.steps.length} steps to Workhorse`,
  });
  return plan;
}

/** Marks earlier validator issues that disappeared as fixed, and records new ones. */
function trackValidatorIssues(audit: AuditEntry[], review: Review, round: number) {
  for (const entry of audit) {
    const stillThere = review.blocking.some((i) => sameIssue(entry, i));
    if (entry.source === 'validator' && entry.status === 'unresolved' && !stillThere) {
      entry.status = 'fixed';
    }
  }
  for (const issue of review.blocking) {
    if (!audit.some((e) => e.status === 'unresolved' && sameIssue(e, issue))) {
      audit.push({
        round,
        section: issue.section,
        source: 'validator',
        code: issue.code,
        issue: issue.message,
        status: 'unresolved',
      });
    }
  }
}

/** Adds the AI review's blocking risks to the audit trail (first round only). */
function recordAiRisks(audit: AuditEntry[], risks: Risk[], round: number) {
  for (const risk of aiBlockingRisks(risks)) {
    audit.push({
      round,
      section: risk.section,
      source: 'ai_review',
      code: `ai.${risk.severity}`,
      issue: risk.issue,
      status: 'unresolved',
    });
  }
}

/** Records Workhorse's fix on the audit entries of one section. */
function markRevised(audit: AuditEntry[], section: Section, changes: string) {
  for (const entry of audit) {
    if (entry.section !== section || entry.status !== 'unresolved') continue;
    entry.fix = changes;
    if (entry.source === 'ai_review') entry.status = 'fixed';
  }
}

/** Workhorse fixes every section Devil's Advocate sent back, in parallel. */
async function reviseSections(
  ctx: WorkhorseContext,
  draft: PlanDraft,
  state: LoopState,
  emit: RunOptions['emit'],
) {
  const { review, round, audit } = state;
  await Promise.all(
    review.sendBack.map(async (section: Section) => {
      const feedback = review.feedback[section] ?? [];
      emit({
        type: 'revision_started',
        agent: 'workhorse',
        round,
        section,
        feedback,
        message: `Workhorse is fixing the ${section} (${feedback.length} issue${feedback.length === 1 ? '' : 's'})`,
      });
      const revision = await reviseSection(ctx, section, draft[section], feedback);
      normalizeSection(draft, section, revision.items);
      markRevised(audit, section, revision.changes);
      emit({
        type: 'revision_completed',
        agent: 'workhorse',
        round,
        section,
        changes: revision.changes,
        message: `Workhorse fixed the ${section} ✓ ${revision.changes}`,
      });
    }),
  );
}

/** One Devil's Advocate pass: review, update the audit trail, stream the verdict. */
async function reviewRound(
  reviewCtx: ReviewContext,
  draft: PlanDraft,
  state: LoopState,
  emit: RunOptions['emit'],
) {
  const { round } = state;
  emit({
    type: 'agent_thinking',
    agent: 'devils_advocate',
    message:
      round === 0
        ? "Devil's Advocate is running 5 checks and hunting for risks…"
        : `Devil's Advocate is re-checking the fixes (round ${round})…`,
  });
  state.review = await reviewPlan(reviewCtx, draft, round === 0);
  if (round === 0) state.risks = state.review.risks;
  trackValidatorIssues(state.audit, state.review, round);
  if (round === 0) recordAiRisks(state.audit, state.risks, round);
  emit({
    type: 'review_completed',
    agent: 'devils_advocate',
    round,
    passed: state.review.passed,
    issues: state.review.checks.flatMap((c) => c.issues),
    risks: round === 0 ? state.risks : [],
    sendBack: state.review.sendBack,
    message: reviewMessage(state.review, round),
  });
}

/** Steps 3–4: review → send back → fix, until it passes or the rounds run out. */
async function reviewLoop(
  reviewCtx: ReviewContext,
  ctx: WorkhorseContext,
  draft: PlanDraft,
  emit: RunOptions['emit'],
): Promise<LoopState> {
  const state = { audit: [], risks: [], round: 0 } as unknown as LoopState;
  for (;;) {
    throwIfAborted(reviewCtx.signal);
    await reviewRound(reviewCtx, draft, state, emit);
    if (state.review.passed || state.round === MAX_REVISION_ROUNDS) return state;
    state.round++;
    await reviseSections(ctx, draft, state, emit);
  }
}

/**
 * Safety net: never ship an overspent plan. If Workhorse still could not fit
 * the budget after the last round, code trims it and records that openly.
 */
async function applySafetyNet(
  reviewCtx: ReviewContext,
  draft: PlanDraft,
  state: LoopState,
  emit: RunOptions['emit'],
) {
  if (!state.review.blocking.some((i) => i.code === 'budget.over_total')) return;
  const fix = fitBudget(draft, reviewCtx.input.budget);
  emit({ type: 'agent_thinking', agent: 'devils_advocate', message: `Safety net: ${fix}` });
  state.review = await reviewPlan(reviewCtx, draft, false);
  for (const entry of state.audit) {
    const overspent = entry.code === 'budget.over_total' && entry.status === 'unresolved';
    if (overspent && !state.review.blocking.some((i) => sameIssue(entry, i))) {
      entry.status = 'fixed';
      entry.fix = `Safety net (code): ${fix}`;
    }
  }
}

/** Non-blocking warnings go into the audit trail as "noted". */
function noteWarnings({ audit, review, round }: LoopState) {
  for (const issue of review.checks.flatMap((c) => c.issues)) {
    if (issue.severity !== 'warning') continue;
    audit.push({
      round,
      section: issue.section,
      source: 'validator',
      code: issue.code,
      issue: issue.message,
      status: 'noted',
    });
  }
}

/**
 * Runs the full agent trio:
 * 1. Mastermind builds a dependency graph of steps.
 * 2. Workhorse executes the steps in topological order.
 * 3. Devil's Advocate runs code validators (+ an AI risk review on round 0)
 *    and sends failing sections back; Workhorse fixes them. At most
 *    MAX_REVISION_ROUNDS rounds, then the plan is returned with its audit
 *    trail, readiness score and run receipt. `verified` is true only if every
 *    deterministic check passes.
 */
export async function runPlanner(options: RunOptions): Promise<PlanResult> {
  const { input, emit, today = todayIso(), signal } = options;
  const startedAt = Date.now();
  const receipt = emptyReceipt();
  const llm = meteredClient(options.llm, emit, receipt);

  const plan = await planGraph(llm, input, today, options);
  const ctx: WorkhorseContext = { llm, input, today, constraints: plan.constraints, signal };
  const draft = await executeGraph(ctx, plan.steps, emit);
  const reviewCtx: ReviewContext = { llm, input, today, steps: plan.steps, signal };
  const state = await reviewLoop(reviewCtx, ctx, draft, emit);
  await applySafetyNet(reviewCtx, draft, state, emit);
  noteWarnings(state);

  const result: PlanResult = {
    input,
    summary: plan.summary,
    steps: plan.steps,
    constraints: plan.constraints,
    ...draft,
    risks: state.risks,
    checks: state.review.checks,
    audit: state.audit,
    verified: state.review.checks.every((c) => c.passed),
    rounds: state.round,
    model: llm.model,
    source: 'ai',
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
  };
  return finalizeResult(result, receipt, today);
}

/** Trims reserve lines, but never below the required contingency share. */
function trimReserve(draft: PlanDraft, limit: number, excess: number, changes: string[]): number {
  let room = reserveTotal(draft.budget, limit) - Math.ceil(limit * CONTINGENCY_MIN.required);
  for (const line of draft.budget.filter(isReserve)) {
    const cut = Math.min(excess, line.amount - 1, Math.max(0, room));
    if (cut <= 0) continue;
    line.amount -= cut;
    excess -= cut;
    room -= cut;
    changes.push(`trimmed ${line.category} by ${inr(cut)}`);
  }
  return excess;
}

/**
 * Deterministically brings the budget within the limit: trims reserve lines
 * (contingency, buffer) down to the required 5% first, then scales the other
 * lines down proportionally. Returns a human-readable description of the change.
 */
export function fitBudget(draft: PlanDraft, limit: number): string {
  const changes: string[] = [];
  const excess = trimReserve(draft, limit, budgetTotal(draft.budget) - limit, changes);
  if (excess > 0) {
    const others = draft.budget.filter((l) => !isReserve(l));
    const target = limit - budgetTotal(draft.budget.filter(isReserve));
    const factor = Math.max(0, target) / Math.max(1, budgetTotal(others));
    for (const line of others) line.amount = Math.max(1, Math.floor(line.amount * factor));
    changes.push(`scaled the other lines by ${Math.round(factor * 1000) / 10}%`);
  }
  return `${changes.join(', then ')} so the plan fits the ${inr(limit)} budget (now ${inr(budgetTotal(draft.budget))}).`;
}

/** Final timeline line for a finished run. */
export function completionMessage(result: PlanResult): string {
  const allocated = inr(budgetTotal(result.budget));
  const caught = result.audit.filter((a) => a.status !== 'noted').length;
  return result.verified
    ? `Plan verified ✓ ${allocated} allocated, ${caught} issue(s) caught and fixed in ${result.rounds} revision round(s)`
    : `Plan ready with ${result.audit.filter((a) => a.status === 'unresolved').length} unresolved issue(s) after ${result.rounds} revision round(s); review before use`;
}
