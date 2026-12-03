/** Startup environment reporting (never includes the key value). */

import { configFromEnv } from "./ilmu.js";

export function describeEnv(env: NodeJS.ProcessEnv): {
  keyConfigured: boolean;
  baseUrl: string;
} {
  const config = configFromEnv(env);
  return {
    keyConfigured: Boolean(config.apiKey),
    baseUrl: config.baseUrl,
  };
}
