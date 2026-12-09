import { Router } from 'express';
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
import { makeEventInputSchema } from '../schemas/input.js';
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

/** Streams stored events with the given per-event delays, stopping if the client leaves. */
async function replay(
  channel: SseChannel,
  events: StreamEvent[],
  delays: number[],
  signal: AbortSignal,
  patchStart: (event: StreamEvent) => StreamEvent,
) {
  for (const [i, event] of events.entries()) {
    if (signal.aborted) break;
    await sleep(delays[i]);
    channel.send(event.type === 'run_started' ? patchStart(event) : event);
  }
  channel.close();
}

/** Opens an SSE channel plus an AbortController that fires when the client disconnects. */
function openStream(res: Parameters<typeof openSse>[0]) {
  const channel = openSse(res);
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });
  return { channel, controller };
}

/**
 * POST /api/plan — validates the event input with zod, then streams the agent
 * trio's work as Server-Sent Events. Identical requests within 15 minutes are
 * replayed from an in-memory cache instead of calling Gemini again.
 */
export function createPlanRouter({ llm, today, replayDelayMs = 120 }: PlanRouteDeps): Router {
  const router = Router();
  const cache = new TtlCache<StreamEvent[]>(CACHE_TTL_MS, CACHE_MAX_ENTRIES);
  const inputSchema = makeEventInputSchema(today);

  const limiter = rateLimit({
    windowMs: 10 * 60_000,
    limit: 12,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many plans requested. Please wait a few minutes and try again.' },
  });

  const exampleLimiter = rateLimit({
    windowMs: 10 * 60_000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many replays requested. Please wait a few minutes.' },
  });

  /** GET /api/plan/example — replays a real recorded run: instant, zero AI quota. */
  router.get('/plan/example', exampleLimiter, async (_req, res) => {
    const { channel, controller } = openStream(res);
    await replay(channel, EXAMPLE_EVENTS, replayDelays(EXAMPLE_EVENTS), controller.signal, (e) => ({
      ...e,
      cached: true,
      recorded: true,
      message: `${e.message} (recorded real run: 0 AI calls)`,
    }));
  });

  router.post('/plan', limiter, async (req, res) => {
    const parsed = inputSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please check the highlighted fields.',
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      });
      return;
    }
    const input = parsed.data;
    const day = today();
    const key = cacheKey({ input, day, model: llm.model });
    const { channel, controller } = openStream(res);

    const cached = cache.get(key);
    if (cached) {
      const delays = cached.map(() => replayDelayMs);
      await replay(channel, cached, delays, controller.signal, (e) => ({
        ...e,
        cached: true,
        message: `${e.message} (instant replay from cache)`,
      }));
      return;
    }

    const startedAt = Date.now();
    const events: StreamEvent[] = [];
    const emit = (event: NewEvent) => {
      const full = { ...event, seq: events.length, t: Date.now() - startedAt } as StreamEvent;
      events.push(full);
      channel.send(full);
    };

    emit({
      type: 'run_started',
      agent: 'system',
      cached: false,
      message: `Brief received: ${input.eventType}, ${input.guests} guests, ${inr(input.budget)}`,
    });
    try {
      const result = await runPlanner({ llm, input, emit, today: day, signal: controller.signal });
      emit({ type: 'run_completed', agent: 'system', result, message: completionMessage(result) });
      cache.set(key, events);
    } catch (error) {
      if (!controller.signal.aborted && error instanceof LlmError) {
        // Every model unavailable: fall back to the deterministic planner, which is
        // checked by the same 5 validators and labelled as rule-based in the UI.
        console.error('[plan] AI unavailable, using rule-based planner:', error.message);
        const result = buildRulePlan(input, day, startedAt);
        emit({
          type: 'run_completed',
          agent: 'system',
          result,
          message: `AI agents unavailable; ${completionMessage(result)} (rule-based planner)`,
        });
      } else if (!controller.signal.aborted) {
        console.error('[plan] run failed:', (error as Error).message);
        emit({
          type: 'run_failed',
          agent: 'system',
          error: friendlyError(error),
          rateLimited: error instanceof LlmError && error.rateLimited,
          message: 'The agents hit a snag.',
        });
      }
    } finally {
      channel.close();
    }
  });

  return router;
}
