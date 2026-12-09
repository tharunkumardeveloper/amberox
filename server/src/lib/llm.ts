import { GoogleGenAI, ThinkingLevel } from '@google/genai';

/**
 * Which kind of model a call needs. Mastermind and Devil's Advocate reason
 * about the whole plan ("reasoning"); Workhorse fills in items ("fast").
 */
export type ModelTier = 'reasoning' | 'fast';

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
}

/**
 * Minimal model interface the agents depend on. Production uses Gemini; tests
 * inject a scripted fake so the agent loop runs without network calls.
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

export interface GeminiModels {
  reasoning: string;
  fast: string;
  /** Tried in order when the preferred model is rate-limited or unavailable. */
  fallbacks: string[];
}

const REQUEST_TIMEOUT_MS = 45_000;
const MAX_RATE_LIMIT_WAIT_MS = 30_000;

const isRateLimit = (error: unknown) =>
  /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(String((error as Error)?.message ?? error));

/** Reads Gemini's suggested retry delay ("Please retry in 17.08s"), capped. */
export function retryDelayMs(error: unknown): number {
  const match = /retry in ([\d.]+)s|"retryDelay":\s*"(\d+)s"/i.exec(
    String((error as Error)?.message),
  );
  const seconds = match ? Number(match[1] ?? match[2]) : 10;
  return Math.min(Math.ceil(seconds * 1000) + 500, MAX_RATE_LIMIT_WAIT_MS);
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('aborted'));
    });
  });

/**
 * Wraps a raw model call with a model chain: the tier's preferred model first,
 * then the fallbacks (each Gemini model has its own free-tier quota). If every
 * model is rate-limited, waits once for the suggested delay and tries again.
 */
export function withModelFallback(
  call: ModelCall,
  models: GeminiModels,
  wait: typeof sleep = sleep,
): LlmClient {
  const chainFor = (tier: ModelTier) => [
    ...new Set([tier === 'fast' ? models.fast : models.reasoning, ...models.fallbacks]),
  ];
  return {
    model:
      models.reasoning === models.fast ? models.reasoning : `${models.reasoning} + ${models.fast}`,
    async generateJson(request) {
      const chain = chainFor(request.tier ?? 'reasoning');
      let lastError: unknown;
      for (let pass = 0; pass < 2; pass++) {
        let rateLimited = false;
        for (const model of chain) {
          if (request.signal?.aborted) throw new LlmError('Request aborted');
          try {
            return await call(model, request);
          } catch (error) {
            lastError = error;
            rateLimited ||= isRateLimit(error);
          }
        }
        if (!rateLimited || pass === 1) break;
        const delay = retryDelayMs(lastError);
        request.notify?.(
          `Gemini free-tier limit reached; the trio is waiting ${Math.round(delay / 1000)}s before continuing…`,
        );
        await wait(delay, request.signal);
      }
      const message = String((lastError as Error)?.message ?? lastError);
      throw new LlmError(`Gemini request failed: ${message}`, isRateLimit(lastError));
    },
  };
}

/**
 * Gemini client using the official @google/genai SDK: JSON mode with a
 * response schema, low thinking level for speed, and a hard timeout per call.
 */
export function createGeminiClient(apiKey: string, models: GeminiModels): LlmClient {
  const ai = new GoogleGenAI({ apiKey });
  const call: ModelCall = async (
    model,
    { system, prompt, jsonSchema, temperature = 0.4, signal },
  ) => {
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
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
        abortSignal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      },
    });
    if (!response.text) throw new Error('Empty response from model');
    return response.text;
  };
  return withModelFallback(call, models);
}
