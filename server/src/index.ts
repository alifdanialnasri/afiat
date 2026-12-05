import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { createApp } from "./app.js";
import { describeEnv } from "./env.js";
import { createFirestoreStore, MemoryFeedbackStore, type FeedbackStore } from "./feedbackStore.js";

const here = path.dirname(fileURLToPath(import.meta.url));
// dist/index.js -> server/dist, so the repo root is two levels up.
// Real environment variables always win (no override), so production
// deployment is unaffected.
loadEnv({ path: path.resolve(here, "../../.env") });

// Developer machines running the ILMU desktop app carry an unrelated
// ambient ILMU_BASE_URL that does not point at the public Afiat API.
// Reset it to the spec default so the server calls the right host.
if (process.env.ILMU_BASE_URL && process.env.ILMU_BASE_URL !== "https://api.ilmu.ai/v1") {
  process.env.ILMU_BASE_URL = "https://api.ilmu.ai/v1";
}

const env = describeEnv(process.env);
console.log(
  `ILMU API key: ${env.keyConfigured ? "configured" : "NOT configured - /api/extract will return 503"}`
);
console.log(`ILMU base URL: ${env.baseUrl}`);
console.log(
  env.geminiConfigured
    ? `Gemini label reader: configured (${env.geminiModel}), ILMU is the fallback`
    : "Gemini label reader: not configured (ILMU only)"
);

// ---- Feedback store: Firestore when configured, else in-memory ----
// Firebase is accessed ONLY from this server via the Admin SDK.
// Config comes from env: FIREBASE_SERVICE_ACCOUNT_PATH (file outside
// the repo) or FIREBASE_SERVICE_ACCOUNT_JSON. Secrets are never
// logged.
let feedbackStore: FeedbackStore = new MemoryFeedbackStore();
let feedbackConfigured = false;
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
if (serviceAccountPath || serviceAccountJson) {
  const firestoreStore = await createFirestoreStore(
    serviceAccountPath,
    serviceAccountJson
  );
  if (firestoreStore) {
    feedbackStore = firestoreStore;
    feedbackConfigured = true;
  }
}
console.log(
  `Feedback: Firestore ${feedbackConfigured ? "configured" : "NOT configured (in-memory dev store)"}`
);

const adminToken = process.env.ADMIN_TOKEN;

const port = Number(process.env.PORT) || 3000;

const app = createApp(process.env, {
  feedbackStore,
  feedbackConfigured,
  adminToken,
});
const server = app.listen(port, () => {
  console.log(`Afiat server listening on http://localhost:${port}`);
});

// graceful shutdown
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
