import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createGeminiClient } from './lib/llm.js';

/** Entry point: validate env, wire the Gemini client and start listening. */
function main() {
  const config = loadConfig();
  const llm = createGeminiClient(config.geminiApiKey, config.geminiModel);
  const app = createApp({ config, llm });
  app.listen(config.port, () => {
    console.info(
      `Amberox API listening on :${config.port} (model ${config.geminiModel}, CORS ${config.allowedOrigins.join(', ')})`,
    );
  });
}

main();
