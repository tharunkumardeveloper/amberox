import { useCallback, useRef, useState } from 'react';
import { ApiError, streamPlan } from '../lib/api';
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
  /** 'live' for a fresh run, 'saved' when loaded from Firestore. */
  source: 'live' | 'saved';
}

const INITIAL: PlanRunState = {
  status: 'idle',
  events: [],
  result: null,
  error: null,
  input: null,
  source: 'live',
};

/**
 * Owns one planning run: streams agent events from the API, collects them in
 * order, and exposes the final plan or a friendly error. Also loads saved
 * plans by synthesising their event history for the graph replay.
 */
export function usePlanRun() {
  const [state, setState] = useState<PlanRunState>(INITIAL);
  const controllerRef = useRef<AbortController | null>(null);

  const start = useCallback(async (input: EventInput) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ ...INITIAL, status: 'running', input });

    let finished = false;
    try {
      await streamPlan(
        input,
        (event) => {
          if (event.type === 'run_completed' || event.type === 'run_failed') finished = true;
          setState((prev) => {
            const events = [...prev.events, event];
            if (event.type === 'run_completed') {
              return { ...prev, events, status: 'done', result: event.result };
            }
            if (event.type === 'run_failed') {
              return { ...prev, events, status: 'error', error: event.error };
            }
            return { ...prev, events };
          });
        },
        controller.signal,
      );
      if (!finished && !controller.signal.aborted) {
        setState((prev) => ({
          ...prev,
          status: 'error',
          error: 'The connection closed before the plan was finished. Please try again.',
        }));
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const apiError = error instanceof ApiError ? error : null;
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: apiError?.message ?? 'Something went wrong while planning. Please try again.',
        fieldErrors: apiError?.fieldErrors,
      }));
    }
  }, []);

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setState((prev) => ({ ...INITIAL, input: prev.input }));
  }, []);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setState(INITIAL);
  }, []);

  const loadPlan = useCallback((plan: PlanResult) => {
    controllerRef.current?.abort();
    setState({
      status: 'done',
      events: eventsFromPlan(plan),
      result: plan,
      error: null,
      input: plan.input,
      source: 'saved',
    });
  }, []);

  return { state, start, cancel, reset, loadPlan };
}
