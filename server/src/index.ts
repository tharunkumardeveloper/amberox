import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createLlmClient } from './lib/providers.js';

/** Entry point: validate env, wire the Gemini (+ Groq fallback) client and start listening. */
function main() {
  const config = loadConfig();
  const llm = createLlmClient(
    { geminiApiKey: config.geminiApiKey, groqApiKey: config.groqApiKey },
    config.models,
  );
  const app = createApp({ config, llm, staticDir: process.env.STATIC_DIR || undefined });
  app.listen(config.port, () => {
    // No configuration values in logs (they come from the environment).
    console.info('Amberox API is listening.');
  });
}

main();
