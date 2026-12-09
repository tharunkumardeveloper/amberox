import express, { Router } from 'express';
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

/**
 * POST /api/email-plan — optional. Forwards the plan to an n8n workflow
 * (Gmail + Google Calendar) using a shared-secret header. Fails gracefully
 * with a friendly message when n8n is not configured or not reachable.
 */
export function createEmailRouter({
  webhookUrl,
  secret,
  fetchImpl = fetch,
}: EmailRouteDeps): Router {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many emails requested. Please try again later.' },
  });

  router.post('/email-plan', limiter, express.json({ limit: '64kb' }), async (req, res) => {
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
      const response = await fetchImpl(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Amberox-Secret': secret },
        body: JSON.stringify(parsed.data),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`n8n responded ${response.status}`);
      res.json({ ok: true });
    } catch (error) {
      console.error('[email] n8n forward failed:', (error as Error).message);
      res.status(502).json({ error: UNAVAILABLE });
    }
  });
  return router;
}
