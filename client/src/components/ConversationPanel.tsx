/*
 * How might we make planning feel like talking to a person, not filling a form?
 * → One conversation thread: describe the event in your own words, the
 *   concierge fills the brief, then the agent trio posts its work into the
 *   same thread. After the plan is ready, ask for changes and re-plan.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { AgentAvatar, AgentMessages } from './AgentMessages';
import { TypingDots } from './TypingDots';
import { MESSAGE_MAX, type ChatItem, type ThreadItem } from '../hooks/useConcierge';
import type { PlanRunState } from '../hooks/usePlanRun';
import { describeField, FIELD_LABEL } from '../lib/brief';
import type { FormValues } from '../lib/example';

const QUICK_STARTS = [
  { emoji: '🎓', text: 'Tech fest · 200 guests · ₹50k' },
  { emoji: '🎂', text: 'Birthday for 30 · ₹15k' },
  { emoji: '🛠', text: 'Workshop next Friday · 60 people' },
];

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
  className?: string;
}

/** The chat thread (concierge + agents) with a pinned composer. */
export function ConversationPanel({
  thread,
  pending,
  run,
  chatEnabled,
  model,
  draft,
  onDraft,
  onSend,
  onRecorded,
  onCancel,
  onReplan,
  form,
  aboveComposer,
  className = '',
}: ConversationPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [seen, setSeen] = useState(0);
  const running = run.status === 'running';
  const planReady = run.status === 'done';
  const total = thread.length + run.events.length + (pending ? 1 : 0) + (running ? 1 : 0);
  const latestReplan = [...thread]
    .reverse()
    .find((item): item is ChatItem => item.kind === 'chat' && Boolean(item.replan));
  const lastRun = [...thread].reverse().find((item) => item.kind === 'run');
  const replanUsable =
    latestReplan && !running && (!lastRun || lastRun.at < latestReplan.at) ? latestReplan.id : null;

  // Stick to the newest message unless the reader has scrolled up.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && atBottom) el.scrollTop = el.scrollHeight;
  }, [total, atBottom]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    if (bottom || atBottom) setSeen(total);
    setAtBottom(bottom);
  };
  const jumpToLatest = () => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    setAtBottom(true);
    setSeen(total);
  };
  const showPill = !atBottom && total > seen;

  const disabledReason = running
    ? 'The trio is working…'
    : !chatEnabled
      ? 'Concierge offline — fill in the brief card instead'
      : null;
  const placeholder =
    disabledReason ??
    (planReady
      ? 'Ask for changes — e.g. “cut the budget to ₹40k” or “add a DJ”'
      : 'Describe your event in your own words…');

  return (
    <section
      aria-labelledby="conversation-title"
      className={`flex min-h-0 flex-col overflow-hidden ${className}`}
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-stone-800/80 px-4">
        <h2 id="conversation-title" className="text-sm font-semibold">
          Conversation
        </h2>
        <span className="flex items-center gap-1.5 text-xs text-stone-400">
          <span
            className={`h-2 w-2 rounded-full ${running ? 'bg-sky-400 motion-safe:animate-pulse' : chatEnabled ? 'bg-emerald-400' : 'bg-stone-500'}`}
            aria-hidden="true"
          />
          {running ? 'Agents live' : chatEnabled ? 'Concierge online' : 'Concierge offline'}
        </span>
      </div>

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
                onRecorded={onRecorded}
                disabled={running || pending}
                chatEnabled={chatEnabled}
                model={model}
              />
              {thread.map((item) =>
                item.kind === 'run' ? (
                  <RunBlock key={item.id} summary={item.summary} run={run} runId={item.runId} />
                ) : (
                  <ChatBubble
                    key={item.id}
                    item={item}
                    form={form}
                    disabled={running || pending}
                    replanActive={item.id === replanUsable}
                    onSuggestion={onSend}
                    onReplan={onReplan}
                  />
                ),
              )}
              {pending ? (
                <li
                  className="motion-msg-in flex items-center gap-2.5"
                  aria-label="Concierge is typing"
                >
                  <ConciergeAvatar />
                  <span className="inline-flex items-center rounded-2xl rounded-tl-md border border-stone-800 bg-stone-900/80 px-3.5 py-3 text-amber-300">
                    <TypingDots />
                  </span>
                </li>
              ) : null}
            </ol>
          </div>
        </div>
        {showPill ? (
          <button
            type="button"
            onClick={jumpToLatest}
            className="motion-msg-in absolute bottom-3 left-1/2 min-h-9 -translate-x-1/2 rounded-full border border-amber-400/50 bg-stone-900/95 px-3.5 text-xs font-semibold text-amber-200 shadow-lg"
          >
            ↓ New messages
          </button>
        ) : null}
      </div>

      <div className="shrink-0 space-y-2 border-t border-stone-800/80 p-3">
        {aboveComposer}
        <Composer
          value={draft}
          onChange={onDraft}
          onSend={onSend}
          onCancel={onCancel}
          placeholder={placeholder}
          disabled={Boolean(disabledReason)}
          busy={pending}
          running={running}
        />
      </div>
    </section>
  );
}

