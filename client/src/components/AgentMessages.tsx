/*
 * How might we show agents arguing without a wall of logs?
 * → They post into the same chat thread as the concierge: one bubble per
 *   burst of work, colour-coded by agent, with rejections (✕) and fixes (✓)
 *   standing out, and a typing indicator under whoever is working now.
 */
import { AgentIcon } from './AgentIcon';
import { TypingDots } from './TypingDots';
import { AGENT_STYLE, summarizeAgents, TRIO } from '../lib/agents';
import { AGENT_LABEL } from '../lib/format';
import type { AgentName, StreamEvent } from '../types';

type Tone = 'neutral' | 'muted' | 'reject' | 'fix' | 'attention' | 'notice';

const FIXED_TONE: Partial<Record<StreamEvent['type'], Tone>> = {
  revision_completed: 'fix',
  run_failed: 'reject',
  step_started: 'muted',
  revision_started: 'muted',
};

function toneOf(event: StreamEvent): Tone {
  if (event.type === 'review_completed') return event.passed ? 'fix' : 'reject';
  if (event.type === 'run_completed') return event.result.verified ? 'fix' : 'attention';
  if (event.type === 'agent_thinking') return event.agent === 'system' ? 'notice' : 'muted';
  return FIXED_TONE[event.type] ?? 'neutral';
}

const isMark = (ch: string | undefined) => ch === '✓' || ch === '✕';

/** Removes a leading or trailing ✓/✕ (the tag already shows it). */
function stripMarks(text: string): string {
  let out = text.trim();
  if (isMark(out[0])) out = out.slice(1).trimStart();
  if (isMark(out[out.length - 1])) out = out.slice(0, -1).trimEnd();
  return out;
}

const TAG: Partial<Record<Tone, { text: string; className: string }>> = {
  reject: { text: '✕ Rejected', className: 'border-rose-400/50 bg-rose-400/10 text-rose-300' },
  fix: { text: '✓ Fixed', className: 'border-emerald-400/50 bg-emerald-400/10 text-emerald-300' },
  attention: {
    text: '⚠ Attention',
    className: 'border-amber-400/50 bg-amber-400/10 text-amber-300',
  },
};

function tagFor(event: StreamEvent, tone: Tone) {
  if (event.type === 'review_completed' && event.passed) return { ...TAG.fix!, text: '✓ Approved' };
  if (event.type === 'run_completed' && tone === 'fix') return { ...TAG.fix!, text: '✓ Verified' };
  if (event.type === 'run_failed') return { ...TAG.reject!, text: '✕ Stopped' };
  return TAG[tone];
}

const LINE_CLASS: Record<Tone, string> = {
  neutral: 'text-stone-200',
  muted: 'text-stone-400',
  reject: 'text-rose-100',
  fix: 'text-emerald-100',
  attention: 'text-amber-100',
  notice: 'text-stone-300',
};

/** Drops the agent's own name (shown above the bubble) and duplicate ✓/✕ marks. */
function cleanMessage(event: StreamEvent): string {
  const label = AGENT_LABEL[event.agent];
  let text = event.message.startsWith(`${label} `)
    ? event.message.slice(label.length + 1)
    : event.message;
  if (tagFor(event, toneOf(event))) text = stripMarks(text);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const BUBBLE_BORDER: Record<AgentName, string> = {
  mastermind: 'border-amber-400/25',
  workhorse: 'border-sky-400/25',
  devils_advocate: 'border-rose-400/25',
  system: 'border-stone-700',
};

interface Group {
  agent: AgentName;
  events: StreamEvent[];
}

/** Consecutive events from the same agent share one bubble. */
function groupEvents(events: StreamEvent[]): Group[] {
  const groups: Group[] = [];
  for (const event of events) {
    const last = groups[groups.length - 1];
    if (last && last.agent === event.agent) last.events.push(event);
    else groups.push({ agent: event.agent, events: [event] });
  }
  return groups;
}

export function AgentAvatar({ agent, size = 'h-8 w-8' }: { agent: AgentName; size?: string }) {
  const style = AGENT_STYLE[agent];
  if (agent !== 'system') {
    // The trio's emblems are the avatars themselves (distinct shapes, not just colours).
    return (
      <span className={`grid ${size} shrink-0 place-items-center`} aria-hidden="true">
        <AgentIcon agent={agent} className="h-full w-full drop-shadow" />
      </span>
    );
  }
  return (
    <span
      className={`grid ${size} shrink-0 place-items-center rounded-full border ${style.border} ${style.bg} ${style.text}`}
      aria-hidden="true"
    >
      <AgentIcon agent={agent} className="h-4 w-4" />
    </span>
  );
}

/** One run's agent activity, rendered as chat bubbles. */
export function AgentMessages({ events, running }: { events: StreamEvent[]; running: boolean }) {
  const groups = groupEvents(events);
  const summary = running ? summarizeAgents(events, true) : null;
  const active: AgentName | null = summary
    ? (TRIO.find((a) => summary[a].status === 'working') ?? 'system')
    : null;

  return (
    <>
      {groups.map((group) => {
        const style = AGENT_STYLE[group.agent];
        const first = group.events[0];
        return (
          <li key={first.seq} className="motion-msg-in flex gap-2.5">
            <AgentAvatar agent={group.agent} />
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline gap-2 text-xs">
                <span className={`font-semibold ${style.text}`}>{AGENT_LABEL[group.agent]}</span>
                <span className="tabular-nums text-stone-400">
                  <span className="sr-only">at </span>+{(first.t / 1000).toFixed(1)}s
                </span>
              </p>
              <div
                className={`mt-1 space-y-1 rounded-2xl rounded-tl-md border bg-stone-900/80 px-3 py-2 text-sm ${BUBBLE_BORDER[group.agent]}`}
              >
                {group.events.map((event) => {
                  const tone = toneOf(event);
                  const tag = tagFor(event, tone);
                  return (
                    <p
                      key={event.seq}
                      className={`motion-msg-in leading-snug ${LINE_CLASS[tone]} ${tag ? 'flex flex-wrap items-baseline gap-x-2 gap-y-1' : ''}`}
                    >
                      {tag ? (
                        <span
                          className={`shrink-0 rounded-full border px-1.5 py-px text-[11px] font-semibold ${tag.className}`}
                        >
                          {tag.text}
                        </span>
                      ) : null}
                      {tone === 'notice' ? (
                        <span aria-hidden="true" className="mr-1">
                          ⏳
                        </span>
                      ) : null}
                      <span>{cleanMessage(event)}</span>
                    </p>
                  );
                })}
              </div>
            </div>
          </li>
        );
      })}
      {active ? (
        <li className="motion-msg-in flex items-center gap-2.5" aria-label="Agents working">
          <AgentAvatar agent={active} />
          <span
            className={`inline-flex items-center gap-2 rounded-2xl rounded-tl-md border border-stone-800 bg-stone-900/80 px-3 py-2 text-xs ${AGENT_STYLE[active].text}`}
          >
            <TypingDots />
            <span className="text-stone-300">
              {active === 'system'
                ? 'The trio is warming up…'
                : `${AGENT_LABEL[active]} is working…`}
            </span>
          </span>
        </li>
      ) : null}
    </>
  );
}
