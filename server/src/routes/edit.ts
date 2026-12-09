import express, { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { editPlan } from '../agents/editPlan.js';
import { LlmError, type LlmClient } from '../lib/llm.js';
import { planPayloadSchema } from '../schemas/planPayload.js';

export interface EditRouteDeps {
  llm: LlmClient;
  today: () => string;
}

const editRequestSchema = z
  .object({
    plan: planPayloadSchema,
    request: z
      .string()
      .trim()
      .min(3, 'Say what to change.')
      .max(300, 'Keep the change under 300 characters.'),
  })
  .strict();

const limiter = () =>
  rateLimit({
    windowMs: 10 * 60_000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many edits in a short time. Please wait a few minutes.' },
  });

/** An AbortController that fires when the client disconnects mid-request. */
function abortOnClose(res: Response): AbortController {
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });
  return controller;
}

const editHandler =
  ({ llm, today }: EditRouteDeps) =>
  async (req: Request, res: Response) => {
    const parsed = editRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid edit request.' });
      return;
    }
    const { signal } = abortOnClose(res);
    try {
      const { plan, request } = parsed.data;
      res.json(await editPlan(plan, request, { llm, today: today(), signal }));
    } catch (error) {
      if (signal.aborted) return;
      const status = error instanceof LlmError ? 503 : 500;
      res
        .status(status)
        .json({ error: 'The trio could not apply that change right now. Please try again.' });
    }
  };

/** POST /api/edit — change a finished plan in your own words; the code checks run again. */
export function createEditRouter(deps: EditRouteDeps): Router {
  const router = Router();
  router.post('/edit', limiter(), express.json({ limit: '64kb' }), editHandler(deps));
  return router;
}
