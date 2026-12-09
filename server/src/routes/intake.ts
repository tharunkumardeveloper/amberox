import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { runIntake } from '../agents/concierge.js';
import type { LlmClient } from '../lib/llm.js';
import { intakeRequestSchema } from '../schemas/intake.js';

export interface IntakeRouteDeps {
  llm: LlmClient;
  today: () => string;
}

/**
 * POST /api/intake — the concierge chat. Validates the conversation with zod,
 * asks the fast model (Groq, falling back to Gemini) to extract brief fields,
 * and returns only values that pass the event-input validators.
 */
export function createIntakeRouter({ llm, today }: IntakeRouteDeps): Router {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 10 * 60_000,
    limit: 40,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many messages. Please wait a few minutes and try again.' },
  });

  router.post('/intake', limiter, express.json({ limit: '24kb' }), async (req, res) => {
    const parsed = intakeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Messages must be 1–600 characters (max 16 per chat).' });
      return;
    }
    try {
      res.json(await runIntake(llm, parsed.data, today));
    } catch (error) {
      console.error('[intake] failed:', (error as Error).message);
      res.status(503).json({
        error: 'The concierge is offline right now. You can fill in the brief card directly.',
      });
    }
  });
  return router;
}
