import { GoogleGenAI, ThinkingLevel } from '@google/genai';

/** A single JSON-mode request to a language model. */
export interface LlmRequest {
  /** Agent system prompt (Role → Context → Task → Constraints → Output → Example). */
  system: string;
  /** User turn: task instructions plus delimited DATA blocks. */
  prompt: string;
  /** JSON Schema the response must follow (generated from the zod schema). */
  jsonSchema: Record<string, unknown>;
  temperature?: number;
  /** Aborts the call when the client disconnects. */
  signal?: AbortSignal;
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
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}

const REQUEST_TIMEOUT_MS = 45_000;

/**
 * Gemini Flash client using the official @google/genai SDK in JSON mode with a
 * response schema, low thinking budget (speed) and a hard timeout per call.
 */
export function createGeminiClient(apiKey: string, model: string): LlmClient {
  const ai = new GoogleGenAI({ apiKey });
  return {
    model,
    async generateJson({ system, prompt, jsonSchema, temperature = 0.4, signal }) {
      try {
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
            abortSignal: signal
              ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
              : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          },
        });
        const text = response.text;
        if (!text) throw new LlmError('Empty response from model');
        return text;
      } catch (error) {
        if (error instanceof LlmError) throw error;
        throw new LlmError(`Gemini request failed: ${(error as Error).message}`, error);
      }
    },
  };
}
