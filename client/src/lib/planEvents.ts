import type { AuditEntry, Issue, PlanResult, Section, Step, StreamEvent } from '../types';
import type { NewEvent } from './graphTypes';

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
  const { steps, constraints, summary } = plan;
  push({ type: 'run_started', agent: 'system', message: 'Loaded saved plan', cached: true });
  const assigned = `Mastermind assigned ${steps.length} steps`;
  push({
    type: 'graph_created',
    agent: 'mastermind',
    message: assigned,
    steps,
    constraints,
    summary,
  });
  steps.forEach((step) => push(stepCompleted(plan, step)));
  pushAuditRounds(plan, push);
  const message = plan.verified ? 'Plan verified ✓' : 'Plan ready (needs attention)';
  push({ type: 'run_completed', agent: 'system', message, result: plan });
  return events;
}

/** A finished step, with its share of the section's items. */
function stepCompleted(plan: PlanResult, step: Step): NewEvent {
  const sameSection = plan.steps.filter((s) => s.output === step.output).length;
  return {
    type: 'step_completed',
    agent: 'workhorse',
    message: `Workhorse completed “${step.title}”`,
    stepId: step.id,
    section: step.output,
    itemCount: Math.max(1, Math.round(sectionCount(plan, step.output) / sameSection)),
  };
}

/** Sections Workhorse fixed in one review round, per the audit trail. */
function fixedSections(entries: AuditEntry[]): Section[] {
  const sections = entries
    .filter((a) => a.status === 'fixed')
    .map((a) => a.section)
    .filter((s): s is Section => s === 'schedule' || s === 'budget' || s === 'checklist');
  return [...new Set(sections)];
}

type Push = (event: NewEvent) => void;

/** One audit round: the review that flagged it, then each section's fix. */
function pushRound(plan: PlanResult, round: number, push: Push) {
  const entries = plan.audit.filter((a) => a.round === round);
  const sections = fixedSections(entries);
  const flagged = `${entries.length} issue${entries.length === 1 ? '' : 's'}`;
  push({
    ...{ type: 'review_completed', agent: 'devils_advocate', round, risks: [], sendBack: sections },
    message: `Devil's Advocate flagged ${flagged}`,
    passed: sections.length === 0,
    issues: entries.map(auditToIssue),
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
    push({ ...base, type: 'revision_completed', message: `Workhorse fixed ${section} ✓`, changes });
  }
}

/** Replays each audit round as review → revision events (for saved plans). */
function pushAuditRounds(plan: PlanResult, push: Push) {
  const rounds = [...new Set(plan.audit.map((a) => a.round))].sort((a, b) => a - b);
  rounds.forEach((round) => pushRound(plan, round, push));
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
