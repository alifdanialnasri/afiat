import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, "../../client/dist");

/**
 * Express app. Stateless: no database, no request-body logging, no
 * health data stored server-side (hard constraints, build-spec 0).
 */
export function createApp() {
  const app = express();
  app.disable("x-powered-by");

  // JSON body limit set up front for the future /api/extract endpoint;
  // request bodies are never logged.
  app.use(express.json({ limit: "8mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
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

  return app;
}
