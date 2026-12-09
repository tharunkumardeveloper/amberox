import type { AgentName, StreamEvent } from '../types';

/** Visual identity for each agent: colour classes and a one-word role. */
export const AGENT_STYLE: Record<
  AgentName,
  { text: string; bg: string; border: string; dot: string; role: string }
> = {
  mastermind: {
    text: 'text-amber-400',
    bg: 'bg-amber-400/10',
    border: 'border-amber-400/40',
    dot: 'bg-amber-400',
    role: 'Plans',
  },
  workhorse: {
    text: 'text-sky-400',
    bg: 'bg-sky-400/10',
    border: 'border-sky-400/40',
    dot: 'bg-sky-400',
    role: 'Builds',
  },
  devils_advocate: {
    text: 'text-rose-400',
    bg: 'bg-rose-400/10',
    border: 'border-rose-400/40',
    dot: 'bg-rose-400',
    role: 'Challenges',
  },
  system: {
    text: 'text-stone-300',
    bg: 'bg-stone-400/10',
    border: 'border-stone-600',
    dot: 'bg-stone-400',
    role: 'Coordinates',
  },
};

/** The three planning agents, in pipeline order. */
export const TRIO: AgentName[] = ['mastermind', 'workhorse', 'devils_advocate'];

export type AgentStatus = 'idle' | 'working' | 'done';

interface AgentSummary {
  status: AgentStatus;
  actions: number;
  latest: string;
}

const count = (events: StreamEvent[], type: StreamEvent['type'], agent?: AgentName) =>
  events.filter((e) => e.type === type && (!agent || e.agent === agent)).length;

/** Derives each agent's status, action count and latest message from the stream. */
export function summarizeAgents(
  events: StreamEvent[],
  running: boolean,
): Record<AgentName, AgentSummary> {
  const working: Record<AgentName, boolean> = {
    mastermind: count(events, 'run_started') > 0 && count(events, 'graph_created') === 0,
    workhorse:
      count(events, 'step_started') > count(events, 'step_completed') ||
      count(events, 'revision_started') > count(events, 'revision_completed'),
    devils_advocate:
      count(events, 'agent_thinking', 'devils_advocate') > count(events, 'review_completed'),
    system: false,
  };
  const result = {} as Record<AgentName, AgentSummary>;
  for (const agent of [...TRIO, 'system'] as AgentName[]) {
    const mine = events.filter((e) => e.agent === agent && e.type !== 'agent_thinking');
    result[agent] = {
      status: running && working[agent] ? 'working' : mine.length > 0 ? 'done' : 'idle',
      actions: mine.length,
      latest:
        mine[mine.length - 1]?.message ??
        (events.length > 0 ? 'Waiting for its turn' : 'Waiting for a brief'),
    };
  }
  return result;
}
