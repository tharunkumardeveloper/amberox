/*
 * How might we say "how ready is this plan?" in one number?
 * → A deterministic 0–100 score from the server's checks, with every point
 *   lost explained underneath. Same plan, same score: no model involved.
 */
import type { Readiness } from '../../types';

const TONE: Record<Readiness['label'], string> = {
  'Ready to use': 'text-emerald-300',
  'Nearly ready': 'text-amber-300',
  'Needs work': 'text-rose-300',
};

/** Ring gauge + label + the reasons behind any lost points. */
export function ReadinessCard({ readiness }: { readiness: Readiness }) {
  const { score, label, deductions } = readiness;
  const circumference = 2 * Math.PI * 22;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-stone-800 bg-stone-950/50 p-3">
      <svg viewBox="0 0 52 52" className="h-14 w-14 shrink-0 -rotate-90" aria-hidden="true">
        <circle cx="26" cy="26" r="22" className="fill-none stroke-stone-800" strokeWidth="5" />
        <circle
          cx="26"
          cy="26"
          r="22"
          className={`fill-none stroke-current ${TONE[label]}`}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - score / 100)}
        />
      </svg>
      <div className="min-w-0">
        <p className="text-xs text-stone-400">Readiness score</p>
        <p className="text-lg leading-tight font-bold tabular-nums">
          {score}
          <span className="text-sm font-normal text-stone-400">/100</span>{' '}
          <span className={`text-sm font-semibold ${TONE[label]}`}>{label}</span>
        </p>
        {deductions.length > 0 ? (
          <details className="text-[11px] text-stone-400">
            <summary className="cursor-pointer hover:text-stone-200">Why not 100?</summary>
            <ul className="mt-1 space-y-0.5">
              {deductions.map((d) => (
                <li key={d.reason}>
                  −{d.points} · {d.reason}
                </li>
              ))}
            </ul>
          </details>
        ) : (
          <p className="text-[11px] text-stone-400">Nothing left to fix.</p>
        )}
      </div>
    </div>
  );
}
