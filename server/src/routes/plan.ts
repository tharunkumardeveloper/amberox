import { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { completionMessage, runPlanner } from '../agents/orchestrator.js';
import { buildRulePlan } from '../agents/rulePlanner.js';
import { AgentOutputError } from '../lib/agentJson.js';
import { cacheKey, TtlCache } from '../lib/cache.js';
import { inr } from '../lib/format.js';
import { LlmError, type LlmClient } from '../lib/llm.js';
import { EXAMPLE_EVENTS, replayDelays } from '../lib/recordedRun.js';
import { openSse, type SseChannel } from '../lib/sse.js';
import { makeEventInputSchema, type EventInput } from '../schemas/input.js';
import type { NewEvent, StreamEvent } from '../types.js';

export interface PlanRouteDeps {
  llm: LlmClient;
  today: () => string;
  /** Delay between replayed events on a cache hit, so the UI still animates. */
  replayDelayMs?: number;
}

const CACHE_TTL_MS = 15 * 60_000;
const CACHE_MAX_ENTRIES = 50;

/** Maps internal failures to a message that is safe and useful to show users. */
export function friendlyError(error: unknown): string {
  if (error instanceof AgentOutputError) {
    return 'The AI returned an unusable answer twice in a row. Please try again, or simplify your notes.';
  }
  if (error instanceof LlmError) {
    return error.rateLimited
      ? 'The AI service is busy right now (rate limit). Please wait a minute and try again.'
      : 'We could not reach the AI service. Please try again in a moment.';
  }
  return 'Something went wrong while planning. Please try again.';
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Stream = { channel: SseChannel; controller: AbortController };

interface Replay {
  events: StreamEvent[];
  delays: number[];
  patchStart: (event: StreamEvent) => StreamEvent;
}

/** Streams stored events with the given per-event delays, stopping if the client leaves. */
async function replay({ channel, controller }: Stream, { events, delays, patchStart }: Replay) {
  for (const [i, event] of events.entries()) {
    if (controller.signal.aborted) break;
    await sleep(delays[i]);
    channel.send(event.type === 'run_started' ? patchStart(event) : event);
  }
  channel.close();
}

/** Opens an SSE channel plus an AbortController that fires when the client disconnects. */
function openStream(res: Response) {
  const channel = openSse(res);
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });
  return { channel, controller };
}

const limiter = (limit: number, error: string) =>
  rateLimit({
    windowMs: 10 * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error },
  });

/** Emits numbered, timestamped events to the browser and keeps them for the cache. */
function recorder(channel: SseChannel) {
  const startedAt = Date.now();
  const events: StreamEvent[] = [];
  const emit = (event: NewEvent) => {
    const full = { ...event, seq: events.length, t: Date.now() - startedAt } as StreamEvent;
    events.push(full);
    channel.send(full);
  };
  return { startedAt, events, emit };
}

/**
 * When the run fails: if no model was reachable, the rule-based planner builds
 * the plan instead (checked by the same validators, labelled in the UI);
 * any other failure becomes a friendly error event.
 */
function handleFailure(
  error: unknown,
  emit: (event: NewEvent) => void,
  run: { input: EventInput; day: string; startedAt: number },
) {
  if (error instanceof LlmError) {
    console.error('[plan] AI unavailable, using rule-based planner:', error.message);
    const result = buildRulePlan(run.input, run.day, run.startedAt);
    const message = `AI agents unavailable; ${completionMessage(result)} (rule-based planner)`;
    emit({ type: 'run_completed', agent: 'system', result, message });
    return;
  }
  console.error('[plan] run failed:', (error as Error).message);
  emit({
    type: 'run_failed',
    agent: 'system',
    error: friendlyError(error),
    rateLimited: false,
    message: 'The agents hit a snag.',
  });
}

/** GET /api/plan/example — replays a real recorded run: instant, zero AI quota. */
async function replayExample(_req: Request, res: Response) {
  await replay(openStream(res), {
    events: EXAMPLE_EVENTS,
    delays: replayDelays(EXAMPLE_EVENTS),
    patchStart: (e) => ({
      ...e,
      cached: true,
      recorded: true,
      message: `${e.message} (recorded real run: 0 AI calls)`,
    }),
  });
}

interface LiveDeps {
  llm: LlmClient;
  cache: TtlCache<StreamEvent[]>;
  replayDelayMs: number;
}

interface LiveRun {
  input: EventInput;
  day: string;
  key: string;
}

/** Runs the agent trio live, streaming each event; a finished run is cached. */
async function runAgents(deps: LiveDeps, run: LiveRun, { channel, controller }: Stream) {
  const { input, day } = run;
  const { startedAt, events, emit } = recorder(channel);
  const message = `Brief received: ${input.eventType}, ${input.guests} guests, ${inr(input.budget)}`;
  emit({ type: 'run_started', agent: 'system', cached: false, message });
  try {
    const result = await runPlanner({
      llm: deps.llm,
      input,
      emit,
      today: day,
      signal: controller.signal,
    });
    emit({ type: 'run_completed', agent: 'system', result, message: completionMessage(result) });
    deps.cache.set(run.key, events);
  } catch (error) {
    if (!controller.signal.aborted) handleFailure(error, emit, { input, day, startedAt });
  } finally {
    channel.close();
  }
}

/** Replays an identical recent run from the cache, or runs the agents. */
async function runLive(deps: LiveDeps, run: LiveRun, res: Response) {
  const stream = openStream(res);
  const cached = deps.cache.get(run.key);
  if (!cached) return runAgents(deps, run, stream);
  await replay(stream, {
    events: cached,
    delays: cached.map(() => deps.replayDelayMs),
    patchStart: (e) => ({
      ...e,
      cached: true,
      message: `${e.message} (instant replay from cache)`,
    }),
  });
}

/**
 * POST /api/plan — validates the event input with zod, then streams the agent
 * trio's work as Server-Sent Events. Identical requests within 15 minutes are
 * replayed from an in-memory cache instead of calling Gemini again.
 */
export function createPlanRouter({ llm, today, replayDelayMs = 120 }: PlanRouteDeps): Router {
  const router = Router();
  const deps: LiveDeps = {
    llm,
    replayDelayMs,
    cache: new TtlCache(CACHE_TTL_MS, CACHE_MAX_ENTRIES),
  };
  const inputSchema = makeEventInputSchema(today);
  const replays = limiter(60, 'Too many replays requested. Please wait a few minutes.');
  const plans = limiter(12, 'Too many plans requested. Please wait a few minutes and try again.');
  router.get('/plan/example', replays, replayExample);
  router.post('/plan', plans, async (req, res) => {
    const parsed = inputSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const fieldErrors = z.flattenError(parsed.error).fieldErrors;
      res.status(400).json({ error: 'Please check the highlighted fields.', fieldErrors });
      return;
    }
    const day = today();
    const key = cacheKey({ input: parsed.data, day, model: llm.model });
    await runLive(deps, { input: parsed.data, day, key }, res);
  });
  return router;
}
