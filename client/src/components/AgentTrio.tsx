/*
 * How might we let users trust a plan an AI made?
 * → Make the team visible: three agent cards that light up while each agent
 *   works, count what it did, and show its latest action in plain words.
 */
import { AgentIcon } from './AgentIcon';
import { AGENT_STYLE, summarizeAgents, TRIO, type AgentStatus } from '../lib/agents';
import { AGENT_LABEL } from '../lib/format';
import type { StreamEvent } from '../types';

/** Live status cards for Mastermind, Workhorse and Devil's Advocate. */
export function AgentTrio({ events, running }: { events: StreamEvent[]; running: boolean }) {
  const summary = summarizeAgents(events, running);
  return (
    <ul className="grid gap-3 sm:grid-cols-3" aria-label="Agent status">
      {TRIO.map((agent) => {
        const { status, actions, latest } = summary[agent];
        const style = AGENT_STYLE[agent];
        return (
          <li
            key={agent}
            className={`card flex items-start gap-3 p-4 transition-colors ${status === 'working' ? style.border : ''}`}
          >
            <span
              className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${style.border} ${style.bg} ${style.text} ${status === 'working' ? 'animate-pulse-ring' : ''}`}
            >
              <AgentIcon agent={agent} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{AGENT_LABEL[agent]}</h3>
                <StatusPill status={status} />
              </div>
              <p className="mt-0.5 truncate text-sm text-stone-400" title={latest}>
                {latest}
              </p>
              <p className="mt-1 text-xs text-stone-400">
                {actions} action{actions === 1 ? '' : 's'} · {style.role.toLowerCase()}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function StatusPill({ status }: { status: AgentStatus }) {
  const styles: Record<AgentStatus, string> = {
    idle: 'border-stone-700 text-stone-400',
    working: 'border-sky-400/50 text-sky-300',
    done: 'border-emerald-400/50 text-emerald-300',
  };
  const labels: Record<AgentStatus, string> = {
    idle: 'Idle',
    working: 'Working…',
    done: 'Done ✓',
  };
  return (
    <span
      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}
