import { useId } from 'react';
import type { AgentName } from '../types';

/**
 * Agent emblems. Each agent has its own silhouette, colour and glyph, so they
 * stay distinguishable at 14 px, in greyscale and for colour-blind users:
 *
 * - Mastermind: amber hexagon (structure, strategy) holding an "M" drawn as a
 *   connected step graph, with a spark of insight above it.
 * - Workhorse: sky-blue gear (machinery, labour) holding a horseshoe with
 *   nail holes: the one who does the hauling.
 * - Devil's Advocate: rose shield with two devil horns, holding a magnifying
 *   glass: the sceptic who inspects every line.
 *
 * Decorative (aria-hidden); callers always render the agent's name as text.
 */
export function AgentIcon({
  agent,
  className = 'h-5 w-5',
}: {
  agent: AgentName;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const svg = { className, viewBox: '0 0 32 32', 'aria-hidden': true as const };

  switch (agent) {
    case 'mastermind':
      return (
        <svg {...svg}>
          <defs>
            <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fde68a" />
              <stop offset="0.45" stopColor="#f59e0b" />
              <stop offset="1" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <path
            d="M16 1.5 28.6 8.75v14.5L16 30.5 3.4 23.25V8.75z"
            fill={`url(#${id}m)`}
            stroke="#fef3c7"
            strokeOpacity="0.55"
            strokeWidth="0.8"
          />
          {/* Spark of insight */}
          <path d="M16 4.6l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z" fill="#1c1917" />
          {/* "M" as a connected step graph */}
          <path
            d="M8.8 23 11.6 13.6 16 19.4 20.4 13.6 23.2 23"
            fill="none"
            stroke="#1c1917"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {[
            [8.8, 23],
            [11.6, 13.6],
            [16, 19.4],
            [20.4, 13.6],
            [23.2, 23],
          ].map(([cx, cy]) => (
            <circle
              key={`${cx}-${cy}`}
              cx={cx}
              cy={cy}
              r="2"
              fill="#fef3c7"
              stroke="#1c1917"
              strokeWidth="1.4"
            />
          ))}
        </svg>
      );
    case 'workhorse':
      return (
        <svg {...svg}>
          <defs>
            <linearGradient id={`${id}w`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#bae6fd" />
              <stop offset="0.45" stopColor="#38bdf8" />
              <stop offset="1" stopColor="#0369a1" />
            </linearGradient>
          </defs>
          <path
            d={GEAR_PATH}
            fill={`url(#${id}w)`}
            stroke="#e0f2fe"
            strokeOpacity="0.55"
            strokeWidth="0.8"
          />
          {/* Horseshoe (heels at the bottom, like a shoe on a hoof) */}
          <path
            d="M10.6 22.4V15.6a5.4 5.4 0 0 1 10.8 0v6.8"
            fill="none"
            stroke="#1c1917"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <path
            d="M8.9 23.2h3.4M19.7 23.2h3.4"
            stroke="#1c1917"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {[
            [10.6, 18.4],
            [11.6, 13.4],
            [16, 10.3],
            [20.4, 13.4],
            [21.4, 18.4],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="0.75" fill="#e0f2fe" />
          ))}
        </svg>
      );
    case 'devils_advocate':
      return (
        <svg {...svg}>
          <defs>
            <linearGradient id={`${id}d`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fecdd3" />
              <stop offset="0.45" stopColor="#fb7185" />
              <stop offset="1" stopColor="#be123c" />
            </linearGradient>
          </defs>
          {/* Horns */}
          <path
            d="M8.2 9.6C6 7.6 4.6 4.6 4.8 1.6c2 1.6 4.6 3.6 7.6 5.6zM23.8 9.6c2.2-2 3.6-5 3.4-8-2 1.6-4.6 3.6-7.6 5.6z"
            fill="#9f1239"
            stroke="#fecdd3"
            strokeOpacity="0.5"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
          {/* Shield */}
          <path
            d="M16 5.6c3.6 1.6 7 2.2 10.4 2.2v8.2c0 6.6-4.4 11.6-10.4 14.4C10 27.6 5.6 22.6 5.6 16V7.8C9 7.8 12.4 7.2 16 5.6z"
            fill={`url(#${id}d)`}
            stroke="#ffe4e6"
            strokeOpacity="0.55"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
          {/* Magnifying glass */}
          <circle
            cx="14.6"
            cy="16"
            r="4.4"
            fill="#ffe4e6"
            fillOpacity="0.35"
            stroke="#1c1917"
            strokeWidth="2.1"
          />
          <path d="M17.9 19.3l3.6 3.6" stroke="#1c1917" strokeWidth="2.8" strokeLinecap="round" />
          <path
            d="M12.6 14.4a2.6 2.6 0 0 1 2-1.1"
            stroke="#fff1f2"
            strokeWidth="1.1"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      );
    default:
      // The orchestrator ("system"): a simple clock, intentionally plain.
      return (
        <svg
          className={className}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v4l2.5 2" />
        </svg>
      );
  }
}

/** 10-tooth gear outline (computed once): outer radius 15, root radius 12.4. */
const GEAR_PATH = (() => {
  const teeth = 10;
  const points: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    const corners: [number, number][] = [
      [12.4, a - step * 0.5],
      [12.4, a - step * 0.27],
      [15, a - step * 0.17],
      [15, a + step * 0.17],
      [12.4, a + step * 0.27],
    ];
    for (const [r, t] of corners) {
      points.push(`${(16 + r * Math.sin(t)).toFixed(2)},${(16 - r * Math.cos(t)).toFixed(2)}`);
    }
  }
  return `M${points.join('L')}Z`;
})();
