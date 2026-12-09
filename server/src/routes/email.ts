import express, { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { planPayloadSchema } from '../schemas/planPayload.js';

export interface EmailRouteDeps {
  webhookUrl?: string;
  secret?: string;
  fetchImpl?: typeof fetch;
}

/** Only the fields the email needs are accepted and forwarded (everything else is stripped). */
export const emailRequestSchema = z.object({
  email: z.email().max(254),
  plan: planPayloadSchema,
});

const UNAVAILABLE =
  'Email is unavailable right now. Your plan is safe; use Copy, Print or .ics instead.';

const limiter = () =>
  rateLimit({
    windowMs: 15 * 60_000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many emails requested. Please try again later.' },
  });

/** Forwards the plan to n8n with the shared secret; throws if n8n does not accept it. */
async function forward(deps: Required<EmailRouteDeps>, body: z.infer<typeof emailRequestSchema>) {
  const response = await deps.fetchImpl(deps.webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Amberox-Secret': deps.secret },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`n8n responded ${response.status}`);
}

const emailHandler =
  ({ webhookUrl, secret, fetchImpl = fetch }: EmailRouteDeps) =>
  async (req: Request, res: Response) => {
    if (!webhookUrl || !secret) {
      res.status(503).json({ error: UNAVAILABLE });
      return;
    }
    const parsed = emailRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    try {
      await forward({ webhookUrl, secret, fetchImpl }, parsed.data);
      res.json({ ok: true });
    } catch (error) {
      console.error('[email] n8n forward failed:', (error as Error).message);
      res.status(502).json({ error: UNAVAILABLE });
    }
  };

/**
 * POST /api/email-plan — optional. Forwards the plan to an n8n workflow
 * (Gmail + Google Calendar) using a shared-secret header. Fails gracefully
 * with a friendly message when n8n is not configured or not reachable.
 */
export function createEmailRouter(deps: EmailRouteDeps): Router {
  const router = Router();
  router.post('/email-plan', limiter(), express.json({ limit: '64kb' }), emailHandler(deps));
  return router;
}
