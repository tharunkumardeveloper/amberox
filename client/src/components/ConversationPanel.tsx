/*
 * How might we make planning feel like talking to a person, not filling a form?
 * → One conversation thread: describe the event in your own words, the
 *   concierge fills the brief, then the agent trio posts its work into the
 *   same thread. After the plan is ready, ask for changes and re-plan.
 */
import type { ReactNode } from 'react';
import { ChatBubble } from './chat/ChatBubble';
import { Composer } from './chat/Composer';
import { ConciergeAvatar } from './chat/ConciergeAvatar';
import { RunBlock } from './chat/RunBlock';
import { Welcome } from './chat/Welcome';
import { TypingDots } from './TypingDots';
import type { ChatItem, ThreadItem } from '../hooks/useConcierge';
import type { PlanRunState } from '../hooks/usePlanRun';
import { useStickyScroll } from '../hooks/useStickyScroll';
import type { FormValues } from '../lib/example';

interface ConversationPanelProps {
  thread: ThreadItem[];
  pending: boolean;
  run: PlanRunState;
  chatEnabled: boolean;
  model?: string;
  draft: string;
  onDraft: (value: string) => void;
  onSend: (text: string) => void;
  onRecorded: () => void;
  onCancel: () => void;
  onReplan: () => void;
  form: FormValues;
  /** Extra content pinned above the composer (the mobile brief bar). */
  aboveComposer?: ReactNode;
  /** Desktop: fold the chat away so the plan gets the whole stage. */
  onCollapse?: () => void;
  className?: string;
}

/** The newest concierge message that offers a re-plan, if no run has happened since. */
function usableReplanId(thread: ThreadItem[], running: boolean): string | null {
  const latest = [...thread]
    .reverse()
    .find((item): item is ChatItem => item.kind === 'chat' && Boolean(item.replan));
  const lastRun = [...thread].reverse().find((item) => item.kind === 'run');
  return latest && !running && (!lastRun || lastRun.at < latest.at) ? latest.id : null;
}

function placeholderFor(
  run: PlanRunState,
  chatEnabled: boolean,
): { text: string; disabled: boolean } {
  if (run.status === 'running') return { text: 'The trio is working…', disabled: true };
  if (!chatEnabled)
    return { text: 'Concierge offline — fill in the brief card instead', disabled: true };
  const text =
    run.status === 'done'
      ? 'Ask for changes — e.g. “cut the budget to ₹40k” or “add a DJ”'
      : 'Describe your event in your own words…';
  return { text, disabled: false };
}

type Presence = 'live' | 'online' | 'offline';

const PRESENCE: Record<Presence, { dot: string; text: string }> = {
  live: { dot: 'bg-sky-400 motion-safe:animate-pulse', text: 'Agents live' },
  online: { dot: 'bg-emerald-400', text: 'Concierge online' },
  offline: { dot: 'bg-stone-500', text: 'Concierge offline' },
};

function presenceOf(running: boolean, chatEnabled: boolean): Presence {
  if (running) return 'live';
  return chatEnabled ? 'online' : 'offline';
}

function PanelHeader({
  running,
  chatEnabled,
  onCollapse,
}: {
  running: boolean;
  chatEnabled: boolean;
  onCollapse?: () => void;
}) {
  const presence = presenceOf(running, chatEnabled);
  return (
    <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-stone-800/80 px-4">
      <h2 id="conversation-title" className="text-sm font-semibold">
        Conversation
      </h2>
      <span className="flex items-center gap-1.5 text-xs text-stone-400">
        <span className={`h-2 w-2 rounded-full ${PRESENCE[presence].dot}`} aria-hidden="true" />
        {PRESENCE[presence].text}
        {onCollapse ? (
          <button
            type="button"
            onClick={onCollapse}
            className="btn-ghost ml-2 min-h-8 px-2 py-0.5 text-xs"
            aria-label="Hide the conversation"
          >
            Hide ‹
          </button>
        ) : null}
      </span>
    </div>
  );
}

/** "Concierge is typing…" row. */
function TypingRow() {
  return (
    <li className="motion-msg-in flex items-center gap-2.5" aria-label="Concierge is typing">
      <ConciergeAvatar />
      <span className="inline-flex items-center rounded-2xl rounded-tl-md border border-stone-800 bg-stone-900/80 px-3.5 py-3 text-amber-300">
        <TypingDots />
      </span>
    </li>
  );
}

function NewMessagesButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="motion-msg-in absolute bottom-3 left-1/2 min-h-9 -translate-x-1/2 rounded-full border border-amber-400/50 bg-stone-900/95 px-3.5 text-xs font-semibold text-amber-200 shadow-lg"
    >
      ↓ New messages
    </button>
  );
}

/** The chat thread (concierge + agents) with a pinned composer. */
export function ConversationPanel(props: ConversationPanelProps) {
  const { thread, pending, run, chatEnabled, form, onSend, className = '' } = props;
  const running = run.status === 'running';
  const busy = running || pending;
  const total = thread.length + run.events.length + (pending ? 1 : 0) + (running ? 1 : 0);
  const { ref: scrollRef, onScroll, jumpToLatest, hasNew } = useStickyScroll(total);
  const replanId = usableReplanId(thread, running);
  const placeholder = placeholderFor(run, chatEnabled);

  return (
    <section
      aria-labelledby="conversation-title"
      className={`flex min-h-0 flex-col overflow-hidden ${className}`}
    >
      <PanelHeader running={running} chatEnabled={chatEnabled} onCollapse={props.onCollapse} />
      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="thin-scroll h-full overflow-y-auto px-3 py-4 sm:px-4"
          tabIndex={0}
          aria-label="Conversation messages"
        >
          <div role="log" aria-live="polite" aria-relevant="additions">
            <ol className="space-y-4">
              <Welcome
                onChip={onSend}
                onRecorded={props.onRecorded}
                disabled={busy}
                chatEnabled={chatEnabled}
                model={props.model}
              />
              {thread.map((item) =>
                item.kind === 'run' ? (
                  <RunBlock key={item.id} summary={item.summary} run={run} runId={item.runId} />
                ) : (
                  <ChatBubble
                    key={item.id}
                    item={item}
                    form={form}
                    disabled={busy}
                    replanActive={item.id === replanId}
                    onSuggestion={onSend}
                    onReplan={props.onReplan}
                  />
                ),
              )}
              {pending ? <TypingRow /> : null}
            </ol>
          </div>
        </div>
        {hasNew ? <NewMessagesButton onClick={jumpToLatest} /> : null}
      </div>
      <div className="shrink-0 space-y-2 border-t border-stone-800/80 p-3">
        {props.aboveComposer}
        <Composer
          value={props.draft}
          onChange={props.onDraft}
          onSend={onSend}
          onCancel={props.onCancel}
          placeholder={placeholder.text}
          disabled={placeholder.disabled}
          busy={pending}
          running={running}
        />
      </div>
    </section>
  );
}
