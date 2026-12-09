import type { LlmClient } from '../lib/llm.js';
import { inr } from '../lib/format.js';
import { todayIso } from '../lib/time.js';
import type { EventInput } from '../schemas/input.js';
import type { Step } from '../schemas/plan.js';
import type { NewEvent, PlanDraft, PlanResult, RunReceipt } from '../types.js';
import { budgetTotal, validateGraph } from '../validators/index.js';
import type { ReviewContext } from './devilsAdvocate.js';
import { emptyReceipt, finalizeResult } from './finalize.js';
import { planSteps } from './mastermind.js';
import { applySafetyNet, noteWarnings, reviewLoop, throwIfAborted } from './reviewLoop.js';
import { executeStep, normalizeSection, type WorkhorseContext } from './workhorse.js';

export { MAX_REVISION_ROUNDS } from './reviewLoop.js';
export { fitBudget } from './fitBudget.js';

export interface RunOptions {
  llm: LlmClient;
  input: EventInput;
  /** Receives each timeline event as it happens (streamed to the browser). */
  emit: (event: NewEvent) => void;
  today?: string;
  signal?: AbortSignal;
}

type Emit = RunOptions['emit'];

/** Workhorse runs one step, announcing its start and result on the timeline. */
async function runStep(ctx: WorkhorseContext & { emit: Emit }, step: Step, snapshot: PlanDraft) {
  const { emit } = ctx;
  const base = { agent: 'workhorse', stepId: step.id } as const;
  emit({ type: 'step_started', ...base, message: `Workhorse started "${step.title}"` });
  const { items } = await executeStep(ctx, step, snapshot);
  emit({
    type: 'step_completed',
    ...base,
    section: step.output,
    itemCount: items.length,
    message: `Workhorse drafted the ${step.output} (${items.length} items) for "${step.title}"`,
  });
  return { step, items };
}

/** Workhorse executes Mastermind's steps level by level; independent steps run in parallel. */
async function executeGraph(ctx: WorkhorseContext, steps: Step[], emit: Emit): Promise<PlanDraft> {
  const draft: PlanDraft = { schedule: [], budget: [], checklist: [] };
  const byId = new Map(steps.map((s) => [s.id, s]));
  for (const level of validateGraph(steps).levels) {
    throwIfAborted(ctx.signal);
    const snapshot = structuredClone(draft);
    const outputs = await Promise.all(
      level.map((id) => runStep({ ...ctx, emit }, byId.get(id)!, snapshot)),
    );
    // Merge in graph order (not completion order) so the result is deterministic.
    for (const { step, items } of outputs) {
      normalizeSection(draft, step.output, [...draft[step.output], ...items]);
    }
  }
  return draft;
}

/**
 * Wraps the client so every call reports rate-limit notices on the timeline
 * and adds its model and token usage to the run receipt.
 */
function meteredClient(base: LlmClient, emit: Emit, receipt: RunReceipt): LlmClient {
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
async function planGraph(llm: LlmClient, opts: RunOptions & { today: string }) {
  const { emit } = opts;
  emit({
    type: 'agent_thinking',
    agent: 'mastermind',
    message: 'Mastermind is breaking the event into steps…',
  });
  const plan = await planSteps(llm, opts.input, { today: opts.today, signal: opts.signal });
  const { steps, constraints, summary } = plan;
  const message = `Mastermind assigned ${steps.length} steps to Workhorse`;
  emit({ type: 'graph_created', agent: 'mastermind', steps, constraints, summary, message });
  return plan;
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

  const plan = await planGraph(llm, { ...options, today });
  const work: WorkhorseContext = { llm, input, today, constraints: plan.constraints, signal };
  const draft = await executeGraph(work, plan.steps, emit);
  const review: ReviewContext = { llm, input, today, steps: plan.steps, signal };
  const loop = { review, work, draft, emit };
  const state = await reviewLoop(loop);
  await applySafetyNet(loop, state);
  noteWarnings(state);

  const { summary, steps, constraints } = plan;
  const result: PlanResult = {
    ...{ input, summary, steps, constraints, ...draft },
    ...{ risks: state.risks, checks: state.review.checks, audit: state.audit, rounds: state.round },
    verified: state.review.checks.every((c) => c.passed),
    ...{ model: llm.model, source: 'ai', generatedAt: new Date().toISOString() },
    durationMs: Date.now() - startedAt,
  };
  return finalizeResult(result, receipt, today);
}

/** Final timeline line for a finished run. */
export function completionMessage(result: PlanResult): string {
  const allocated = inr(budgetTotal(result.budget));
  const caught = result.audit.filter((a) => a.status !== 'noted').length;
  const unresolved = result.audit.filter((a) => a.status === 'unresolved').length;
  return result.verified
    ? `Plan verified ✓ ${allocated} allocated, ${caught} issue(s) caught and fixed in ${result.rounds} revision round(s)`
    : `Plan ready with ${unresolved} unresolved issue(s) after ${result.rounds} revision round(s); review before use`;
}
