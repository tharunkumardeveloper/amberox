/*
 * How might we prove the plan was checked, at a glance?
 * → Title, the Verified badge, the readiness score, one chip per code check
 *   and the key numbers, all in a column that stays beside the plan.
 */
import { ChecksStrip } from '../ChecksStrip';
import { CountUp } from '../CountUp';
import { VerifiedBadge } from '../VerifiedBadge';
import { ReadinessCard } from './ReadinessCard';
import { ReceiptLine } from './ReceiptLine';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { allocatedTotal } from '../../lib/budget';
import { formatDate, formatDuration, formatINR } from '../../lib/format';
import type { PlanResult } from '../../types';

interface Stat {
  label: string;
  value: number;
  format: (n: number) => string;
  warn?: boolean;
}

const count = (n: number) => String(Math.round(n));

function planStats(plan: PlanResult): Stat[] {
  const allocated = allocatedTotal(plan.budget);
  return [
    { label: 'Total budget', value: plan.input.budget, format: formatINR },
    {
      label: 'Allocated',
      value: allocated,
      format: formatINR,
      warn: allocated > plan.input.budget,
    },
    { label: 'Per guest', value: allocated / Math.max(1, plan.input.guests), format: formatINR },
    {
      label: 'Issues caught',
      value: plan.audit.filter((a) => a.status !== 'noted').length,
      format: count,
    },
    { label: 'Fixed', value: plan.audit.filter((a) => a.status === 'fixed').length, format: count },
    { label: 'Planned in', value: plan.durationMs, format: formatDuration },
  ];
}

function Badges({
  plan,
  cached,
  recorded,
}: {
  plan: PlanResult;
  cached: boolean;
  recorded: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <VerifiedBadge verified={plan.verified} />
      {plan.source === 'rules' ? (
        <span
          className="rounded-full border border-amber-500/60 px-2.5 py-0.5 text-xs text-amber-200"
          title="The AI models were unavailable, so this plan came from templates. It passed the same code checks."
        >
          Rule-based planner (no AI)
        </span>
      ) : null}
      {cached && !recorded ? (
        <span className="rounded-full border border-stone-700 px-2.5 py-0.5 text-xs text-stone-300">
          ⚡ Instant replay from cache
        </span>
      ) : null}
      {plan.readiness ? (
        <span className="rounded-full border border-stone-700 px-2.5 py-0.5 text-xs text-stone-200 tabular-nums lg:hidden">
          Readiness {plan.readiness.score}/100
        </span>
      ) : null}
      <span className="text-[11px] text-stone-400">
        {plan.rounds} revision round{plan.rounds === 1 ? '' : 's'}
      </span>
    </div>
  );
}

/** Readiness, the code checks, key numbers and the run receipt. */
function Proof({ plan, recorded }: { plan: PlanResult; recorded: boolean }) {
  return (
    <>
      {plan.readiness ? <ReadinessCard readiness={plan.readiness} /> : null}
      <ChecksStrip checks={plan.checks} />
      <dl className="grid grid-cols-3 gap-1.5">
        {planStats(plan).map((s) => (
          <div
            key={s.label}
            className="rounded-lg border border-stone-800 bg-stone-950/50 px-2 py-1.5"
          >
            <dt className="truncate text-[10.5px] text-stone-400">{s.label}</dt>
            <dd
              className={`truncate text-sm font-semibold tabular-nums ${s.warn ? 'text-rose-300' : 'text-stone-100'}`}
            >
              <CountUp value={s.value} format={s.format} />
            </dd>
          </div>
        ))}
      </dl>
      <ReceiptLine plan={plan} recorded={recorded} />
    </>
  );
}

/** The plan's identity, proof of checking and key numbers (folded on phones). */
export function PlanSummary({
  plan,
  cached,
  recorded,
}: {
  plan: PlanResult;
  cached: boolean;
  recorded: boolean;
}) {
  const wide = useMediaQuery('(min-width: 1024px)');
  const { input } = plan;
  return (
    <div className="panel print-expand space-y-3 p-4">
      <div>
        <p className="text-xs text-stone-400 tabular-nums">
          {formatDate(input.date)}
          {input.endDate ? ` – ${formatDate(input.endDate)}` : ''} · {input.guests} guests
          {input.city ? ` · ${input.city}` : ''}
          {input.startTime && input.endTime ? ` · ${input.startTime}–${input.endTime}` : ''}
        </p>
        <h2
          id="plan-title"
          className="mt-0.5 text-xl leading-tight font-bold tracking-tight"
          title={input.eventType}
        >
          {input.eventType}
        </h2>
        <p className="mt-1 line-clamp-3 text-sm text-stone-300" title={plan.summary}>
          {plan.summary}
        </p>
      </div>
      <Badges plan={plan} cached={cached} recorded={recorded} />
      {wide ? (
        <Proof plan={plan} recorded={recorded} />
      ) : (
        <details className="group space-y-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-lg border border-stone-800 px-3 text-sm font-semibold">
            Checks, readiness &amp; numbers
            <span
              aria-hidden="true"
              className="text-stone-400 transition-transform group-open:rotate-90"
            >
              ›
            </span>
          </summary>
          <div className="mt-3 space-y-3">
            <Proof plan={plan} recorded={recorded} />
          </div>
        </details>
      )}
    </div>
  );
}
