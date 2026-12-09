/*
 * How might we surface softer risks without blocking the plan?
 * → A short list of risks from the AI review, each with severity (icon +
 *   word, not just colour) and a concrete mitigation.
 */
import type { Priority, Risk } from '../types';

const SEVERITY: Record<Priority, string> = {
  high: 'border-rose-400/60 text-rose-300',
  medium: 'border-amber-400/60 text-amber-300',
  low: 'border-stone-600 text-stone-300',
};

/** Softer risks found by Devil's Advocate's AI review, with mitigations. */
const SEVERITY_MARK: Record<string, string> = { high: '▲ ', medium: '◆ ', low: '• ' };

export function RisksPanel({ risks }: { risks: Risk[] }) {
  if (risks.length === 0) {
    return <p className="text-sm text-stone-400">No additional risks were flagged.</p>;
  }
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {risks.map((risk) => (
        <li key={risk.issue} className="rounded-xl border border-stone-800 bg-stone-950/40 p-4">
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`rounded-full border px-2 py-0.5 font-medium capitalize ${SEVERITY[risk.severity]}`}
            >
              <span aria-hidden="true">{SEVERITY_MARK[risk.severity]}</span>
              {risk.severity} risk
            </span>
            <span className="capitalize text-stone-400">{risk.section}</span>
          </div>
          <p className="mt-2 text-sm text-stone-100">{risk.issue}</p>
          <p className="mt-1 text-sm text-stone-400">
            <span className="text-emerald-300">Mitigation:</span> {risk.suggestion}
          </p>
        </li>
      ))}
    </ul>
  );
}
