import { daysBetween, todayIso } from '../lib/time.js';
import type { PlanResult } from '../types.js';

/** One reason the score went down, shown to the user as-is. */
export interface Deduction {
  reason: string;
  points: number;
}

export interface Readiness {
  /** 0–100, computed in code from the checks, audit trail, risks and time left. */
  score: number;
  label: 'Ready to use' | 'Nearly ready' | 'Needs work';
  deductions: Deduction[];
}

/** Points lost per finding. Documented in implementation.md ("Readiness score"). */
export const READINESS_WEIGHTS = {
  failedCheck: 20,
  unresolvedIssue: 8,
  warning: 3,
  highRisk: 6,
  mediumRisk: 2,
  shortNotice: 5,
} as const;

/** Events closer than this many days get a short-notice deduction. */
const SHORT_NOTICE_DAYS = 3;

type ReadinessInput = Pick<PlanResult, 'checks' | 'audit' | 'risks' | 'input'>;

function findingDeductions({ checks, audit, risks }: ReadinessInput): Deduction[] {
  const w = READINESS_WEIGHTS;
  const failed = checks.filter((c) => !c.passed);
  const unresolved = audit.filter((a) => a.status === 'unresolved');
  const warnings = checks.flatMap((c) => c.issues).filter((i) => i.severity === 'warning');
  // Risks the trio already fixed (sent back and resolved) no longer count.
  const open = risks.filter(
    (r) =>
      !audit.some((a) => a.source === 'ai_review' && a.issue === r.issue && a.status === 'fixed'),
  );
  const high = open.filter((r) => r.severity === 'high');
  const medium = open.filter((r) => r.severity === 'medium');
  return [
    { reason: `${failed.length} check(s) failing`, points: failed.length * w.failedCheck },
    {
      reason: `${unresolved.length} unresolved issue(s)`,
      points: unresolved.length * w.unresolvedIssue,
    },
    { reason: `${warnings.length} warning(s) to review`, points: warnings.length * w.warning },
    {
      reason: `${high.length} high risk(s) flagged by the AI review`,
      points: high.length * w.highRisk,
    },
    { reason: `${medium.length} medium risk(s) flagged`, points: medium.length * w.mediumRisk },
  ];
}

function readinessLabel(score: number): Readiness['label'] {
  if (score >= 85) return 'Ready to use';
  return score >= 60 ? 'Nearly ready' : 'Needs work';
}

/**
 * Deterministic readiness score: starts at 100 and subtracts fixed points per
 * failing check, unresolved issue, warning and AI-flagged risk, plus a small
 * deduction for very short notice. No model is involved, so the same plan
 * always gets the same score.
 */
export function computeReadiness(plan: ReadinessInput, today: string = todayIso()): Readiness {
  const deductions = findingDeductions(plan);
  const daysLeft = daysBetween(today, plan.input.date);
  if (daysLeft < SHORT_NOTICE_DAYS) {
    deductions.push({
      reason: `Only ${Math.max(0, daysLeft)} day(s) to prepare`,
      points: READINESS_WEIGHTS.shortNotice,
    });
  }
  const applied = deductions.filter((d) => d.points > 0);
  const score = Math.max(0, 100 - applied.reduce((sum, d) => sum + d.points, 0));
  return { score, label: readinessLabel(score), deductions: applied };
}