function ConciergeAvatar() {
  return (
    <img
      src="/emblem-192.webp"
      alt=""
      width={32}
      height={32}
      className="h-8 w-8 shrink-0 rounded-full border border-amber-400/40 bg-stone-900 p-0.5"
    />
  );
}

function Welcome({
  onChip,
  onRecorded,
  disabled,
  chatEnabled,
  model,
}: {
  onChip: (text: string) => void;
  onRecorded: () => void;
  disabled: boolean;
  chatEnabled: boolean;
  model?: string;
}) {
  return (
    <li className="flex gap-2.5">
      <ConciergeAvatar />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-amber-300">Amberox concierge</p>
        <div className="mt-1 rounded-2xl rounded-tl-md border border-amber-400/20 bg-stone-900/80 px-3.5 py-2.5 text-sm leading-relaxed text-stone-200">
          Tell me about your event in your own words — I’ll fill the brief, then three agents will
          plan, build and argue until it’s safe to run.
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {QUICK_STARTS.map((chip) => (
            <button
              key={chip.text}
              type="button"
              className="chip"
              onClick={() => onChip(`${chip.emoji} ${chip.text}`)}
              disabled={disabled || !chatEnabled}
            >
              <span aria-hidden="true">{chip.emoji}</span> {chip.text}
            </button>
          ))}
          <button
            type="button"
            className="chip border-sky-400/40 text-sky-200"
            onClick={onRecorded}
            disabled={disabled}
          >
            <span aria-hidden="true">▶</span> Watch a recorded run
          </button>
        </div>
        <p className="mt-2 text-[11px] text-stone-400">
          Concierge on Groq · planning on Google Gemini{model ? ` (${model})` : ''}. Your inputs are
          only used to make your plan.
        </p>
      </div>
    </li>
  );
}

