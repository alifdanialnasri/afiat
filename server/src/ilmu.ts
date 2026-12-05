/**
 * Thin ILMU API client (OpenAI-compatible chat completions).
 *
 * - Base URL and model names come from env with the defaults from
 *   docs/build-spec.md section 1.
 * - reasoning_effort:"low" is sent ONLY to GLM chat models, never to
 *   ilmu-vision-v1.3.
 * - 60 s timeout, one retry (after ~1 s) on 429/5xx, never on other 4xx.
 * - Request and response bodies are never logged (hard constraint).
 */

export type ChatContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string | ChatContentPart[];
};

export class IlmuError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly retryable: boolean = false
  ) {
    super(message);
    this.name = "IlmuError";
  }
}

export class MissingApiKeyError extends Error {
  constructor() {
    super("ILMU_API_KEY is not configured");
    this.name = "MissingApiKeyError";
  }
}

export type IlmuConfig = {
  apiKey: string;
  baseUrl: string;
  flashModel: string;
  visionModel: string;
};

export function configFromEnv(env: NodeJS.ProcessEnv): IlmuConfig {
  return {
    apiKey: env.ILMU_API_KEY ?? "",
    baseUrl: env.ILMU_BASE_URL ?? "https://api.ilmu.ai/v1",
    flashModel: env.ILMU_MODEL_FLASH ?? "ilmu-glm-5.3-flash",
    visionModel: env.ILMU_MODEL_VISION ?? "ilmu-vision-v1.3",
  };
}

const TIMEOUT_MS = 60_000;
const GEMINI_TIMEOUT_MS = 30_000;
const RETRY_DELAY_MS = 1_000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postChatCompletion(
  config: IlmuConfig,
  body: Record<string, unknown>,
  timeoutMs: number = TIMEOUT_MS
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (res.ok) {
      const data = (await res.json()) as {
        choices?: { message?: { content?: string | ChatContentPart[] } }[];
      };
      const content = data.choices?.[0]?.message?.content;
      return flattenContent(content);
    }

    const retryable = res.status === 429 || res.status >= 500;
    throw new IlmuError(
      `ILMU request failed with status ${res.status}`,
      res.status,
      retryable
    );
  } catch (err) {
    if (err instanceof IlmuError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new IlmuError("ILMU request timed out", 504, true);
    }
    throw new IlmuError(
      err instanceof Error ? err.message : "ILMU request failed",
      undefined,
      true
    );
  } finally {
    clearTimeout(timer);
  }
}

function flattenContent(content: string | ChatContentPart[] | undefined): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("\n")
      .trim();
  }
  return "";
}

async function postChatCompletionWithRetry(
  config: IlmuConfig,
  body: Record<string, unknown>
): Promise<string> {
  try {
    return await postChatCompletion(config, body);
  } catch (err) {
    if (err instanceof IlmuError && err.retryable) {
      await sleep(RETRY_DELAY_MS);
      return postChatCompletion(config, body);
    }
    throw err;
  }
}

/** Reader A: flash chat model, image -> structured JSON (prompt 4.1). */
export async function callFlash(
  config: IlmuConfig,
  prompt: string,
  imageDataUrl?: string
): Promise<string> {
  const parts: ChatContentPart[] = [{ type: "text", text: prompt }];
  if (imageDataUrl) {
    parts.push({ type: "image_url", image_url: { url: imageDataUrl } });
  }

  return postChatCompletionWithRetry(config, {
    model: config.flashModel,
    messages: [{ role: "user", content: parts }],
    max_tokens: 4000,
    temperature: 0.1,
    reasoning_effort: "low",
  });
}

/** Reader B: vision model, image -> plain transcription (prompt 4.2). */
export async function callVision(
  config: IlmuConfig,
  prompt: string,
  imageDataUrl: string
): Promise<string> {
  return postChatCompletionWithRetry(config, {
    model: config.visionModel,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: imageDataUrl } },
        ],
      },
    ],
    max_tokens: 4000,
    temperature: 0,
  });
}

/**
 * Gemini (main label reader). Google exposes an OpenAI-compatible
 * endpoint, so the same request code is reused. Bodies are never logged.
 * Any failure throws; the caller falls back to the ILMU models.
 */
export type GeminiConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
};

export function geminiConfigFromEnv(env: NodeJS.ProcessEnv): GeminiConfig {
  return {
    apiKey: env.GEMINI_API_KEY ?? "",
    baseUrl:
      env.GEMINI_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta/openai",
    model: env.GEMINI_MODEL ?? "gemini-3.5-flash",
  };
}

export async function callGemini(
  gemini: GeminiConfig,
  prompt: string,
  imageDataUrl?: string
): Promise<string> {
  const parts: ChatContentPart[] = [{ type: "text", text: prompt }];
  if (imageDataUrl) {
    parts.push({ type: "image_url", image_url: { url: imageDataUrl } });
  }
  // postChatCompletion only needs apiKey and baseUrl from the config
  const asConfig: IlmuConfig = {
    apiKey: gemini.apiKey,
    baseUrl: gemini.baseUrl,
    flashModel: gemini.model,
    visionModel: gemini.model,
  };
  return postChatCompletion(
    asConfig,
    {
      model: gemini.model,
      messages: [{ role: "user", content: parts }],
      max_tokens: 4000,
      temperature: 0.1,
      reasoning_effort: "low",
    },
    GEMINI_TIMEOUT_MS
  );
}
