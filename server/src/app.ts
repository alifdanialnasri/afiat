import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runExtraction, buildReadersForEnv, ExtractError } from "./extract.js";
import { minuteLimiter } from "./rateLimit.js";
import type { ExtractResponse } from "./types.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, "../../client/dist");

const DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/;

/**
 * Express app. Stateless: no database, no request-body logging, no
 * health data stored server-side (hard constraints, build-spec 0).
 */
export function createApp(env: NodeJS.ProcessEnv = process.env) {
  const app = express();
  app.disable("x-powered-by");

  // Behind a Cloudflare Tunnel: trust the first proxy hop so req.ip
  // is the real client IP.
  app.set("trust proxy", 1);

  // JSON body limit set up front for /api/extract; request bodies are
  // never logged anywhere in this app.
  app.use(express.json({ limit: "8mb" }));

  const { config, readers } = buildReadersForEnv(env);
  const extractLimiter = minuteLimiter(20);
  const extractTextLimiter = minuteLimiter(30);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/extract", (req, res) => {
    if (!extractLimiter.allow(String(req.ip))) {
      res.status(429).json({ error: "Too many requests. Please wait a moment and try again." });
      return;
    }
    if (!config.apiKey) {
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
    if (!config.apiKey) {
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
  app.use((err: express.Errback, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: "Something went wrong. Please try again." });
  });

  return app;
}
