import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createGeminiClient } from './lib/llm.js';

/** Entry point: validate env, wire the Gemini client and start listening. */
function main() {
  const config = loadConfig();
  const llm = createGeminiClient(config.geminiApiKey, config.geminiModels);
  const app = createApp({ config, llm });
  app.listen(config.port, () => {
    console.info(
      `Amberox API listening on :${config.port} (models ${llm.model}, CORS ${config.allowedOrigins.join(', ')})`,
    );
  });
}

main();
