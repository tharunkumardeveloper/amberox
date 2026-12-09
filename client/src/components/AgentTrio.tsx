/*
 * How might we let users trust a plan an AI made?
 * → Make the team visible: three compact agent cards that pulse while each
 *   agent works, count what it did, and show its latest action in plain words.
 */
import { AgentIcon } from './AgentIcon';
import { AGENT_STYLE, summarizeAgents, TRIO, type AgentStatus } from '../lib/agents';
import { AGENT_LABEL } from '../lib/format';
import type { StreamEvent } from '../types';

const STATUS_TEXT: Record<AgentStatus, string> = {
  idle: 'Idle',
  working: 'Working…',
  done: 'Done ✓',
};
const STATUS_CLASS: Record<AgentStatus, string> = {
  idle: 'text-stone-400',
  working: 'text-sky-300',
  done: 'text-emerald-300',
};

/** Live status strip for Mastermind, Workhorse and Devil's Advocate. */
export function AgentTrio({ events, running }: { events: StreamEvent[]; running: boolean }) {
  const summary = summarizeAgents(events, running);
  return (
    <ul className="grid grid-cols-3 gap-2" aria-label="Agent status">
      {TRIO.map((agent) => {
        const { status, actions, latest } = summary[agent];
        const style = AGENT_STYLE[agent];
        return (
          <li
            key={agent}
            className={`flex min-w-0 items-center gap-2.5 rounded-xl border bg-stone-900/70 p-2 transition-colors sm:p-2.5 ${status === 'working' ? style.border : 'border-stone-800'}`}
          >
            <span
              className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-full ${style.text} ${status === 'working' ? 'motion-safe:animate-pulse-ring' : status === 'idle' ? 'opacity-60 grayscale-[35%]' : ''}`}
            >
              <AgentIcon agent={agent} className="h-10 w-10 drop-shadow" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold sm:text-sm">{AGENT_LABEL[agent]}</p>
              <p className={`truncate text-[11px] ${STATUS_CLASS[status]}`}>
                {STATUS_TEXT[status]}
                <span className="text-stone-400">
                  {' '}
                  · {actions}
                  <span className="sr-only"> actions</span>
                </span>
              </p>
              <p className="hidden truncate text-[11px] text-stone-400 xl:block" title={latest}>
                {latest}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
