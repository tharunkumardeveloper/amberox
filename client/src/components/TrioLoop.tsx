/*
 * How might we explain three agents in one glance?
 * → Three orbs joined by flowing connectors, plus the loop that makes the
 *   plan safe: Devil's Advocate sends work back until every check passes.
 */
import { AgentIcon } from './AgentIcon';
import { AGENT_STYLE } from '../lib/agents';
import { AGENT_LABEL } from '../lib/format';
import type { AgentName } from '../types';

const STEPS: { agent: AgentName; verb: string; line: string }[] = [
  { agent: 'mastermind', verb: 'Plans', line: 'Splits the job into a step graph' },
  { agent: 'workhorse', verb: 'Builds', line: 'Drafts schedule, budget, checklist' },
  { agent: 'devils_advocate', verb: 'Challenges', line: 'Checks the maths, sends work back' },
];

/** Compact animated "How the trio works" strip. */
export function TrioLoop() {
  return (
    <section aria-labelledby="trio-title" className="rounded-2xl border border-stone-800 p-4">
      <h3
        id="trio-title"
        className="text-xs font-semibold tracking-[0.18em] text-stone-400 uppercase"
      >
        How the trio works
      </h3>
      <ol className="mt-3 grid grid-cols-[1fr_1.25rem_1fr_1.25rem_1fr] items-start gap-1 sm:grid-cols-[1fr_2.5rem_1fr_2.5rem_1fr]">
        {STEPS.map((step, index) => {
          const style = AGENT_STYLE[step.agent];
          return [
            index > 0 ? (
              <li
                key={`${step.agent}-link`}
                aria-hidden="true"
                className={`dash-line mt-[1.15rem] ${AGENT_STYLE[STEPS[index - 1].agent].text} opacity-70`}
              />
            ) : null,
            <li key={step.agent} className="flex min-w-0 flex-col items-center text-center">
              <span
                className={`orb-glow grid h-10 w-10 place-items-center rounded-full border ${style.border} ${style.bg} ${style.text}`}
                style={{ animationDelay: `${index * 0.8}s` }}
              >
                <AgentIcon agent={step.agent} className="h-5 w-5" />
              </span>
              <p className="mt-1.5 text-xs font-semibold text-stone-100 sm:text-sm">
                {AGENT_LABEL[step.agent]}
              </p>
              <p className={`text-[11px] font-medium ${style.text}`}>{step.verb}</p>
              <p className="mt-0.5 hidden text-[11px] leading-snug text-stone-400 sm:block">
                {step.line}
              </p>
            </li>,
          ];
        })}
      </ol>
      <p className="mt-3 flex items-center justify-center gap-2 text-xs text-stone-400">
        <span className="text-rose-300" aria-hidden="true">
          ↺
        </span>
        plan → build → challenge → fix, until every deterministic check passes
      </p>
    </section>
  );
}
