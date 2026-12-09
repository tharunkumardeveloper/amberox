import { GoogleGenAI, ThinkingLevel } from '@google/genai';

/**
 * Which kind of model a call needs. Mastermind and Devil's Advocate reason
 * about the whole plan ("reasoning"); Workhorse fills in items ("fast"); the
 * concierge chat needs the lowest latency ("chat").
 */
export type ModelTier = 'reasoning' | 'fast' | 'chat';

/** A single JSON-mode request to a language model. */
export interface LlmRequest {
  /** Agent system prompt (Role → Context → Task → Constraints → Output → Example). */
  system: string;
  /** User turn: task instructions plus delimited DATA blocks. */
  prompt: string;
  /** JSON Schema the response must follow (generated from the zod schema). */
  jsonSchema: Record<string, unknown>;
  temperature?: number;
  tier?: ModelTier;
  /** Aborts the call when the client disconnects. */
  signal?: AbortSignal;
  /** Receives user-facing notices (e.g. "waiting for rate limit"). */
  notify?: (message: string) => void;
  /** Receives the model and token count of each successful call (run receipt). */
  onUsage?: (usage: { model: string; tokens: number }) => void;
}

/**
 * Minimal model interface the agents depend on. Production uses Gemini (with
 * Groq as a fallback); tests inject a scripted fake so no network is used.
 */
export interface LlmClient {
  readonly model: string;
  generateJson(request: LlmRequest): Promise<string>;
}

/** Thrown when the model call itself fails (network, quota, timeout). */
export class LlmError extends Error {
  constructor(
    message: string,
    readonly rateLimited = false,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}

/** Raw call to one model; injectable so the fallback logic can be unit-tested. */
export type ModelCall = (model: string, request: LlmRequest) => Promise<string>;

/**
 * Model per tier plus an ordered fallback chain. Names prefixed with `groq:`
 * are served by Groq; everything else by Gemini.
 */
export interface ModelConfig {
  reasoning: string;
  fast: string;
  chat: string;
  /** Tried in order when the preferred model is rate-limited or unavailable. */
  fallbacks: string[];
}

export const GROQ_PREFIX = 'groq:';
const REQUEST_TIMEOUT_MS = 45_000;
const MAX_RATE_LIMIT_WAIT_MS = 30_000;

const isRateLimit = (error: unknown) =>
  /\b429\b|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(String((error as Error)?.message ?? error));

/**
 * Reads the provider's suggested retry delay, capped. Understands Gemini
 * ("Please retry in 17.08s", "retryDelay": "17s") and Groq ("try again in 255ms").
 */
export function retryDelayMs(error: unknown): number {
  const text = String((error as Error)?.message);
  const match = /(?:retry|try again) in ([\d.]+)\s*(ms|s)|"retryDelay":\s*"(\d+)s"/i.exec(text);
  const ms = !match
    ? 10_000
    : match[3]
      ? Number(match[3]) * 1000
      : Number(match[1]) * (match[2].toLowerCase() === 'ms' ? 1 : 1000);
  return Math.min(Math.ceil(ms) + 500, MAX_RATE_LIMIT_WAIT_MS);
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('aborted'));
    });
  });

const label = (model: string) =>
  model.startsWith(GROQ_PREFIX) ? `Groq ${model.slice(GROQ_PREFIX.length)}` : model;

interface ChainAttempt {
  text?: string;
  error?: unknown;
  rateLimited: boolean;
}

/** Tells the user when a rate-limited step moves on to a Groq model. */
function announceSwitch(chain: string[], index: number, request: LlmRequest) {
  const model = chain[index];
  if (!model.startsWith(GROQ_PREFIX)) return;
  const previous = chain[index - 1];
  const busy = previous.startsWith(GROQ_PREFIX) ? label(previous) : 'Gemini';
  request.notify?.(`${busy} is busy, so this step is switching to ${label(model)}…`);
}

/** Tries each model in the chain once, in order; returns the first answer. */
async function tryChain(
  call: ModelCall,
  chain: string[],
  request: LlmRequest,
): Promise<ChainAttempt> {
  let rateLimited = false;
  let error: unknown;
  for (const [index, model] of chain.entries()) {
    if (request.signal?.aborted) throw new LlmError('Request aborted');
    if (index > 0 && rateLimited) announceSwitch(chain, index, request);
    try {
      return { text: await call(model, request), rateLimited };
    } catch (caught) {
      error = caught;
      rateLimited ||= isRateLimit(caught);
    }
  }
  return { error, rateLimited };
}

