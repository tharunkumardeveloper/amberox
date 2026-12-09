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

function statusOf(working: boolean, actions: number): AgentStatus {
  if (working) return 'working';
  return actions > 0 ? 'done' : 'idle';
}

/** An agent is working while it has started more than it has finished. */
function whoIsWorking(events: StreamEvent[]): Record<AgentName, boolean> {
  const more = (a: StreamEvent['type'], b: StreamEvent['type']) =>
    count(events, a) > count(events, b);
  return {
    mastermind: count(events, 'run_started') > 0 && count(events, 'graph_created') === 0,
    workhorse:
      more('step_started', 'step_completed') || more('revision_started', 'revision_completed'),
    devils_advocate:
      count(events, 'agent_thinking', 'devils_advocate') > count(events, 'review_completed'),
    system: false,
  };
}

/** Derives each agent's status, action count and latest message from the stream. */
export function summarizeAgents(
  events: StreamEvent[],
  running: boolean,
): Record<AgentName, AgentSummary> {
  const working = whoIsWorking(events);
  const result = {} as Record<AgentName, AgentSummary>;
  for (const agent of [...TRIO, 'system'] as AgentName[]) {
    const mine = events.filter((e) => e.agent === agent && e.type !== 'agent_thinking');
    const idle = events.length > 0 ? 'Waiting for its turn' : 'Waiting for a brief';
    result[agent] = {
      status: statusOf(running && working[agent], mine.length),
      actions: mine.length,
      latest: mine[mine.length - 1]?.message ?? idle,
    };
  }
  return result;
}
