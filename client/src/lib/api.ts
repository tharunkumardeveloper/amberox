import { createSseParser } from './sse';
import type { ApiConfig, EventInput, PlanResult, StreamEvent } from '../types';

/** Base URL of the Amberox API (Render in production). */
export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8080').replace(
  /\/+$/,
  '',
);

/** An API error with optional per-field validation messages. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: { error?: string; fieldErrors?: Record<string, string[]> } = {};
  try {
    body = await response.json();
  } catch {
    // Non-JSON error body: fall through to the status-based message.
  }
  const fallback =
    response.status === 429
      ? 'Too many plans in a short time. Please wait a minute and try again.'
      : response.status >= 500
        ? 'The planning service is having trouble right now. Please try again shortly.'
        : 'Something about that request was not accepted.';
  return new ApiError(body.error ?? fallback, response.status, body.fieldErrors);
}

/**
 * Starts a planning run and streams agent events. Uses fetch + a manual SSE
 * parser because EventSource cannot send a POST body. Resolves when the stream
 * ends; abort with the given signal to cancel.
 */
export async function streamPlan(
  input: EventInput,
  onEvent: (event: StreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify(input),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ApiError(
      'Could not reach the Amberox server. Check your connection and try again.',
      0,
    );
  }
  if (!response.ok || !response.body) throw await toApiError(response);

  const parser = createSseParser(({ data }) => {
    try {
      onEvent(JSON.parse(data) as StreamEvent);
    } catch {
      // Ignore a malformed frame rather than abort the whole run.
    }
  });
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    parser.push(value);
  }
  parser.end();
}

/** Reads public server capabilities (e.g. whether email delivery is set up). */
export async function fetchConfig(): Promise<ApiConfig> {
  const response = await fetch(`${API_URL}/api/config`);
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as ApiConfig;
}

/** Asks the server to email the plan (via the n8n workflow). */
export async function emailPlan(email: string, plan: PlanResult): Promise<void> {
  const response = await fetch(`${API_URL}/api/email-plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, plan }),
  });
  if (!response.ok) throw await toApiError(response);
}
