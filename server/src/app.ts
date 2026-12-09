import path from 'node:path';
import cors from 'cors';
import express, { type ErrorRequestHandler, type Express } from 'express';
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

const BODY_ERRORS: Record<string, string> = {
  'entity.parse.failed': 'Request body must be valid JSON.',
  'entity.too.large': 'Request body is too large.',
};

/** A safe message for an unexpected error: internals are logged, never returned. */
export function errorMessage(error: { type?: string } | undefined, status: number): string {
  const known = error?.type ? BODY_ERRORS[error.type] : undefined;
  if (known) return known;
  return status < 500 ? 'Bad request.' : 'Internal server error.';
}

// Express recognises an error handler by its four parameters.
// eslint-disable-next-line max-params
const onError: ErrorRequestHandler = (error, _req, res, _next) => {
  const status = typeof error?.status === 'number' ? error.status : 500;
  if (status >= 500) console.error('[server] unexpected error:', error);
  if (!res.headersSent) res.status(status).json({ error: errorMessage(error, status) });
};

/** Security middleware: helmet headers, CORS allow-list, global rate limit. */
function useSecurity(app: Express, allowedOrigins: string[]) {
  app.set('trust proxy', 1); // Vercel's / Cloud Run's proxy terminates TLS in front of us.
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) =>
        callback(null, !origin || allowedOrigins.includes(origin.replace(/\/$/, ''))),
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
}

/** Health, public config and the agent routes, all under /api. */
function useRoutes(app: Express, deps: AppDeps & { today: () => string }) {
  const { config, llm, today, replayDelayMs, fetchImpl } = deps;
  app.get(['/health', '/api/health'], (_req, res) => {
    res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
  });
  const emailEnabled = Boolean(config.n8nWebhookUrl && config.n8nSecret);
  app.get('/api/config', (_req, res) => {
    res.json({ emailEnabled, chatEnabled: true, model: llm.model, exampleInput: EXAMPLE_INPUT });
  });
  const webhook = { webhookUrl: config.n8nWebhookUrl, secret: config.n8nSecret, fetchImpl };
  app.use('/api', createEmailRouter(webhook));
  app.use('/api', createIntakeRouter({ llm, today }));
  app.use('/api', createStressRouter({ llm, today }));
  app.use('/api', createEditRouter({ llm, today }));
  app.use('/api', express.json({ limit: '8kb' }), createPlanRouter({ llm, today, replayDelayMs }));
}

/** Serves the built client with an SPA fallback (single-container deploys). */
function useStatic(app: Express, staticDir: string) {
  app.use(express.static(staticDir, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.resolve(staticDir, 'index.html'));
  });
}

/**
 * Builds the Express app (no listen) so tests can drive it with supertest.
 * Security: helmet headers, CORS restricted to FRONTEND_URL, a small JSON body
 * limit, global + per-route rate limits, and JSON errors that never leak stacks.
 */
export function createApp(deps: AppDeps): Express {
  const app = express();
  useSecurity(app, deps.config.allowedOrigins);
  useRoutes(app, { ...deps, today: deps.today ?? todayIso });
  if (deps.staticDir) useStatic(app, deps.staticDir);
  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });
  app.use(onError);
  return app;
}
