import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runExtraction, buildReadersForEnv, ExtractError } from "./extract.js";
import { minuteLimiter } from "./rateLimit.js";
import { runAnalysis, type AnalyzeRequest } from "./analyze.js";
import {
  type FeedbackStore,
  MemoryFeedbackStore,
} from "./feedbackStore.js";
import { registerFeedbackRoutes } from "./feedbackRoutes.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, "../../client/dist");

const DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/;

/**
 * The client lists a typed (custom) sensitivity in profile.skin/food as
 * "custom:<name>" next to the preset chip keys; the details travel in
 * profile.custom (validated below). Accept both.
 */
function isChipOrCustom(value: unknown, chips: Set<string>): boolean {
  if (typeof value !== "string") return false;
  return chips.has(value) || (value.startsWith("custom:") && value.length <= 46);
}

const SKIN_CHIPS = new Set([
  "eczema_prone", "fragrance_sensitive", "acne_prone", "rosacea",
  "contact_allergy_preservatives", "sensitive_skin",
]);
const FOOD_CHIPS = new Set([
  "peanut", "tree_nuts", "milk", "egg", "wheat", "soy", "fish",
  "shellfish", "sesame", "low_sugar", "low_sodium",
]);

/**
 * Express app. No accounts, no request-body logging, no health data
 * stored server-side (hard constraints, build-spec 0).
 */
