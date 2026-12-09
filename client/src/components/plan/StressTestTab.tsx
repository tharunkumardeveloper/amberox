/*
 * How might Devil's Advocate go beyond checking the plan to breaking it?
 * → Throw four real shocks at it (vendor cancels, +20% guests, rain, a late
 *   start). Code measures which ones the plan absorbs; the AI writes a fix
 *   for each one it cannot.
 */
import { useState } from 'react';
import { ApiError, stressTestPlan } from '../../lib/api';
import type { PlanResult, StressReport, StressScenario } from '../../types';

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; report: StressReport }
  | { status: 'error'; message: string };

function Scenario({ scenario }: { scenario: StressScenario }) {
  return (
    <li
      className={`rounded-xl border p-3 ${scenario.passed ? 'border-emerald-400/30 bg-emerald-400/5' : 'border-rose-400/40 bg-rose-400/5'}`}
    >
      <p className="flex items-start gap-2 font-semibold">
        <span aria-hidden="true" className={scenario.passed ? 'text-emerald-300' : 'text-rose-300'}>
          {scenario.passed ? '✓' : '✕'}
        </span>
        <span>
          {scenario.title}
          <span className="sr-only">{scenario.passed ? ': survives' : ': fails'}</span>
        </span>
      </p>
      <p className="mt-1 text-sm text-stone-300">{scenario.detail}</p>
      {scenario.mitigation ? (
        <p className="mt-1.5 text-sm text-amber-200">
          <strong className="font-semibold">Fix:</strong> {scenario.mitigation}
        </p>
      ) : null}
    </li>
  );
}

function resilienceTone(score: number): string {
  if (score >= 75) return 'text-emerald-300';
  return score >= 50 ? 'text-amber-300' : 'text-rose-300';
}

const BUTTON_TEXT: Record<string, string> = { loading: 'Stress-testing…', done: 'Run again' };

function Report({ report }: { report: StressReport }) {
  const tone = resilienceTone(report.resilience);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <p className={`text-3xl font-bold tabular-nums ${tone}`}>{report.resilience}%</p>
        <p className="text-sm text-stone-300">
          resilience · survives {report.scenarios.filter((s) => s.passed).length} of{' '}
          {report.scenarios.length} shocks
        </p>
        {report.mitigationSource ? (
          <span className="rounded-full border border-stone-700 px-2 py-0.5 text-[11px] text-stone-400">
            Fixes by{' '}
            {report.mitigationSource === 'ai' ? "Devil's Advocate (AI)" : 'rule-based templates'}
          </span>
        ) : null}
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {report.scenarios.map((s) => (
          <Scenario key={s.id} scenario={s} />
        ))}
      </ul>
    </div>
  );
}

/** "What could go wrong on the day?" — runs on demand. */
export function StressTestTab({ plan }: { plan: PlanResult }) {
  const [state, setState] = useState<State>({ status: 'idle' });
  const run = async () => {
    setState({ status: 'loading' });
    try {
      setState({ status: 'done', report: await stressTestPlan(plan) });
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'The stress test is unavailable right now.';
      setState({ status: 'error', message });
    }
  };
  return (
    <div className="space-y-4" aria-live="polite" aria-busy={state.status === 'loading'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-stone-300">
          Devil&apos;s Advocate throws four real-world shocks at this plan. Code checks the numbers;
          the AI suggests a fix for each shock the plan cannot absorb.
        </p>
        <button
          type="button"
          className="btn-primary min-h-11"
          onClick={() => void run()}
          disabled={state.status === 'loading'}
        >
          {BUTTON_TEXT[state.status] ?? 'Run the stress test'}
        </button>
      </div>
      {state.status === 'loading' ? <div className="skeleton h-40 w-full" /> : null}
      {state.status === 'error' ? (
        <p role="alert" className="rounded-xl border border-rose-400/40 p-3 text-sm text-rose-200">
          {state.message}
        </p>
      ) : null}
      {state.status === 'done' ? <Report report={state.report} /> : null}
    </div>
  );
}
