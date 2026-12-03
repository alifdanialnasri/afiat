/**
 * Manual extraction check against the real ILMU API:
 *   npm run try:extract -- path/to/photo.jpg
 *
 * - Reads ILMU_API_KEY from the environment (or .env); never prints it.
 * - Prints a short summary only: counts, warnings, first items.
 * - Writes nothing into the repo.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { runExtraction } from "../src/extract.js";
import { configFromEnv } from "../src/ilmu.js";

const here = path.dirname(fileURLToPath(import.meta.url));

// Load the repo-root .env first so it wins over ambient environment
// variables (override: true). The ambient ILMU_* shell variables of the
// desktop host are unrelated to this app and must not leak in.
loadEnv({ path: path.resolve(here, "../../.env"), override: true });
if (!process.env.ILMU_BASE_URL) process.env.ILMU_BASE_URL = "https://api.ilmu.ai/v1";
else if (process.env.ILMU_BASE_URL !== "https://api.ilmu.ai/v1") {
  // a stale ambient value (e.g. the host's own ILMU_BASE_URL) would
  // point us at the wrong server - reset it to the spec default
  process.env.ILMU_BASE_URL = "https://api.ilmu.ai/v1";
}

async function main() {
  const imagePath = process.argv[2];
  if (!imagePath) {
    console.error("Usage: npm run try:extract -- <image path>");
    process.exit(1);
  }

  const config = configFromEnv(process.env);
  if (!config.apiKey) {
    console.error("ILMU_API_KEY is not set. Put it in .env or the environment.");
    process.exit(1);
  }

  const abs = path.resolve(process.cwd(), imagePath);
  const buf = await readFile(abs);
  const ext = path.extname(abs).toLowerCase();
  const mime =
    ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  const image = `data:${mime};base64,${buf.toString("base64")}`;

  // Downscale locally so the test mirrors what the client sends:
  // we just read dimensions from the raw file via sharp (dev-only path,
  // output never persisted).
  const { default: sharp } = await import("sharp");
  const meta = await sharp(buf).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  console.log(`Image: ${width}x${height} (${mime})`);
  console.log("Calling the two readers in parallel...");

  const started = Date.now();
  try {
    const result = await runExtraction(
      { imageDataUrl: image, imageMeta: { width, height }, lang: "en" },
      {
        readA: (prompt, imageUrl) =>
          import("../src/ilmu.js").then((m) =>
            m.callFlash(config, prompt, imageUrl)
          ),
        readB: (prompt, imageUrl) =>
          import("../src/ilmu.js").then((m) =>
            m.callVision(config, prompt, imageUrl)
          ),
      }
    );

    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`\nDone in ${seconds}s`);
    console.log(`mode: ${result.mode} | legibility: ${result.legibility}`);
    console.log(`ingredients: ${result.ingredients.length}`);
    console.log(`warnings: ${result.warnings.length ? result.warnings.join(", ") : "none"}`);
    if (result.label_statements.contains) {
      console.log(`contains (verbatim): ${result.label_statements.contains}`);
    }
    if (result.label_statements.may_contain) {
      console.log(`may contain (verbatim): ${result.label_statements.may_contain}`);
    }
    if (result.message) console.log(`message: ${result.message}`);
    console.log(
      "first items:",
      result.ingredients
        .slice(0, 8)
        .map((i) => i.name + (i.flags?.length ? ` [${i.flags.join("|")}]` : ""))
        .join(", ")
    );
  } catch (err) {
    console.error(
      `Extraction failed: ${err instanceof Error ? err.message : "unknown error"}`
    );
    process.exit(1);
  }
}

main();
