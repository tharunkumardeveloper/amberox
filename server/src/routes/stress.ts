import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { runStressTest } from '../agents/stressTest.js';
import type { LlmClient } from '../lib/llm.js';
import { planPayloadSchema } from '../schemas/planPayload.js';

export interface StressRouteDeps {
  llm: LlmClient;
  today: () => string;
}

/**
 * POST /api/stress-test — Devil's Advocate throws four real-world shocks at a
 * finished plan (checked in code) and, for the ones it fails, suggests fixes.
 */
export function createStressRouter({ llm, today }: StressRouteDeps): Router {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 10 * 60_000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many stress tests. Please wait a few minutes.' },
  });

  router.post('/stress-test', limiter, express.json({ limit: '64kb' }), async (req, res) => {
    const parsed = planPayloadSchema.safeParse(req.body?.plan);
    if (!parsed.success) {
      res.status(400).json({ error: 'The plan to stress-test is invalid.' });
      return;
    }
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) controller.abort();
    });
    const report = await runStressTest(parsed.data, {
      llm,
      today: today(),
      signal: controller.signal,
    });
    res.json(report);
  });
  return router;
}
