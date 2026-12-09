import { callAgentJson } from '../lib/agentJson.js';
import type { LlmClient } from '../lib/llm.js';
import { buildReviewPrompt, DEVILS_ADVOCATE_SYSTEM } from '../prompts/devilsAdvocate.js';
import type { EventInput } from '../schemas/input.js';
import {
  reviewOutputSchema,
  SECTIONS,
  type Risk,
  type Section,
  type Step,
} from '../schemas/plan.js';
import type { CheckResult, Issue, PlanDraft } from '../types.js';
import { blockingIssues, runAllChecks } from '../validators/index.js';

export interface Review {
  checks: CheckResult[];
  /** Deterministic validator errors (these block "Verified"). */
  blocking: Issue[];
  /** All AI-found risks (only on the first review). */
  risks: Risk[];
  /** Sections that must go back to Workhorse, with precise feedback lines. */
  feedback: Partial<Record<Section, string[]>>;
  sendBack: Section[];
  passed: boolean;
}

export interface ReviewContext {
  llm: LlmClient;
  input: EventInput;
  today: string;
  steps: Step[];
  signal?: AbortSignal;
}

/** The one AI review: softer risks code cannot see (first round only). */
async function aiRisks(
  ctx: ReviewContext,
  draft: PlanDraft,
  checks: CheckResult[],
): Promise<Risk[]> {
  const findings = checks.flatMap((c) => c.issues);
  const review = await callAgentJson({
    agent: "Devil's Advocate",
    llm: ctx.llm,
    system: DEVILS_ADVOCATE_SYSTEM,
    prompt: buildReviewPrompt(ctx, draft, findings),
    schema: reviewOutputSchema,
    temperature: 0.3,
    tier: 'reasoning',
    signal: ctx.signal,
  });
  return review.risks;
}

/** Why each section goes back to Workhorse: validator errors, then blocking AI risks. */
function sendBackReasons(blocking: Issue[], risks: Risk[]): Partial<Record<Section, string[]>> {
  const feedback: Partial<Record<Section, string[]>> = {};
  const add = (section: Section, line: string) => {
    feedback[section] = [...(feedback[section] ?? []), line];
  };
  for (const issue of blocking) {
    if (issue.section !== 'graph') add(issue.section, issue.message);
  }
  for (const risk of aiBlockingRisks(risks)) {
    add(risk.section as Section, `${risk.issue} Fix: ${risk.suggestion}`);
  }
  return feedback;
}

/**
 * Devil's Advocate review. Step 1 always runs the deterministic validators in
 * code. Step 2 (only when `withAiReview`, i.e. the first round) asks Gemini for
 * softer risks; blocking ones are sent back alongside validator errors. Later
 * rounds re-check with code only, so fixes are verified without extra calls.
 */
export async function reviewPlan(
  ctx: ReviewContext,
  draft: PlanDraft,
  withAiReview: boolean,
): Promise<Review> {
  const checks = runAllChecks(draft, ctx);
  const blocking = blockingIssues(checks);
  const risks = withAiReview ? await aiRisks(ctx, draft, checks) : [];
  const feedback = sendBackReasons(blocking, risks);
  const sendBack = SECTIONS.filter((s) => feedback[s]?.length);
  return { checks, blocking, risks, feedback, sendBack, passed: sendBack.length === 0 };
}

/** AI risks that must be fixed: blocking and tied to a concrete deliverable (max 2). */
export function aiBlockingRisks(risks: Risk[]): Risk[] {
  return risks.filter((r) => r.blocking && r.section !== 'general').slice(0, 2);
}