/**
 * Wraps a raw model call with a model chain: the tier's preferred model first,
 * then the fallbacks (each model has its own free-tier quota). If every model
 * is rate-limited, waits once for the suggested delay and tries again.
 */
export function withModelFallback(
  call: ModelCall,
  models: ModelConfig,
  wait: typeof sleep = sleep,
): LlmClient {
  const chainFor = (tier: ModelTier) => [...new Set([models[tier], ...models.fallbacks])];
  const base =
    models.reasoning === models.fast ? models.reasoning : `${models.reasoning} + ${models.fast}`;
  const hasGroq = chainFor('reasoning').some((m) => m.startsWith(GROQ_PREFIX));
  return {
    model: hasGroq ? `${base} (Groq fallback)` : base,
    async generateJson(request) {
      const chain = chainFor(request.tier ?? 'reasoning');
      let attempt = await tryChain(call, chain, request);
      if (attempt.text === undefined && attempt.rateLimited) {
        const delay = retryDelayMs(attempt.error);
        request.notify?.(
          `AI free-tier limit reached; the trio is waiting ${Math.round(delay / 1000)}s before continuing…`,
        );
        await wait(delay, request.signal);
        attempt = await tryChain(call, chain, request);
      }
      if (attempt.text !== undefined) return attempt.text;
      const message = String((attempt.error as Error)?.message ?? attempt.error);
      throw new LlmError(`Model request failed: ${message}`, isRateLimit(attempt.error));
    },
  };
}

function timeoutSignal(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/** Gemini call via the official SDK: JSON mode + response schema + low thinking level. */
function geminiCall(apiKey: string): ModelCall {
  const ai = new GoogleGenAI({ apiKey });
  return async (model, { system, prompt, jsonSchema, temperature = 0.4, signal, onUsage }) => {
    const response = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        systemInstruction: system,
        responseMimeType: 'application/json',
        responseJsonSchema: jsonSchema,
        temperature,
        maxOutputTokens: 4096,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: timeoutSignal(signal),
      },
    });
    if (!response.text) throw new Error('Empty response from model');
    onUsage?.({ model, tokens: response.usageMetadata?.totalTokenCount ?? 0 });
    return response.text;
  };
}

/** Groq call (OpenAI-compatible REST) with a JSON-schema response format. */
function groqCall(apiKey: string, fetchImpl: typeof fetch = fetch): ModelCall {
  return async (model, { system, prompt, jsonSchema, temperature = 0.4, signal, onUsage }) => {
    const response = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: model.slice(GROQ_PREFIX.length),
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
        temperature,
        max_completion_tokens: 4096,
        reasoning_effort: 'low',
        response_format: {
          type: 'json_schema',
          json_schema: { name: 'answer', strict: false, schema: jsonSchema },
        },
      }),
      signal: timeoutSignal(signal),
    });
    if (!response.ok) {
      throw new Error(`Groq ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { total_tokens?: number };
    };
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error('Empty response from Groq');
    onUsage?.({ model: label(model), tokens: data.usage?.total_tokens ?? 0 });
    return text;
  };
}

export interface LlmKeys {
  geminiApiKey: string;
  groqApiKey?: string;
}

/**
 * Production client: routes `groq:` models to Groq and everything else to
 * Gemini, wrapped in the fallback chain. Groq models are dropped from the
 * chain when no Groq key is configured.
 */
export function createLlmClient({ geminiApiKey, groqApiKey }: LlmKeys, models: ModelConfig) {
  const gemini = geminiCall(geminiApiKey);
  const groq = groqApiKey ? groqCall(groqApiKey) : undefined;
  const usable = (m: string) => !m.startsWith(GROQ_PREFIX) || Boolean(groq);
  const config: ModelConfig = {
    reasoning: models.reasoning,
    fast: models.fast,
    chat: usable(models.chat) ? models.chat : models.fast,
    fallbacks: models.fallbacks.filter(usable),
  };
  const call: ModelCall = (model, request) =>
    model.startsWith(GROQ_PREFIX) && groq ? groq(model, request) : gemini(model, request);
  return withModelFallback(call, config);
}
