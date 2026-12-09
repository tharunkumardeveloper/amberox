/*
 * How might we keep the three agents front and centre?
 * → One bar that never scrolls away: before a run it explains each agent's
 *   job, during a run it shows who is working and what they just did, and
 *   after the run it summarises each agent's contribution.
 */
import { AgentIcon } from './AgentIcon';
import { AGENT_STYLE, summarizeAgents, TRIO, type AgentStatus } from '../lib/agents';
import { AGENT_LABEL } from '../lib/format';
import type { AgentName, StreamEvent } from '../types';

/** Each agent's job, shown before a run starts. */
const JOB: Record<AgentName, string> = {
  mastermind: 'Splits the job into a step graph',
  workhorse: 'Drafts schedule, budget, checklist',
  devils_advocate: 'Checks the maths, sends work back',
  system: '',
};

const STATUS: Record<AgentStatus, { text: string; className: string }> = {
  idle: { text: 'Waiting', className: 'text-stone-400' },
  working: { text: 'Working…', className: 'text-sky-300' },
  done: { text: 'Done ✓', className: 'text-emerald-300' },
};

interface TrioBarProps {
  events: StreamEvent[];
  running: boolean;
  /** Mobile: icon above the name so nothing is truncated. */
  compact?: boolean;
}

interface CardProps {
  agent: AgentName;
  status: AgentStatus;
  actions: number;
  latest: string;
  started: boolean;
  compact: boolean;
}

function AgentCard({ agent, status, actions, latest, started, compact }: CardProps) {
  const style = AGENT_STYLE[agent];
  const working = status === 'working';
  const line = started ? latest : JOB[agent];
  return (
    <li
      className={`flex min-w-0 items-center rounded-xl border bg-stone-900/70 transition-colors ${
        compact ? 'flex-col gap-1 px-1 py-2 text-center' : 'gap-3 p-2.5'
      } ${working ? `${style.border} shadow-lg shadow-black/30` : 'border-stone-800'}`}
    >
      <span
        className={`grid shrink-0 place-items-center rounded-full ${style.text} ${working ? 'motion-safe:animate-pulse-ring' : ''} ${compact ? 'h-9 w-9' : 'h-11 w-11'}`}
      >
        <AgentIcon agent={agent} className={`${compact ? 'h-9 w-9' : 'h-11 w-11'} drop-shadow`} />
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={`font-semibold text-stone-100 ${compact ? 'text-[12px] leading-tight' : 'text-sm'}`}
        >
          {AGENT_LABEL[agent]}
        </p>
        <p className={`text-[11px] leading-snug ${compact ? '' : 'truncate'}`}>
          {started ? (
            <span className={STATUS[status].className}>
              {STATUS[status].text}
              <span className="text-stone-400"> · {actions}</span>
              <span className="sr-only"> actions</span>
            </span>
          ) : (
            <span className={`font-semibold ${style.text}`}>{style.role}</span>
          )}
        </p>
        {compact ? null : (
          <p className="truncate text-[11px] text-stone-400" title={line}>
            {line}
          </p>
        )}
      </div>
    </li>
  );
}

/** Always-visible strip for Mastermind → Workhorse → Devil's Advocate. */
export function TrioBar({ events, running, compact = false }: TrioBarProps) {
  const summary = summarizeAgents(events, running);
  const started = events.length > 0;
  return (
    <section aria-label="The agent trio" className="shrink-0">
      <ol
        className={`grid items-center ${compact ? 'grid-cols-[1fr_0.75rem_1fr_0.75rem_1fr] gap-1' : 'grid-cols-[1fr_1.5rem_1fr_1.5rem_1fr] gap-1.5'}`}
      >
        {TRIO.map((agent, index) => [
          index > 0 ? (
            <li key={`${agent}-arrow`} aria-hidden="true" className="text-center text-stone-500">
              →
            </li>
          ) : null,
          <AgentCard
            key={agent}
            agent={agent}
            {...summary[agent]}
            started={started}
            compact={compact}
          />,
        ])}
      </ol>
      {started || compact ? null : (
        <p className="mt-1.5 text-center text-[11px] text-stone-400">
          <span className="text-rose-300" aria-hidden="true">
            ↺{' '}
          </span>
          Devil&apos;s Advocate sends work back until every check passes in code
        </p>
      )}
    </section>
  );
}
