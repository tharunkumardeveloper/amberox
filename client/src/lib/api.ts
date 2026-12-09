import { createSseParser } from './sse';
import type {
  ApiConfig,
  BriefDraft,
  EventInput,
  IntakeMessage,
  IntakeResponse,
  PlanResult,
  StreamEvent,
  StressReport,
  EditResult,
} from '../types';

function withoutTrailingSlash(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end--;
  return url.slice(0, end);
}

/** Base URL of the Amberox API: same origin in production (Vercel /api), localhost:8080 in dev. */
export const API_URL = withoutTrailingSlash(
  import.meta.env.VITE_API_URL ?? (import.meta.env.PROD ? '' : 'http://localhost:8080'),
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

function statusMessage(status: number): string {
  if (status === 429) return 'Too many plans in a short time. Please wait a minute and try again.';
  if (status >= 500)
    return 'The planning service is having trouble right now. Please try again shortly.';
  return 'Something about that request was not accepted.';
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: { error?: string; fieldErrors?: Record<string, string[]> } = {};
  try {
    body = await response.json();
  } catch {
    // Non-JSON error body: fall through to the status-based message.
  }
  return new ApiError(
    body.error ?? statusMessage(response.status),
    response.status,
    body.fieldErrors,
  );
}

/** Opens an SSE endpoint with fetch and forwards every parsed event until the stream ends. */
async function streamEvents(
  path: string,
  init: RequestInit & { signal: AbortSignal },
  onEvent: (event: StreamEvent) => void,
): Promise<void> {
  const response = await openStream(path, init);
  if (!response.ok || !response.body) throw await toApiError(response);
  await readEvents(response.body, onEvent);
}

/** Starts the request; a network failure becomes a friendly ApiError (status 0). */
async function openStream(path: string, init: RequestInit & { signal: AbortSignal }) {
  try {
    const headers = { ...init.headers, Accept: 'text/event-stream' };
    return await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch (error) {
    if (init.signal.aborted) throw error;
    throw new ApiError(
      'Could not reach the Amberox server. Check your connection and try again.',
      0,
    );
  }
}

/** Parses SSE frames from the body until it ends; a malformed frame is skipped. */
async function readEvents(
  body: NonNullable<Response['body']>,
  onEvent: (event: StreamEvent) => void,
) {
  const parser = createSseParser(({ data }) => {
    try {
      onEvent(JSON.parse(data) as StreamEvent);
    } catch {
      // Ignore a malformed frame rather than abort the whole run.
    }
  });
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    parser.push(value);
  }
  parser.end();
}

/**
 * Starts a live planning run and streams agent events. Uses fetch + a manual
 * SSE parser because EventSource cannot send a POST body. Resolves when the
 * stream ends; abort with the given signal to cancel.
 */
export function streamPlan(
  input: EventInput,
  onEvent: (event: StreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  return streamEvents(
    '/api/plan',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    },
    onEvent,
  );
}

/** Replays a real recorded run (same SSE format, zero AI calls, no quota used). */
export function streamExample(
  onEvent: (event: StreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  return streamEvents('/api/plan/example', { method: 'GET', signal }, onEvent);
}

/** One concierge turn: the chat so far plus the current brief in, a reply and updated brief out. */
export async function intake(
  messages: IntakeMessage[],
  brief: BriefDraft,
  signal?: AbortSignal,
): Promise<IntakeResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/intake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, brief }),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('Could not reach the Amberox server.', 0);
  }
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as IntakeResponse;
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

/** Asks Devil's Advocate to stress-test a finished plan (code checks + AI mitigations). */
/** Changes a finished plan in the organiser's own words; the code checks run again. */
export async function editPlanRequest(plan: PlanResult, request: string): Promise<EditResult> {
  const response = await fetch(`${API_URL}/api/edit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan, request }),
  });
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as EditResult;
}

export async function stressTestPlan(plan: PlanResult): Promise<StressReport> {
  const response = await fetch(`${API_URL}/api/stress-test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan }),
  });
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as StressReport;
}
