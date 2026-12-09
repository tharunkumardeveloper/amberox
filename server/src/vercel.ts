import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createLlmClient } from './lib/providers.js';

/**
 * Vercel entry: the same Express app as `index.ts`, exported instead of
 * listening. Vercel runs it as one Node.js function behind /api/* (see the
 * root vercel.json), on the same origin as the web app, so no CORS is needed
 * in production. Built once per instance and reused across requests.
 */
const config = loadConfig();
const llm = createLlmClient(
  { geminiApiKey: config.geminiApiKey, groqApiKey: config.groqApiKey },
  config.models,
);

export default createApp({ config, llm });