export function createApp(
  env: NodeJS.ProcessEnv = process.env,
  deps?: {
    /** tests inject the in-memory feedback store */
    feedbackStore?: FeedbackStore;
    /** true when the injected store is the real Firestore one */
    feedbackConfigured?: boolean;
    adminToken?: string;
  }
) {
  const app = express();
  app.disable("x-powered-by");

  // Behind a Cloudflare Tunnel: trust the first proxy hop so req.ip
  // is the real client IP.
  app.set("trust proxy", 1);

  // Security headers on every response. The CSP here only blocks framing and
  // plugins and pins base/form targets; it does not restrict scripts or images,
  // so the camera and photo preview keep working.
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader(
      "Content-Security-Policy",
      "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'"
    );
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=(), payment=()");
    res.setHeader("Strict-Transport-Security", "max-age=15552000");
    next();
  });

  // JSON body limits, set per route (the first parser to run wins, so there is
  // no catch-all one): 8 MB for photo uploads, 64 KB for pasted text, 1 MB for
  // /api/analyze and 8 KB for feedback (registered with its routes).
  // Request bodies are never logged anywhere in this app.
  app.use("/api/extract-text", express.json({ limit: "64kb", strict: false }));
  app.use("/api/extract", express.json({ limit: "8mb", strict: false }));
  app.use("/api/analyze", express.json({ limit: "1mb", strict: false }));

  const { config, readers, hasReader } = buildReadersForEnv(env);
  const extractLimiter = minuteLimiter(20);
  const extractTextLimiter = minuteLimiter(30);
  const analyzeLimiter = minuteLimiter(60);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/extract", (req, res) => {
    if (!extractLimiter.allow(String(req.ip))) {
      res.status(429).json({ error: "Too many requests. Please wait a moment and try again." });
      return;
    }
    if (!hasReader) {
      res.status(503).json({ error: "The label reader is not configured. Please try again later." });
      return;
    }

    const { image, lang, imageMeta } = req.body ?? {};

    if (typeof image !== "string" || !DATA_URL_RE.test(image)) {
      res.status(400).json({ error: "Please send a JPEG, PNG or WebP image." });
      return;
    }
    if (
      imageMeta &&
      (typeof imageMeta.width !== "number" ||
        typeof imageMeta.height !== "number" ||
        !Number.isFinite(imageMeta.width) ||
        !Number.isFinite(imageMeta.height))
    ) {
      res.status(400).json({ error: "Invalid image dimensions." });
      return;
    }

    handleExtract(res, { imageDataUrl: image, lang, imageMeta }, readers);
  });

  app.post("/api/extract-text", (req, res) => {
    if (!extractTextLimiter.allow(String(req.ip))) {
      res.status(429).json({ error: "Too many requests. Please wait a moment and try again." });
      return;
    }
    if (!hasReader) {
      res.status(503).json({ error: "The label reader is not configured. Please try again later." });
      return;
    }

    const { text, lang } = req.body ?? {};
    if (typeof text !== "string" || text.trim().length < 3) {
      res.status(400).json({ error: "Please paste the ingredient list as text." });
      return;
    }

    handleExtract(
      res,
      { text: text.slice(0, 20_000), lang },
      {
        readA: (prompt) => readers.readA(prompt, undefined),
        readB: () => Promise.reject(new Error("no image for text mode")),
      }
    );
  });

  app.post("/api/analyze", (req, res) => {
    if (!analyzeLimiter.allow(String(req.ip))) {
      res.status(429).json({ error: "Too many requests. Please wait a moment and try again." });
      return;
    }

    const body = req.body ?? {};
    const {
      mode, lang, ingredients, edited, legibility, warnings,
      rawText, labelStatements,
    } = body as Record<string, unknown>;
    const profile = body.profile as
      | { skin?: unknown[]; food?: unknown[] }
      | undefined;

    // ---- validation (friendly errors, never echo the body) ----
    if (typeof mode !== "string" || !["skincare", "bodycare", "food", "unknown"].includes(mode)) {
      res.status(400).json({ error: "Please send a valid mode." });
      return;
    }
    if (lang !== "en" && lang !== "ms") {
      res.status(400).json({ error: "Language must be en or ms." });
      return;
    }
    if (
      !profile ||
      typeof profile !== "object" ||
      Array.isArray(profile) ||
      !Array.isArray(profile.skin) ||
      !Array.isArray(profile.food) ||
      (profile.skin as unknown[]).some((c) => !isChipOrCustom(c, SKIN_CHIPS)) ||
      (profile.food as unknown[]).some((c) => !isChipOrCustom(c, FOOD_CHIPS))
    ) {
      res.status(400).json({ error: "Please send a valid profile." });
      return;
    }
    // custom sensitivities: user-typed, device-only. Plain text
    // entries ("custom:<name>") matched by ingredient name; capped at
    // 10 with safe names.
    const customList = (profile as { custom?: unknown }).custom;
    if (
      customList !== undefined &&
      (!Array.isArray(customList) ||
        customList.length > 10 ||
        (customList as unknown[]).some(
          (c) =>
            !c ||
            typeof c !== "object" ||
            typeof (c as { name?: unknown }).name !== "string" ||
            (c as { name: string }).name.length > 40 ||
            !((c as { group?: unknown }).group === "skin" || (c as { group?: unknown }).group === "food")
        ))
    ) {
      res.status(400).json({ error: "Please send a valid profile." });
      return;
    }
    if (
      !Array.isArray(ingredients) ||
      ingredients.length === 0 ||
      ingredients.length > 200 ||
      ingredients.some((i: unknown) => typeof i !== "string" || !i.trim() || i.length > 200)
    ) {
      res.status(400).json({ error: "Please send the confirmed ingredient list (1 to 200 items)." });
      return;
    }
    if (rawText !== undefined && (typeof rawText !== "string" || rawText.length > 20_000)) {
      res.status(400).json({ error: "Invalid raw text." });
      return;
    }
    const labelStatementsTyped = labelStatements as
      | { contains?: unknown; may_contain?: unknown }
      | undefined;
    if (
      labelStatements !== undefined &&
      (typeof labelStatements !== "object" ||
        labelStatements === null ||
        Array.isArray(labelStatements) ||
        (labelStatementsTyped?.contains !== undefined &&
          labelStatementsTyped.contains !== null &&
          typeof labelStatementsTyped.contains !== "string") ||
        (labelStatementsTyped?.may_contain !== undefined &&
          labelStatementsTyped.may_contain !== null &&
          typeof labelStatementsTyped.may_contain !== "string"))
    ) {
      res.status(400).json({ error: "Invalid label statements." });
      return;
    }
    if (
      legibility !== undefined &&
      !["clear", "partial", "poor"].includes(String(legibility))
    ) {
      res.status(400).json({ error: "Invalid legibility." });
      return;
    }
    if (warnings !== undefined && !Array.isArray(warnings)) {
      res.status(400).json({ error: "Invalid warnings." });
      return;
    }

    const request: AnalyzeRequest = {
      mode,
      lang,
      profile: {
        skin: (profile.skin as string[]).slice(0, 6),
        food: (profile.food as string[]).slice(0, 11),
        custom: Array.isArray(customList)
          ? (customList as { name: string; group: "skin" | "food" }[])
              .slice(0, 10)
              .map((c) => ({ name: c.name.slice(0, 40), group: c.group }))
          : [],
      },
      ingredients: (ingredients as string[]).map((i) => i.slice(0, 200)),
      edited: Boolean(edited),
      legibility: (legibility as AnalyzeRequest["legibility"]) ?? "clear",
      warnings: Array.isArray(warnings) ? (warnings as string[]).slice(0, 10) : [],
      rawText: typeof rawText === "string" ? rawText.slice(0, 20_000) : undefined,
      labelStatements: {
        contains: typeof labelStatementsTyped?.contains === "string"
          ? labelStatementsTyped.contains.slice(0, 500)
          : null,
        may_contain: typeof labelStatementsTyped?.may_contain === "string"
          ? labelStatementsTyped.may_contain.slice(0, 500)
          : null,
      },
    };

    // Analyze works without a key: no AI cards, deterministic writer
    runAnalysis(request, {
      aiConfig: {
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
        flashModel: config.flashModel,
        visionModel: config.visionModel,
      },
    })
      .then((result) => res.json(result))
      .catch(() => {
        res.status(500).json({ error: "Something went wrong. Please try again." });
      });
  });

  async function handleExtract(
    res: express.Response,
    input: Parameters<typeof runExtraction>[0],
    readersToUse: Parameters<typeof runExtraction>[1]
  ) {
    try {
      const result = await runExtraction(input, readersToUse);
      res.json(result);
    } catch (err) {
      if (err instanceof ExtractError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      // No request data in the error path - status only.
      res.status(500).json({ error: "Something went wrong reading the label. Please try again." });
    }
  }

  // ---- Feedback (public, Firestore via server-only Admin SDK) ----
  // No injected store means dev/test: in-memory, reported as not
  // configured so the UI can show the demo state honestly.
  const feedbackStore = deps?.feedbackStore ?? new MemoryFeedbackStore();
  const feedbackConfigured = Boolean(deps?.feedbackConfigured);
  const feedbackAdminToken = deps?.adminToken ?? env.ADMIN_TOKEN;
  registerFeedbackRoutes(app, {
    store: feedbackStore,
    adminToken: feedbackAdminToken,
    configured: feedbackConfigured,
  });

  // Serve the built PWA. SPA fallback must not swallow /api routes.
  app.use(
    express.static(clientDist, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith("sw.js")) {
          res.setHeader("Cache-Control", "no-cache");
        }
      },
      index: "index.html",
    })
  );

  app.get(/^\/(?!api).*/, (_req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });

  // Error handler: never echoes request bodies.
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const type = (err as { type?: string } | null)?.type;
    if (type === "entity.too.large") {
      res.status(413).json({ error: "That is too large to send. Try a smaller photo or shorter text." });
      return;
    }
    if (type === "entity.parse.failed") {
      res.status(400).json({ error: "That request could not be read." });
      return;
    }
    res.status(500).json({ error: "Something went wrong. Please try again." });
  });

  return app;
}
