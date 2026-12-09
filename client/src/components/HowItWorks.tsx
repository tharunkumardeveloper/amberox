/*
 * How might we explain a multi-agent loop in five seconds?
 * → Three role cards plus a single loop diagram that shows the critic sending
 *   work back to be fixed (at most twice) before the plan is verified.
 */
import { AgentIcon } from './AgentIcon';
import { AGENT_STYLE, TRIO } from '../lib/agents';
import { AGENT_LABEL } from '../lib/format';

const ROLE_COPY: Record<string, string> = {
  mastermind:
    'Breaks your event into a dependency graph of steps (venue → budget → schedule → checklist) and sets the constraints.',
  workhorse:
    'Completes every step in dependency order, running independent steps in parallel, then fixes whatever gets sent back.',
  devils_advocate:
    'Runs five code checks (budget, clashes, time window, per-guest cost, essentials), then asks Gemini for softer risks.',
};

/** "How the trio works" explainer shown on the landing view. */
export function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="mt-20">
      <h2 id="how-title" className="text-2xl font-semibold">
        How the agent trio works
      </h2>
      <p className="mt-2 max-w-2xl text-stone-400">
        One AI can draft a plan fast, but it rarely catches its own mistakes. Amberox splits the job
        across three roles and only shows “Verified” when deterministic checks pass.
      </p>
      <ol className="mt-8 grid gap-4 md:grid-cols-3">
        {TRIO.map((agent, i) => (
          <li key={agent} className="card p-5">
            <div className="flex items-center gap-3">
              <span
                className={`grid h-10 w-10 place-items-center rounded-xl border ${AGENT_STYLE[agent].border} ${AGENT_STYLE[agent].bg} ${AGENT_STYLE[agent].text}`}
              >
                <AgentIcon agent={agent} />
              </span>
              <div>
                <p className="text-xs uppercase tracking-wider text-stone-400">Step {i + 1}</p>
                <h3 className="font-semibold">{AGENT_LABEL[agent]}</h3>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-stone-300">{ROLE_COPY[agent]}</p>
          </li>
        ))}
      </ol>

      <figure className="card grid-backdrop mt-6 overflow-x-auto p-6">
        <div className="flex min-w-[640px] items-center justify-between gap-2 text-sm">
          <LoopBox label="Your brief" tone="border-stone-600 text-stone-200" />
          <Arrow />
          <LoopBox label="Mastermind · plan graph" tone="border-amber-400/60 text-amber-300" />
          <Arrow />
          <LoopBox label="Workhorse · draft" tone="border-sky-400/60 text-sky-300" />
          <Arrow />
          <LoopBox label="Devil's Advocate · check" tone="border-rose-400/60 text-rose-300" />
          <Arrow />
          <LoopBox label="✓ Verified plan" tone="border-emerald-400/60 text-emerald-300" />
        </div>
        <div className="ml-[47%] mt-2 flex w-[30%] min-w-[220px] items-center gap-2 text-xs text-rose-300">
          <svg viewBox="0 0 120 24" className="h-6 w-28" aria-hidden="true">
            <path
              d="M115 4 C 110 22, 10 22, 5 4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            <path d="M5 4 l-3 6 M5 4 l5 4" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          ✕ sends work back with exact feedback (max 2 rounds)
        </div>
        <figcaption className="sr-only">
          Your brief goes to Mastermind, who plans a graph of steps. Workhorse drafts each step.
          Devil&apos;s Advocate checks the draft and sends failing sections back to Workhorse, up to
          two times, before the verified plan is shown.
        </figcaption>
      </figure>
    </section>
  );
}

function LoopBox({ label, tone }: { label: string; tone: string }) {
  return (
    <span className={`rounded-xl border bg-stone-950/80 px-3 py-2 font-medium ${tone}`}>
      {label}
    </span>
  );
}

function Arrow() {
  return (
    <span aria-hidden="true" className="text-stone-500">
      →
    </span>
  );
}
