import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  GROQ_PREFIX,
  label,
  withModelFallback,
  type ModelCall,
  type ModelConfig,
} from './llm.js';

/** Provider adapters: the only code that talks to Gemini and Groq. */

const REQUEST_TIMEOUT_MS = 45_000;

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

/** The OpenAI-compatible request body Groq expects. */
function groqBody(model: string, req: Parameters<ModelCall>[1]) {
  return JSON.stringify({
    model: model.slice(GROQ_PREFIX.length),
    messages: [
      { role: 'system', content: req.system },
      { role: 'user', content: req.prompt },
    ],
    temperature: req.temperature ?? 0.4,
    max_completion_tokens: 4096,
    reasoning_effort: 'low',
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'answer', strict: false, schema: req.jsonSchema },
    },
  });
}

interface GroqReply {
  choices?: { message?: { content?: string } }[];
  usage?: { total_tokens?: number };
}

function groqText(data: GroqReply): string {
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('Empty response from Groq');
  return text;
}

/** Groq call (OpenAI-compatible REST) with a JSON-schema response format. */
function groqCall(apiKey: string, fetchImpl: typeof fetch = fetch): ModelCall {
  return async (model, req) => {
    const response = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: groqBody(model, req),
      signal: timeoutSignal(req.signal),
    });
    if (!response.ok) {
      throw new Error(`Groq ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
    const data = (await response.json()) as GroqReply;
    req.onUsage?.({ model: label(model), tokens: data.usage?.total_tokens ?? 0 });
    return groqText(data);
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
