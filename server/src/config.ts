import { z } from 'zod';
import { GROQ_PREFIX, type ModelConfig } from './lib/llm.js';

/**
 * Default models. gemini-2.5-flash is closed to new API keys, so we use the
 * current Flash for reasoning (Mastermind, Devil's Advocate) and Flash-Lite for
 * Workhorse. Each model has its own free-tier quota, so they also back each
 * other up; Groq (gpt-oss-120b) is the last resort and powers the fast
 * concierge chat when a GROQ_API_KEY is set.
 */
export const DEFAULT_MODEL = 'gemini-3.5-flash';
export const DEFAULT_WORKER_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_GROQ_MODELS = 'openai/gpt-oss-120b,openai/gpt-oss-20b';
export const DEFAULT_FALLBACK_MODELS =
  'gemini-3.5-flash-lite,gemini-3.5-flash,gemini-3.1-flash-lite';

const optionalUrl = z
  .url()
  .optional()
  .or(z.literal('').transform(() => undefined));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  GEMINI_API_KEY: z.string().min(10, 'GEMINI_API_KEY is required'),
  GEMINI_MODEL: z.string().min(1).default(DEFAULT_MODEL),
  GEMINI_WORKER_MODEL: z.string().min(1).default(DEFAULT_WORKER_MODEL),
  GEMINI_FALLBACK_MODELS: z.string().default(DEFAULT_FALLBACK_MODELS),
  GROQ_API_KEY: z.string().optional(),
  /** Comma-separated Groq models: the first powers the concierge, all act as fallbacks. */
  GROQ_MODELS: z.string().min(1).default(DEFAULT_GROQ_MODELS),
  /** Comma-separated list of allowed browser origins (CORS). */
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  N8N_WEBHOOK_URL: optionalUrl,
  N8N_SECRET: z.string().optional(),
});

export interface AppConfig {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  geminiApiKey: string;
  groqApiKey?: string;
  models: ModelConfig;
  allowedOrigins: string[];
  n8nWebhookUrl?: string;
  n8nSecret?: string;
}

const list = (value: string) =>
  value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

/** Reads and validates environment variables once at startup; exits early with a clear message. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  const e = parsed.data;
  const groqModels = list(e.GROQ_MODELS).map((m) => `${GROQ_PREFIX}${m}`);
  return {
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    geminiApiKey: e.GEMINI_API_KEY,
    groqApiKey: e.GROQ_API_KEY || undefined,
    models: {
      reasoning: e.GEMINI_MODEL,
      fast: e.GEMINI_WORKER_MODEL,
      chat: groqModels[0],
      fallbacks: [...list(e.GEMINI_FALLBACK_MODELS), ...groqModels],
    },
    allowedOrigins: list(e.FRONTEND_URL).map((o) => o.replace(/\/$/, '')),
    n8nWebhookUrl: e.N8N_WEBHOOK_URL,
    n8nSecret: e.N8N_SECRET || undefined,
  };
}
