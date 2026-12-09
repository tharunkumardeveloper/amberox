/*
 * How might we show where the money goes at a glance?
 * → A hand-written SVG donut (no chart library) with the top categories,
 *   an "Other" slice for the tail, and a legend that repeats every value as
 *   text so colour is never the only signal.
 */
import { formatINR } from '../lib/format';
import { PALETTE, topSlices, type DonutSlice } from '../lib/budget';

/** Donut chart of budget categories with an accessible legend. */
export function DonutChart({ slices, centerLabel }: { slices: DonutSlice[]; centerLabel: string }) {
  const data = topSlices(slices);
  const total = data.reduce((sum, s) => sum + s.value, 0) || 1;
  const radius = 60;
  const circumference = 2 * Math.PI * radius;
  // Each slice starts where the previous ones end (cumulative arc length).
  const arcs = data.map((slice, i) => {
    const start = data.slice(0, i).reduce((sum, s) => sum + (s.value / total) * circumference, 0);
    return { slice, length: (slice.value / total) * circumference, start };
  });

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
      <svg
        viewBox="0 0 160 160"
        className="h-44 w-44 shrink-0 -rotate-90"
        role="img"
        aria-label={
          'Budget split: ' +
          data.map((s) => `${s.label} ${Math.round((s.value / total) * 100)}%`).join(', ')
        }
      >
        <title>Budget split by category</title>
        <circle cx="80" cy="80" r={radius} fill="none" stroke="#292524" strokeWidth="22" />
        {arcs.map(({ slice, length, start }, i) => (
          <circle
            key={slice.label}
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke={PALETTE[i % PALETTE.length]}
            strokeWidth="22"
            strokeDasharray={`${Math.max(0, length - 1.5)} ${circumference}`}
            strokeDashoffset={-start}
          />
        ))}
        <text
          x="80"
          y="80"
          textAnchor="middle"
          dominantBaseline="central"
          className="rotate-90 fill-stone-100 text-[15px] font-semibold"
          style={{ transformOrigin: '80px 80px' }}
        >
          {centerLabel}
        </text>
      </svg>
      <ul className="grid w-full gap-1.5 text-sm sm:grid-cols-2" aria-label="Budget legend">
        {data.map((slice, i) => (
          <li key={slice.label} className="flex items-center gap-2">
            <span
              className="h-3 w-3 shrink-0 rounded-sm"
              style={{ background: PALETTE[i % PALETTE.length] }}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 truncate text-stone-200" title={slice.label}>
              {slice.label}
            </span>
            <span className="tabular-nums text-stone-300">{formatINR(slice.value)}</span>
            <span className="w-10 text-right tabular-nums text-stone-400">
              {Math.round((slice.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
