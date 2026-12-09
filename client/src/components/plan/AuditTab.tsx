import { AuditTrail } from '../AuditTrail';
import { RisksPanel } from '../RisksPanel';
import type { PlanResult } from '../../types';

/** What Devil's Advocate caught and how it was fixed, the AI's risks, and Mastermind's constraints. */
export function AuditTab({ plan }: { plan: PlanResult }) {
  return (
    <div className="space-y-8">
      <AuditTrail entries={plan.audit} rounds={plan.rounds} />
      <div>
        <h3 className="mb-3 font-semibold">Risks &amp; mitigations</h3>
        <RisksPanel risks={plan.risks} />
      </div>
      {plan.constraints.length > 0 ? (
        <div>
          <h3 className="mb-2 font-semibold">Constraints Mastermind enforced</h3>
          <ul className="list-inside list-disc space-y-1 text-sm text-stone-300">
            {plan.constraints.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
