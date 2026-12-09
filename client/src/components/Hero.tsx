import { AgentIcon } from './AgentIcon';
import { AGENT_STYLE, TRIO } from '../lib/agents';
import { AGENT_LABEL } from '../lib/format';

/** Landing headline and pitch shown above the event form. */
export function Hero() {
  return (
    <div className="flex flex-col justify-center">
      <p className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-300">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
        AI event planner · checked by code, not just vibes
      </p>
      <h1 className="text-4xl font-bold leading-tight tracking-tight text-balance sm:text-5xl">
        Three AI agents plan, build and argue{' '}
        <span className="bg-linear-to-r from-amber-300 to-orange-500 bg-clip-text text-transparent">
          until your event is safe to run.
        </span>
      </h1>
      <p className="mt-5 max-w-xl text-lg text-stone-300">
        Tell us the event, date, budget and guest count. Watch the trio draft a schedule, split the
        budget and build a checklist, while the critic catches overspending, clashing timings and
        forgotten items before you do.
      </p>
      <ul className="mt-8 flex flex-wrap gap-3" aria-label="The agent trio">
        {TRIO.map((agent) => (
          <li
            key={agent}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${AGENT_STYLE[agent].border} ${AGENT_STYLE[agent].bg}`}
          >
            <span className={AGENT_STYLE[agent].text}>
              <AgentIcon agent={agent} className="h-4 w-4" />
            </span>
            <span className="font-medium text-stone-100">{AGENT_LABEL[agent]}</span>
            <span className="text-stone-400">· {AGENT_STYLE[agent].role.toLowerCase()}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
