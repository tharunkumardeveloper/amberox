import { useCallback, useRef, useState } from 'react';
import { ApiError, streamExample, streamPlan } from '../lib/api';
import { eventsFromPlan } from '../lib/graph';
import type { EventInput, PlanResult, StreamEvent } from '../types';

export type RunStatus = 'idle' | 'running' | 'done' | 'error';

export interface PlanRunState {
  status: RunStatus;
  events: StreamEvent[];
  result: PlanResult | null;
  error: string | null;
  fieldErrors?: Record<string, string[]>;
  input: EventInput | null;
  /** 'live' for a streamed run (real or recorded), 'saved' when loaded from Firestore. */
  source: 'live' | 'saved';
  /** True when the stream is a replay of a real recorded run (zero AI calls). */
  recorded: boolean;
  /** True when the failure was caused by the AI provider's rate limit / quota. */
  rateLimited: boolean;
  /** Increments for every run or loaded plan, so the UI can tell runs apart. */
  runId: number;
}

const INITIAL: PlanRunState = {
  status: 'idle',
  events: [],
  result: null,
  error: null,
  input: null,
  source: 'live',
  recorded: false,
  rateLimited: false,
  runId: 0,
};

type Streamer = (onEvent: (event: StreamEvent) => void, signal: AbortSignal) => Promise<void>;

/** Pure reducer: folds one streamed event into the run state. */
export function applyEvent(prev: PlanRunState, event: StreamEvent): PlanRunState {
  const events = [...prev.events, event];
  switch (event.type) {
    case 'run_started':
      return { ...prev, events, recorded: prev.recorded || Boolean(event.recorded) };
    case 'run_completed':
      return { ...prev, events, status: 'done', result: event.result, input: event.result.input };
    case 'run_failed':
      return {
        ...prev,
        events,
        status: 'error',
        error: event.error,
        rateLimited: Boolean(event.rateLimited),
      };
    default:
      return { ...prev, events };
  }
}

/** State after the request itself failed (network, 4xx/5xx before streaming). */
function failedState(prev: PlanRunState, error: unknown): PlanRunState {
  const apiError = error instanceof ApiError ? error : null;
  return {
    ...prev,
    status: 'error',
    error: apiError?.message ?? 'Something went wrong while planning. Please try again.',
    fieldErrors: apiError?.fieldErrors,
    rateLimited: apiError?.status === 429,
  };
}

const CLOSED_EARLY = 'The connection closed before the plan was finished. Please try again.';

type SetState = (update: (prev: PlanRunState) => PlanRunState) => void;

/** Streams one run into state; a stream that ends without a final event is an error. */
async function streamInto(stream: Streamer, signal: AbortSignal, setState: SetState) {
  let finished = false;
  try {
    await stream((event) => {
      if (event.type === 'run_completed' || event.type === 'run_failed') finished = true;
      setState((prev) => applyEvent(prev, event));
    }, signal);
    if (!finished && !signal.aborted) {
      setState((prev) => ({ ...prev, status: 'error', error: CLOSED_EARLY }));
    }
  } catch (error) {
    if (!signal.aborted) setState((prev) => failedState(prev, error));
  }
}

/** Stops whatever is streaming and resets, keeping the brief when cancelling. */
function useStops(controllerRef: { current: AbortController | null }, setState: SetState) {
  const stop = useCallback(
    (keepInput: boolean) => {
      controllerRef.current?.abort();
      controllerRef.current = null;
      setState((prev) => ({ ...INITIAL, input: keepInput ? prev.input : null, runId: prev.runId }));
    },
    [controllerRef, setState],
  );
  const cancel = useCallback(() => stop(true), [stop]);
  const reset = useCallback(() => stop(false), [stop]);
  return { cancel, reset };
}

/** A saved plan opens as a finished run, with its event history rebuilt. */
const savedState = (prev: PlanRunState, plan: PlanResult): PlanRunState => ({
  ...INITIAL,
  status: 'done',
  events: eventsFromPlan(plan),
  result: plan,
  input: plan.input,
  source: 'saved',
  runId: prev.runId + 1,
});

/**
 * Owns one planning run: streams agent events from the API, collects them in
 * order, and exposes the final plan or a friendly error. Also replays the free
 * recorded example and loads saved plans by synthesising their event history.
 */
export function usePlanRun() {
  const [state, setState] = useState<PlanRunState>(INITIAL);
  const controllerRef = useRef<AbortController | null>(null);

  const run = useCallback(async (stream: Streamer, input: EventInput | null, recorded: boolean) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState((prev) => ({ ...INITIAL, status: 'running', input, recorded, runId: prev.runId + 1 }));
    await streamInto(stream, controller.signal, setState);
  }, []);

  /** Starts a live run (uses AI quota). */
  const start = useCallback(
    (input: EventInput) =>
      run((onEvent, signal) => streamPlan(input, onEvent, signal), input, false),
    [run],
  );
  /** Replays the recorded example run (free, instant, honest about being recorded). */
  const startExample = useCallback(
    (input: EventInput | null = null) => run(streamExample, input, true),
    [run],
  );
  const { cancel, reset } = useStops(controllerRef, setState);
  const loadPlan = useCallback((plan: PlanResult) => {
    controllerRef.current?.abort();
    setState((prev) => savedState(prev, plan));
  }, []);
  /** Applies an edit made after the run (e.g. "move lunch to 1 pm") to the finished plan. */
  const updateResult = useCallback((patch: Partial<PlanResult>) => {
    setState((prev) => (prev.result ? { ...prev, result: { ...prev.result, ...patch } } : prev));
  }, []);

  return { state, start, startExample, cancel, reset, loadPlan, updateResult };
}
