import { z } from 'zod';
import { LlmError, type LlmClient, type ModelTier } from './llm.js';

/** Thrown when an agent still returns unusable output after its one retry. */
export class AgentOutputError extends Error {
  constructor(
    readonly agent: string,
    readonly detail: string,
  ) {
    super(`${agent} returned invalid output: ${detail}`);
    this.name = 'AgentOutputError';
  }
}

const schemaCache = new WeakMap<z.ZodType, Record<string, unknown>>();

/** Converts a zod schema to the JSON Schema sent to Gemini (cached per schema). */
export function toResponseSchema(schema: z.ZodType): Record<string, unknown> {
  let json = schemaCache.get(schema);
  if (!json) {
    const rest: Record<string, unknown> = {
      ...z.toJSONSchema(schema, {
        target: 'draft-7',
        io: 'input',
        unrepresentable: 'any',
      }),
    };
    delete rest.$schema;
    json = rest;
    schemaCache.set(schema, json);
  }
  return json;
}

/**
 * Parses model text as JSON and validates it with zod. Tolerates a ```json
 * fence. Returns a discriminated result instead of throwing so the caller can
 * build precise retry feedback.
 */
export function parseAgentJson<T>(
  text: string,
  schema: z.ZodType<T>,
): { ok: true; data: T } | { ok: false; error: string } {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '');
  let raw: unknown;
  try {
    raw = JSON.parse(cleaned);
  } catch {
    return { ok: false, error: 'Response was not valid JSON.' };
  }
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data };
  const issues = result.error.issues
    .slice(0, 6)
    .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('; ');
  return { ok: false, error: issues };
}

export interface AgentCall<T> {
  agent: string;
  llm: LlmClient;
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  temperature?: number;
  tier?: ModelTier;
  signal?: AbortSignal;
}

/** Total attempts per agent call: the first try plus exactly one retry. */
export const MAX_ATTEMPTS = 2;

/**
 * Calls the model in JSON mode and validates the answer. If the call fails or
 * the output is not valid JSON / fails the schema, it retries exactly once
 * (with the validation errors appended); a second failure is thrown.
 */
export async function callAgentJson<T>(call: AgentCall<T>): Promise<T> {
  const jsonSchema = toResponseSchema(call.schema);
  let prompt = call.prompt;
  let lastError = '';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const text = await askOnce(call, { prompt, jsonSchema }, attempt === MAX_ATTEMPTS);
    if (text === null) continue;
    const parsed = parseAgentJson(text, call.schema);
    if (parsed.ok) return parsed.data;
    lastError = parsed.error;
    prompt = `${call.prompt}\n\nYOUR PREVIOUS ANSWER WAS REJECTED: ${lastError}\nReturn corrected JSON that matches the schema exactly.`;
  }
  throw new AgentOutputError(call.agent, lastError);
}

/** One model call. Returns null when a retry makes sense, and rethrows when it doesn't. */
async function askOnce<T>(
  call: AgentCall<T>,
  ask: { prompt: string; jsonSchema: Record<string, unknown> },
  last: boolean,
): Promise<string | null> {
  const { system, temperature, tier, signal } = call;
  try {
    return await call.llm.generateJson({ system, temperature, tier, signal, ...ask });
  } catch (error) {
    // Rate limits were already waited out inside the client; don't hammer the API again.
    const rateLimited = error instanceof LlmError && error.rateLimited;
    if (last || rateLimited || signal?.aborted) throw error;
    return null;
  }
}
