import { z } from 'zod';
import type { GeminiModels } from './lib/llm.js';

/**
 * Default Gemini models. gemini-2.5-flash is closed to new API keys, so we use
 * the current Flash for reasoning (Mastermind, Devil's Advocate) and Flash-Lite
 * for Workhorse. Each model has its own free-tier quota, so they also act as
 * fallbacks for each other.
 */
export const DEFAULT_MODEL = 'gemini-3.5-flash';
export const DEFAULT_WORKER_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_FALLBACK_MODELS =
  'gemini-3.5-flash-lite,gemini-3.5-flash,gemini-3.1-flash-lite';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  GEMINI_API_KEY: z.string().min(10, 'GEMINI_API_KEY is required'),
  GEMINI_MODEL: z.string().min(1).default(DEFAULT_MODEL),
  GEMINI_WORKER_MODEL: z.string().min(1).default(DEFAULT_WORKER_MODEL),
  GEMINI_FALLBACK_MODELS: z.string().default(DEFAULT_FALLBACK_MODELS),
  /** Comma-separated list of allowed browser origins (CORS). */
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  N8N_WEBHOOK_URL: z
    .url()
    .optional()
    .or(z.literal('').transform(() => undefined)),
  N8N_SECRET: z.string().optional(),
});

export interface AppConfig {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  geminiApiKey: string;
  geminiModels: GeminiModels;
  allowedOrigins: string[];
  n8nWebhookUrl?: string;
  n8nSecret?: string;
}

/** Reads and validates environment variables once at startup; exits early with a clear message. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  const e = parsed.data;
  return {
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    geminiApiKey: e.GEMINI_API_KEY,
    geminiModels: {
      reasoning: e.GEMINI_MODEL,
      fast: e.GEMINI_WORKER_MODEL,
      fallbacks: e.GEMINI_FALLBACK_MODELS.split(',')
        .map((m) => m.trim())
        .filter(Boolean),
    },
    allowedOrigins: e.FRONTEND_URL.split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean),
    n8nWebhookUrl: e.N8N_WEBHOOK_URL,
    n8nSecret: e.N8N_SECRET || undefined,
  };
}
