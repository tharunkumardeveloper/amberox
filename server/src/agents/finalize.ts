import type { PlanResult, RunReceipt } from '../types.js';
import { computeReadiness } from '../validators/readiness.js';

/** A receipt with nothing spent yet (also what the rule-based planner uses). */
export function emptyReceipt(): RunReceipt {
  return { aiCalls: 0, models: [], tokens: 0, durationMs: 0, issuesCaught: 0, rounds: 0 };
}

/** Adds the readiness score and the completed run receipt to a finished plan. */
export function finalizeResult(
  result: PlanResult,
  receipt: RunReceipt = emptyReceipt(),
  today?: string,
): PlanResult {
  return {
    ...result,
    readiness: computeReadiness(result, today),
    receipt: {
      ...receipt,
      durationMs: result.durationMs,
      issuesCaught: result.audit.filter((a) => a.status !== 'noted').length,
      rounds: result.rounds,
    },
  };
}