function ChatBubble({
  item,
  form,
  disabled,
  replanActive,
  onSuggestion,
  onReplan,
}: {
  item: ChatItem;
  form: FormValues;
  disabled: boolean;
  replanActive: boolean;
  onSuggestion: (text: string) => void;
  onReplan: () => void;
}) {
  const time = new Date(item.at).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  if (item.role === 'user') {
    return (
      <li className="motion-msg-in flex justify-end">
        <div className="max-w-[85%]">
          <p className="text-right text-xs text-stone-400">
            You · <time>{time}</time>
          </p>
          <p className="mt-1 rounded-2xl rounded-tr-md border border-amber-400/30 bg-amber-400/15 px-3.5 py-2 text-sm whitespace-pre-wrap text-stone-50">
            {item.content}
          </p>
        </div>
      </li>
    );
  }
  const error = item.tone === 'error';
  return (
    <li className="motion-msg-in flex gap-2.5">
      <ConciergeAvatar />
      <div className="min-w-0 flex-1">
        <p className="text-xs">
          <span className="font-semibold text-amber-300">Concierge</span>{' '}
          <time className="text-stone-400">{time}</time>
        </p>
        <p
          className={`mt-1 rounded-2xl rounded-tl-md border px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap ${error ? 'border-rose-400/40 bg-rose-400/10 text-rose-100' : item.tone === 'note' ? 'border-stone-700 bg-stone-900/60 text-stone-300' : 'border-stone-800 bg-stone-900/80 text-stone-200'}`}
        >
          {item.content}
        </p>
        {item.replan ? (
          <div className="mt-2 rounded-xl border border-amber-400/30 bg-amber-400/5 p-2.5">
            <ul className="flex flex-wrap gap-1.5" aria-label="Changed in the brief">
              {item.replan.map((field) => (
                <li
                  key={field}
                  className="rounded-full border border-amber-400/40 px-2 py-0.5 text-xs text-amber-100"
                >
                  {FIELD_LABEL[field]}: {describeField(field, form)}
                </li>
              ))}
            </ul>
            {replanActive ? (
              <button
                type="button"
                className="btn-primary mt-2 min-h-10 w-full sm:w-auto"
                onClick={onReplan}
                disabled={disabled}
              >
                Re-plan with changes <span aria-hidden="true">↻</span>
              </button>
            ) : null}
          </div>
        ) : null}
        {item.suggestions && item.suggestions.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {item.suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className="chip"
                onClick={() => onSuggestion(s)}
                disabled={disabled}
              >
                {s}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function RunBlock({ summary, run, runId }: { summary?: string; run: PlanRunState; runId: number }) {
  const current = run.runId === runId && !summary;
  if (!current) {
    return (
      <li className="flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-800" aria-hidden="true" />
        {summary ?? 'Earlier run'}
        <span className="h-px flex-1 bg-stone-800" aria-hidden="true" />
      </li>
    );
  }
  if (run.events.length === 0 && run.status !== 'running') return null;
  return (
    <>
      <li className="flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-800" aria-hidden="true" />
        <span className="flex items-center gap-1.5">
          <AgentAvatar agent="system" size="h-5 w-5" />
          {run.recorded ? 'Recorded real run · 0 AI calls' : 'The trio is on it'}
        </span>
        <span className="h-px flex-1 bg-stone-800" aria-hidden="true" />
      </li>
      <AgentMessages events={run.events} running={run.status === 'running'} />
    </>
  );
}

function Composer({
  value,
  onChange,
  onSend,
  onCancel,
  placeholder,
  disabled,
  busy,
  running,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  onCancel: () => void;
  placeholder: string;
  disabled: boolean;
  busy: boolean;
  running: boolean;
}) {
  const canSend = !disabled && !busy && value.trim().length > 0;
  const submit = () => {
    if (canSend) onSend(value);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="relative min-w-0 flex-1">
        <label htmlFor="composer" className="sr-only">
          Message the concierge
        </label>
        <textarea
          id="composer"
          rows={1}
          maxLength={MESSAGE_MAX}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          aria-describedby="composer-count"
          className="field block max-h-32 min-h-11 resize-none py-2.5 pr-14 [field-sizing:content]"
        />
        <span
          id="composer-count"
          className={`pointer-events-none absolute right-3 bottom-2.5 text-[11px] tabular-nums ${value.length > MESSAGE_MAX - 50 ? 'text-amber-300' : 'text-stone-400'}`}
        >
          {value.length}/{MESSAGE_MAX}
          <span className="sr-only"> characters</span>
        </span>
      </div>
      {running ? (
        <button type="button" className="btn-ghost min-h-11" onClick={onCancel}>
          Cancel
        </button>
      ) : (
        <button
          type="submit"
          className="btn-primary h-11 w-11 shrink-0 p-0"
          disabled={!canSend}
          aria-label="Send message"
        >
          <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
            <path
              d="M10 16V4M4.5 9.5 10 4l5.5 5.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
    </form>
  );
}
