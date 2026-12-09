/*
 * How might we show agents arguing without a wall of logs?
 * → A conversational timeline: one line per action, colour-coded by agent,
 *   with rejections (✕) and fixes (✓) standing out, announced politely to
 *   screen readers as they arrive.
 */
import { useEffect, useRef } from 'react';
import { AGENT_STYLE } from '../lib/agents';
import { AGENT_LABEL } from '../lib/format';
import type { StreamEvent } from '../types';

type Tone = 'neutral' | 'reject' | 'fix' | 'muted';

function toneOf(event: StreamEvent): Tone {
  switch (event.type) {
    case 'review_completed':
      return event.passed ? 'fix' : 'reject';
    case 'run_failed':
      return 'reject';
    case 'revision_completed':
      return 'fix';
    case 'run_completed':
      return event.result.verified ? 'fix' : 'reject';
    case 'agent_thinking':
    case 'step_started':
      return 'muted';
    default:
      return 'neutral';
  }
}

const TONE_CLASS: Record<Tone, string> = {
  neutral: 'text-stone-200',
  muted: 'text-stone-400',
  reject: 'text-rose-300',
  fix: 'text-emerald-300',
};

const TONE_MARK: Record<Tone, string> = { neutral: '', muted: '', reject: '✕ ', fix: '✓ ' };

interface AgentTimelineProps {
  events: StreamEvent[];
  /** Index highlighted by the graph replay scrubber (later events are dimmed). */
  highlight?: number;
  running: boolean;
}

/** Live, accessible log of everything the agents did, in order. */
export function AgentTimeline({ events, highlight, running }: AgentTimelineProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const stickRef = useRef(true);

  useEffect(() => {
    const list = listRef.current;
    if (list && stickRef.current) list.scrollTop = list.scrollHeight;
  }, [events.length]);

  const onScroll = () => {
    const list = listRef.current;
    if (list) stickRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  };

  return (
    <section className="card flex h-full flex-col" aria-labelledby="timeline-title">
      <div className="flex items-center justify-between border-b border-stone-800 px-4 py-3">
        <h2 id="timeline-title" className="font-semibold">
          Agent stream
        </h2>
        <span className="text-xs text-stone-400">
          {running ? 'Live' : `${events.length} events`}
          {running ? (
            <span
              className="ml-2 inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-400 align-middle"
              aria-hidden="true"
            />
          ) : null}
        </span>
      </div>
      <ol
        ref={listRef}
        onScroll={onScroll}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Agent activity"
        tabIndex={0}
        className="max-h-[26rem] min-h-[14rem] flex-1 space-y-1 overflow-y-auto px-2 py-3 lg:max-h-[30rem]"
      >
        {events.length === 0 ? (
          <li className="space-y-2 px-2" aria-label="Waiting for the first agent">
            <div className="skeleton h-4 w-3/4" />
            <div className="skeleton h-4 w-1/2" />
            <div className="skeleton h-4 w-2/3" />
          </li>
        ) : null}
        {events.map((event, index) => {
          const tone = toneOf(event);
          // Server messages may already carry ✓/✕; never show the mark twice.
          const mark = /[✓✕]/.test(event.message) ? '' : TONE_MARK[tone];
          // The agent name is already shown in colour, so drop it from the text.
          const label = AGENT_LABEL[event.agent];
          const text = event.message.startsWith(`${label} `)
            ? event.message.slice(label.length + 1)
            : event.message;
          const style = AGENT_STYLE[event.agent];
          const dimmed = highlight !== undefined && index > highlight;
          const current = highlight === index;
          return (
            <li
              key={event.seq}
              className={`animate-rise flex gap-3 rounded-lg px-2 py-1.5 text-sm transition-opacity ${dimmed ? 'opacity-35' : ''} ${current ? 'bg-amber-400/10 ring-1 ring-amber-400/40' : ''}`}
            >
              <span
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${style.dot}`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <span className={`font-medium ${style.text}`}>{AGENT_LABEL[event.agent]}</span>
                <span className={`ml-2 ${TONE_CLASS[tone]}`}>
                  {mark}
                  {text}
                </span>
              </div>
              <span className="shrink-0 tabular-nums text-xs text-stone-400">
                +{(event.t / 1000).toFixed(1)}s
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
