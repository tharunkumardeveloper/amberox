/*
 * How might we show exactly what was checked?
 * → One chip per deterministic validator (graph, budget, schedule, per-guest,
 *   checklist) with pass/fail icon + text; details expand on focus or hover.
 */
import type { CheckResult } from '../types';

/** Pass/fail chips for the five deterministic checks. */
export function ChecksStrip({ checks }: { checks: CheckResult[] }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Deterministic checks">
      {checks.map((check) => {
        const errors = check.issues.filter((i) => i.severity === 'error');
        const warnings = check.issues.filter((i) => i.severity === 'warning');
        const detail = check.issues.map((i) => `• ${i.message}`).join('\n');
        return (
          <li key={check.check}>
            <details className="group relative">
              <summary
                className={`flex cursor-pointer list-none items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                  check.passed
                    ? 'border-emerald-400/50 text-emerald-300'
                    : 'border-rose-400/60 text-rose-300'
                }`}
                title={detail || 'No issues'}
              >
                <span aria-hidden="true">{check.passed ? '✓' : '✕'}</span>
                {check.label}
                <span className="sr-only">{check.passed ? 'passed' : 'failed'}</span>
                {warnings.length > 0 ? (
                  <span className="text-amber-300">
                    · {warnings.length} note{warnings.length === 1 ? '' : 's'}
                  </span>
                ) : null}
              </summary>
              {check.issues.length > 0 ? (
                <ul className="absolute left-0 z-20 mt-2 w-72 space-y-1 rounded-xl border border-stone-700 bg-stone-900 p-3 text-xs text-stone-300 shadow-xl">
                  {[...errors, ...warnings].map((issue) => (
                    <li key={issue.code + issue.message}>
                      <span
                        className={issue.severity === 'error' ? 'text-rose-300' : 'text-amber-300'}
                      >
                        {issue.severity === 'error' ? '✕ ' : '⚠ '}
                      </span>
                      {issue.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </details>
          </li>
        );
      })}
    </ul>
  );
}
