import type { LlmClient } from '../lib/llm.js';
import { inr } from '../lib/format.js';
import { todayIso } from '../lib/time.js';
import type { EventInput } from '../schemas/input.js';
import type { Section, Step } from '../schemas/plan.js';
import type { AuditEntry, Issue, NewEvent, PlanDraft, PlanResult } from '../types.js';
import { budgetTotal, validateGraph } from '../validators/index.js';
import { aiBlockingRisks, reviewPlan, type Review } from './devilsAdvocate.js';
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

/**
 * Runs the full agent trio:
 * 1. Mastermind builds a dependency graph of steps.
 * 2. Workhorse executes the steps in topological order.
 * 3. Devil's Advocate runs code validators (+ an AI risk review on round 0)
 *    and sends failing sections back; Workhorse fixes them. At most
 *    MAX_REVISION_ROUNDS rounds, then the plan is returned with its audit
 *    trail. `verified` is true only if every deterministic check passes.
 */
export async function runPlanner({
  llm: baseLlm,
  input,
  emit,
  today = todayIso(),
  signal,
}: RunOptions): Promise<PlanResult> {
  const startedAt = Date.now();
  // Surface client notices (e.g. rate-limit waits) on the live timeline.
  const llm: LlmClient = {
    model: baseLlm.model,
    generateJson: (request) =>
      baseLlm.generateJson({
        ...request,
        notify: (message) => emit({ type: 'agent_thinking', agent: 'system', message }),
      }),
  };

  emit({
    type: 'agent_thinking',
    agent: 'mastermind',
    message: 'Mastermind is breaking the event into steps…',
  });
  const plan = await planSteps(llm, input, today, signal);
  emit({
    type: 'graph_created',
    agent: 'mastermind',
    steps: plan.steps,
    constraints: plan.constraints,
    summary: plan.summary,
    message: `Mastermind assigned ${plan.steps.length} steps to Workhorse`,
  });

  const ctx: WorkhorseContext = { llm, input, today, constraints: plan.constraints, signal };
  const draft = await executeGraph(ctx, plan.steps, emit);

  const audit: AuditEntry[] = [];
  const reviewCtx = { llm, input, today, steps: plan.steps, signal };
  let review: Review;
  let risks: Review['risks'] = [];
  let round = 0;

  for (;;) {
    throwIfAborted(signal);
    emit({
      type: 'agent_thinking',
      agent: 'devils_advocate',
      message:
        round === 0
          ? "Devil's Advocate is running 5 checks and hunting for risks…"
          : `Devil's Advocate is re-checking the fixes (round ${round})…`,
    });
    review = await reviewPlan(reviewCtx, draft, round === 0);
    if (round === 0) risks = review.risks;

    // Validator issues from earlier rounds that no longer appear are now fixed.
    for (const entry of audit) {
      if (entry.source === 'validator' && entry.status === 'unresolved') {
        if (!review.blocking.some((i) => sameIssue(entry, i))) entry.status = 'fixed';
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
    if (round === 0) {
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

    emit({
      type: 'review_completed',
      agent: 'devils_advocate',
      round,
      passed: review.passed,
      issues: review.checks.flatMap((c) => c.issues),
      risks: round === 0 ? risks : [],
      sendBack: review.sendBack,
      message: reviewMessage(review, round),
    });

    if (review.passed || round === MAX_REVISION_ROUNDS) break;
    round++;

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
        for (const entry of audit) {
          if (entry.section === section && entry.status === 'unresolved')
            entry.fix = revision.changes;
          if (
            entry.section === section &&
            entry.source === 'ai_review' &&
            entry.status === 'unresolved'
          ) {
            entry.status = 'fixed';
          }
        }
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

  // Safety net: never ship an overspent plan. If Workhorse still could not fit
  // the budget after the last round, code trims it and records that openly.
  if (review.blocking.some((i) => i.code === 'budget.over_total')) {
    const fix = fitBudget(draft, input.budget);
    emit({ type: 'agent_thinking', agent: 'devils_advocate', message: `Safety net: ${fix}` });
    review = await reviewPlan(reviewCtx, draft, false);
    for (const entry of audit) {
      if (
        entry.code === 'budget.over_total' &&
        entry.status === 'unresolved' &&
        !review.blocking.some((i) => sameIssue(entry, i))
      ) {
        entry.status = 'fixed';
        entry.fix = `Safety net (code): ${fix}`;
      }
    }
  }

  for (const check of review.checks) {
    for (const issue of check.issues.filter((i) => i.severity === 'warning')) {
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

  const verified = review.checks.every((c) => c.passed);
  return {
    input,
    summary: plan.summary,
    steps: plan.steps,
    constraints: plan.constraints,
    ...draft,
    risks,
    checks: review.checks,
    audit,
    verified,
    rounds: round,
    model: llm.model,
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
  };
}

const RESERVE_RE = /contingenc|buffer|reserve|misc/i;

/**
 * Deterministically brings the budget within the limit: trims reserve lines
 * (contingency, buffer, misc) first, then scales the remaining lines down
 * proportionally. Returns a human-readable description of what changed.
 */
export function fitBudget(draft: PlanDraft, limit: number): string {
  let excess = budgetTotal(draft.budget) - limit;
  const changes: string[] = [];
  for (const line of draft.budget.filter((l) => RESERVE_RE.test(l.category))) {
    if (excess <= 0) break;
    const cut = Math.min(excess, line.amount - 1);
    line.amount -= cut;
    excess -= cut;
    changes.push(`trimmed ${line.category} by ${inr(cut)}`);
  }
  if (excess > 0) {
    const factor = limit / budgetTotal(draft.budget);
    for (const line of draft.budget) line.amount = Math.max(1, Math.floor(line.amount * factor));
    changes.push(`scaled every line by ${Math.round(factor * 1000) / 10}%`);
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
