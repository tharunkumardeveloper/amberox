import path from 'node:path';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { AppConfig } from './config.js';
import type { LlmClient } from './lib/llm.js';
import { todayIso } from './lib/time.js';
import { EXAMPLE_INPUT } from './lib/recordedRun.js';
import { createEmailRouter } from './routes/email.js';
import { createIntakeRouter } from './routes/intake.js';
import { createPlanRouter } from './routes/plan.js';
import { createEditRouter } from './routes/edit.js';
import { createStressRouter } from './routes/stress.js';

export interface AppDeps {
  config: Pick<AppConfig, 'allowedOrigins' | 'n8nWebhookUrl' | 'n8nSecret'>;
  llm: LlmClient;
  today?: () => string;
  replayDelayMs?: number;
  fetchImpl?: typeof fetch;
  /** Built client to serve (single-container deploys such as Cloud Run). Vercel serves it from the CDN instead. */
  staticDir?: string;
}

/**
 * Builds the Express app (no listen) so tests can drive it with supertest.
 * Security: helmet headers, CORS restricted to FRONTEND_URL, a small JSON body
 * limit, global + per-route rate limits, and JSON errors that never leak stacks.
 */
export function createApp({
  config,
  llm,
  today = todayIso,
  replayDelayMs,
  fetchImpl,
  staticDir,
}: AppDeps) {
  const app = express();
  app.set('trust proxy', 1); // Vercel's / Cloud Run's proxy terminates TLS in front of us.
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) =>
        callback(null, !origin || config.allowedOrigins.includes(origin.replace(/\/$/, ''))),
      methods: ['GET', 'POST'],
      allowedHeaders: ['Content-Type', 'Accept'],
      maxAge: 600,
    }),
  );
  app.use(
    rateLimit({
      windowMs: 15 * 60_000,
      limit: 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Too many requests. Please slow down.' },
    }),
  );

  const health: express.RequestHandler = (_req, res) => {
    res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
  };
  app.get(['/health', '/api/health'], health);

  const emailEnabled = Boolean(config.n8nWebhookUrl && config.n8nSecret);
  app.get('/api/config', (_req, res) => {
    res.json({ emailEnabled, chatEnabled: true, model: llm.model, exampleInput: EXAMPLE_INPUT });
  });

  app.use(
    '/api',
    createEmailRouter({ webhookUrl: config.n8nWebhookUrl, secret: config.n8nSecret, fetchImpl }),
  );
  app.use('/api', createIntakeRouter({ llm, today }));
  app.use('/api', createStressRouter({ llm, today }));
  app.use('/api', createEditRouter({ llm, today }));
  app.use('/api', express.json({ limit: '8kb' }), createPlanRouter({ llm, today, replayDelayMs }));

  if (staticDir) {
    app.use(express.static(staticDir, { index: false, maxAge: '1h' }));
    // SPA fallback: any other GET outside /api gets the app shell.
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.resolve(staticDir, 'index.html'));
    });
  }

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    const status = typeof error?.status === 'number' ? error.status : 500;
    if (status >= 500) console.error('[server] unexpected error:', error);
    const message =
      error?.type === 'entity.parse.failed'
        ? 'Request body must be valid JSON.'
        : error?.type === 'entity.too.large'
          ? 'Request body is too large.'
          : status < 500
            ? 'Bad request.'
            : 'Internal server error.';
    if (!res.headersSent) res.status(status).json({ error: message });
  };
  app.use(onError);

  return app;
}
