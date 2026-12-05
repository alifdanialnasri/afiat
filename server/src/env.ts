/** Startup environment reporting (never includes the key value). */

import { configFromEnv, geminiConfigFromEnv } from "./ilmu.js";

export function describeEnv(env: NodeJS.ProcessEnv): {
  keyConfigured: boolean;
  baseUrl: string;
  geminiConfigured: boolean;
  geminiModel: string;
} {
  const config = configFromEnv(env);
  const gemini = geminiConfigFromEnv(env);
  return {
    keyConfigured: Boolean(config.apiKey),
    baseUrl: config.baseUrl,
    geminiConfigured: Boolean(gemini.apiKey),
    geminiModel: gemini.model,
  };
}
