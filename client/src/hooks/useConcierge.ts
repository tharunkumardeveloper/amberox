import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { ApiError, intake } from '../lib/api';
import { formToDraft } from '../lib/brief';
import type { FormValues } from '../lib/example';
import type { BriefDraft, BriefField, IntakeMessage, IntakeResponse } from '../types';

export interface ChatItem {
  id: string;
  kind: 'chat';
  role: 'user' | 'assistant';
  content: string;
  at: number;
  suggestions?: string[];
  /** 'error' for failed turns, 'note' for local status notes (never sent to the AI). */
  tone?: 'error' | 'note';
  /** Fields changed after a plan was ready: offers a "Re-plan with changes" action. */
  replan?: BriefField[];
}

export interface RunItem {
  id: string;
  kind: 'run';
  runId: number;
  at: number;
  /** Set once a newer run replaces this one in the stage. */
  summary?: string;
}

export type ThreadItem = ChatItem | RunItem;

export const MESSAGE_MAX = 600;
const HISTORY_MAX = 16;

interface SendContext {
  form: FormValues;
  /** True when a plan is already on screen: changes then offer a re-plan. */
  planReady: boolean;
  apply: (draft: BriefDraft, changed: BriefField[]) => void;
}

let counter = 0;
const nextId = () => {
  counter += 1;
  return `t${Date.now().toString(36)}-${counter}`;
};

/** The chat so far as the intake API expects it (user/assistant turns, newest last). */
function toHistory(thread: ThreadItem[]): IntakeMessage[] {
  return thread
    .filter((item): item is ChatItem => item.kind === 'chat' && !item.tone)
    .map((item) => ({ role: item.role, content: item.content.slice(0, MESSAGE_MAX) }))
    .slice(-HISTORY_MAX);
}

/** The concierge's reply, with suggestions and (after a plan) a re-plan offer. */
function replyItem(res: IntakeResponse, planReady: boolean): ChatItem {
  return {
    id: nextId(),
    kind: 'chat',
    role: 'assistant',
    content: res.reply,
    at: Date.now(),
    suggestions: res.suggestions.slice(0, 3),
    replan: planReady && res.changed.length > 0 ? res.changed : undefined,
  };
}

/** A friendly message for a failed chat turn; the brief card always still works. */
export function intakeErrorMessage(error: unknown): string {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 503 || status === 0) {
    return 'I can’t reach my language model right now. You can still fill in the brief card directly — the planning trio works without me.';
  }
  if (status === 429) {
    return 'That’s a lot of messages in a short time. Give me a few seconds, or edit the brief card directly.';
  }
  return `${(error as Error).message} You can also edit the brief card directly.`;
}

type Flash = { fields: BriefField[]; key: number };

interface Turn {
  history: IntakeMessage[];
  ctx: SendContext;
  signal: AbortSignal;
}

interface TurnOutput {
  append: (item: ThreadItem) => void;
  addNote: (content: string, tone?: ChatItem['tone']) => void;
  setFlash: (update: (f: Flash) => Flash) => void;
}

/** One concierge turn: apply the brief it returns and show its reply, or a friendly error. */
async function askConcierge({ history, ctx, signal }: Turn, out: TurnOutput) {
  try {
    const res = await intake(history, formToDraft(ctx.form), signal);
    ctx.apply(res.brief, res.changed);
    if (res.changed.length > 0) out.setFlash((f) => ({ fields: res.changed, key: f.key + 1 }));
    out.append(replyItem(res, ctx.planReady));
  } catch (error) {
    if (!signal.aborted) out.addNote(intakeErrorMessage(error), 'error');
  }
}

const userMessage = (content: string): ChatItem => ({
  ...{ id: nextId(), kind: 'chat', role: 'user' },
  ...{ content, at: Date.now() },
});

/** Appending chat items, notes and run markers to the thread. */
function useThreadWriters(setThread: Dispatch<SetStateAction<ThreadItem[]>>) {
  const append = useCallback(
    (item: ThreadItem) => setThread((prev) => [...prev, item]),
    [setThread],
  );

  const addNote = useCallback(
    (content: string, tone: ChatItem['tone'] = 'note') =>
      append({ id: nextId(), kind: 'chat', role: 'assistant', content, at: Date.now(), tone }),
    [append],
  );

  /** Adds a run marker; earlier runs collapse into a one-line summary. */
  const addRun = useCallback(
    (runId: number, previousSummary: string) => {
      setThread((prev) => [
        ...prev.map((item) =>
          item.kind === 'run' && !item.summary ? { ...item, summary: previousSummary } : item,
        ),
        { id: nextId(), kind: 'run', runId, at: Date.now() },
      ]);
    },
    [setThread],
  );

  return { append, addNote, addRun };
}

/**
 * The conversation thread: concierge chat turns (POST /api/intake) plus markers
 * where agent runs appear. The concierge only ever fills the brief; plans are
 * still produced by the agent trio from a validated brief.
 */
export function useConcierge() {
  const [thread, setThread] = useState<ThreadItem[]>([]);
  const [pending, setPending] = useState(false);
  const [flash, setFlash] = useState<Flash>({ fields: [], key: 0 });
  const controllerRef = useRef<AbortController | null>(null);

  const { append, addNote, addRun } = useThreadWriters(setThread);

  const send = useCallback(
    async (raw: string, ctx: SendContext) => {
      const content = raw.trim().slice(0, MESSAGE_MAX);
      if (!content) return;
      const userItem = userMessage(content);
      append(userItem);
      setPending(true);
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const turn = { history: toHistory([...thread, userItem]), ctx, signal: controller.signal };
      await askConcierge(turn, { append, addNote, setFlash });
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setPending(false);
      }
    },
    [thread, append, addNote],
  );

  return { thread, pending, flash, send, addNote, addRun };
}
