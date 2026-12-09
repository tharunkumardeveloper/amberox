/*
 * How might we make "verified" mean something?
 * → The badge is shown ONLY when every deterministic check passed in code;
 *   otherwise an honest "Needs attention" pill points to the audit trail.
 *   A one-time shine and particle burst celebrate it (skipped with reduced motion).
 */
import type { CSSProperties } from 'react';

const PARTICLES = Array.from({ length: 12 }, (_, i) => ({
  angle: `${i * 30}deg`,
  dist: `${30 + (i % 3) * 10}px`,
  color: ['#34d399', '#fbbf24', '#6ee7b7'][i % 3],
}));

/** "Verified ✓" badge, or a "Needs attention" pill when any check failed. */
export function VerifiedBadge({ verified }: { verified: boolean }) {
  if (verified) {
    return (
      <span className="relative inline-flex">
        <span
          className="shine inline-flex items-center gap-1.5 rounded-full border border-emerald-400/60 bg-emerald-400/10 px-3 py-1 text-sm font-semibold text-emerald-300"
          title="All deterministic checks passed"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
            <path
              fill="currentColor"
              d="M10 1.7 12.2 3l2.6-.1 1.2 2.3 2.2 1.3-.2 2.6L19 11l-1.3 2.2.1 2.6-2.3 1.2-1.3 2.2-2.6-.2L10 20l-2.2-1.3-2.6.1L4 16.5l-2.2-1.3.2-2.6L.9 10.4 2.2 8.2 2 5.6l2.4-1.2L5.6 2.2l2.6.2z"
              opacity=".25"
            />
            <path
              d="m6.2 10.4 2.5 2.4 5.1-5.3"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Verified ✓
        </span>
        <span className="burst" aria-hidden="true">
          {PARTICLES.map((p) => (
            <span
              key={p.angle}
              style={
                {
                  '--angle': p.angle,
                  '--dist': p.dist,
                  background: p.color,
                } as CSSProperties
              }
            />
          ))}
        </span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-400/10 px-3 py-1 text-sm font-semibold text-amber-300"
      title="Some checks did not pass: see the audit trail"
    >
      <span aria-hidden="true">⚠</span> Needs attention
    </span>
  );
}
