import type { Risk, Section } from '../schemas/plan.js';
import type { AuditEntry, Issue, NewEvent, PlanDraft } from '../types.js';
import { aiBlockingRisks, reviewPlan, type Review, type ReviewContext } from './devilsAdvocate.js';
import { fitBudget } from './fitBudget.js';
import { normalizeSection, reviseSection, type WorkhorseContext } from './workhorse.js';

/** Devil's Advocate may send work back at most this many times. */
export const MAX_REVISION_ROUNDS = 2;

/** Everything the review loop works on. */
export interface LoopContext {
  review: ReviewContext;
  work: WorkhorseContext;
  draft: PlanDraft;
  emit: (event: NewEvent) => void;
}

/** What one review round reads and updates. */
export interface LoopState {
  audit: AuditEntry[];
  risks: Risk[];
  review: Review;
  round: number;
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

export function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('Run cancelled by client');
}

/** Short timeline line describing a review outcome. */
function reviewMessage(review: Review, round: number): string {
  const passedCount = review.checks.filter((c) => c.passed).length;
  if (review.passed) {
    const what = round === 0 ? 'approved the plan' : `re-checked round ${round}`;
    return `Devil's Advocate ${what}: ${passedCount}/${review.checks.length} checks pass ✓`;
  }
  const first = review.sendBack[0];
  const reason = review.feedback[first]?.[0] ?? 'issues found';
  const more = review.sendBack.length > 1 ? ` (+ ${review.sendBack.slice(1).join(', ')})` : '';
  return `Devil's Advocate rejected the ${first}: ${reason}${more}`;
}

const auditEntry = (round: number, issue: Issue, status: AuditEntry['status']): AuditEntry => ({
  round,
  section: issue.section,
  source: 'validator',
  code: issue.code,
  issue: issue.message,
  status,
});

/** Marks earlier validator issues that disappeared as fixed, and records new ones. */
function trackValidatorIssues({ audit, review, round }: LoopState) {
  for (const entry of audit) {
    const stillThere = review.blocking.some((i) => sameIssue(entry, i));
    if (entry.source === 'validator' && entry.status === 'unresolved' && !stillThere) {
      entry.status = 'fixed';
    }
  }
  for (const issue of review.blocking) {
    if (!audit.some((e) => e.status === 'unresolved' && sameIssue(e, issue))) {
      audit.push(auditEntry(round, issue, 'unresolved'));
    }
  }
}

/** Adds the AI review's blocking risks to the audit trail (first round only). */
function recordAiRisks({ audit, risks, round }: LoopState) {
  for (const risk of aiBlockingRisks(risks)) {
    const { section, issue } = risk;
    audit.push({
      round,
      section,
      source: 'ai_review',
      code: `ai.${risk.severity}`,
      issue,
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

/** Workhorse fixes one section Devil's Advocate sent back. */
async function reviseOne(loop: LoopContext, state: LoopState, section: Section) {
  const { round } = state;
  const feedback = state.review.feedback[section] ?? [];
  const issues = `${feedback.length} issue${feedback.length === 1 ? '' : 's'}`;
  const base = { agent: 'workhorse', round, section } as const;
  loop.emit({
    type: 'revision_started',
    ...base,
    feedback,
    message: `Workhorse is fixing the ${section} (${issues})`,
  });
  const revision = await reviseSection(loop.work, {
    section,
    current: loop.draft[section],
    feedback,
  });
  normalizeSection(loop.draft, section, revision.items);
  markRevised(state.audit, section, revision.changes);
  const message = `Workhorse fixed the ${section} ✓ ${revision.changes}`;
  loop.emit({ type: 'revision_completed', ...base, changes: revision.changes, message });
}

/** One Devil's Advocate pass: review, update the audit trail, stream the verdict. */
async function reviewRound(loop: LoopContext, state: LoopState) {
  const { round } = state;
  const first = round === 0;
  loop.emit({
    type: 'agent_thinking',
    agent: 'devils_advocate',
    message: first
      ? "Devil's Advocate is running 5 checks and hunting for risks…"
      : `Devil's Advocate is re-checking the fixes (round ${round})…`,
  });
  state.review = await reviewPlan(loop.review, loop.draft, first);
  if (first) state.risks = state.review.risks;
  trackValidatorIssues(state);
  if (first) recordAiRisks(state);
  loop.emit({
    type: 'review_completed',
    agent: 'devils_advocate',
    round,
    passed: state.review.passed,
    issues: state.review.checks.flatMap((c) => c.issues),
    risks: first ? state.risks : [],
    sendBack: state.review.sendBack,
    message: reviewMessage(state.review, round),
  });
}

/** Steps 3–4: review → send back → fix, until it passes or the rounds run out. */
export async function reviewLoop(loop: LoopContext): Promise<LoopState> {
  const state = { audit: [], risks: [], round: 0 } as unknown as LoopState;
  for (;;) {
    throwIfAborted(loop.review.signal);
    await reviewRound(loop, state);
    if (state.review.passed || state.round === MAX_REVISION_ROUNDS) return state;
    state.round++;
    await Promise.all(state.review.sendBack.map((s) => reviseOne(loop, state, s)));
  }
}

/**
 * Safety net: never ship an overspent plan. If Workhorse still could not fit
 * the budget after the last round, code trims it and records that openly.
 */
export async function applySafetyNet(loop: LoopContext, state: LoopState) {
  if (!state.review.blocking.some((i) => i.code === 'budget.over_total')) return;
  const fix = fitBudget(loop.draft, loop.review.input.budget);
  loop.emit({ type: 'agent_thinking', agent: 'devils_advocate', message: `Safety net: ${fix}` });
  state.review = await reviewPlan(loop.review, loop.draft, false);
  for (const entry of state.audit) {
    const overspent = entry.code === 'budget.over_total' && entry.status === 'unresolved';
    if (overspent && !state.review.blocking.some((i) => sameIssue(entry, i))) {
      entry.status = 'fixed';
      entry.fix = `Safety net (code): ${fix}`;
    }
  }
}

/** Non-blocking warnings go into the audit trail as "noted". */
export function noteWarnings({ audit, review, round }: LoopState) {
  for (const issue of review.checks.flatMap((c) => c.issues)) {
    if (issue.severity === 'warning') audit.push(auditEntry(round, issue, 'noted'));
  }
}
