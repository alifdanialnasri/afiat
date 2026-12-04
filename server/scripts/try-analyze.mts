/**
 * Manual analysis check against the real ILMU API:
 *   npm run try:analyze -w server -- <list.txt> <profile.json>
 *
 * - <list.txt>: one ingredient per line (or comma-separated).
 * - <profile.json>: e.g. {"skin":["eczema_prone"],"food":[]} or
 *   the literal "demo" for the demo profile.
 * - Reads ILMU_API_KEY from the environment (repo .env); never
 *   prints it. Prints a short summary only.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { configFromEnv } from "../src/ilmu.js";
import { runAnalysis } from "../src/analyze.js";
import { DEMO_PROFILE_CLIENT } from "./demo-profile.js";

const here = path.dirname(fileURLToPath(import.meta.url));
loadEnv({ path: path.resolve(here, "../../.env"), override: true });
if (
  process.env.ILMU_BASE_URL &&
  process.env.ILMU_BASE_URL !== "https://api.ilmu.ai/v1"
) {
  process.env.ILMU_BASE_URL = "https://api.ilmu.ai/v1";
}

async function main() {
  const [listArg, profileArg, modeArg, langArg] = process.argv.slice(2);
  if (!listArg || !profileArg) {
    console.error(
      "Usage: npm run try:analyze -- <list.txt> <profile.json|demo> [mode] [en|ms]"
    );
    process.exit(1);
  }

  const config = configFromEnv(process.env);
  if (!config.apiKey) {
    console.error("ILMU_API_KEY is not set. Put it in .env or the environment.");
    process.exit(1);
  }

  const listRaw = await readFile(path.resolve(process.cwd(), listArg), "utf8");
  const ingredients = listRaw
    .split(/\r?\n|,/)
    .map((s) => s.trim().replace(/\.+$/, ""))
    .filter(Boolean);

  let profile: { skin: string[]; food: string[]; custom?: { name: string; group: string }[] };
  if (profileArg === "demo") {
    profile = DEMO_PROFILE_CLIENT;
  } else {
    const raw = JSON.parse(
      await readFile(path.resolve(process.cwd(), profileArg), "utf8")
    );
    profile = {
      skin: raw.skin ?? [],
      food: raw.food ?? [],
      custom: Array.isArray(raw.custom) ? raw.custom : [],
    };
  }

  const mode = modeArg ?? "skincare";
  const lang = langArg === "ms" ? "ms" : "en";

  console.log(
    `Analyzing ${ingredients.length} ingredients, mode=${mode}, lang=${lang}, profile skin=[${profile.skin.join(",")}] food=[${profile.food.join(",")}]`
  );

  const started = Date.now();
  try {
    const result = await runAnalysis(
      {
        mode,
        lang,
        profile,
        ingredients,
        edited: false,
        legibility: "clear",
        warnings: [],
      },
      {
        aiConfig: {
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
          flashModel: config.flashModel,
          visionModel: config.visionModel,
        },
      }
    );

    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`\nDone in ${seconds}s`);
    console.log(`verdict: ${result.verdict}`);
    console.log(`headline: ${result.headline}`);
    if (result.reasons.length) {
      console.log("reasons:");
      for (const r of result.reasons) console.log(`  - ${r}`);
    }
    const flagged = result.ingredients.filter((i) => i.status !== "ok");
    console.log(
      `ingredients: ${result.ingredients.length} (${flagged.length} flagged)`
    );
    for (const i of flagged.slice(0, 8)) {
      console.log(`  [${i.status}] ${i.name}${i.corrected ? " (typo corrected)" : ""}`);
    }
    if (result.allergens.detected.length) {
      console.log(`allergens detected: ${result.allergens.detected.join(", ")}`);
    }
    if (result.allergens.possible.length) {
      console.log(
        `allergens possible: ${result.allergens.possible.map((p) => p.key).join(", ")}`
      );
    }
    if (result.notes.length) {
      console.log("notes:");
      for (const n of result.notes) console.log(`  - ${n}`);
    }
    console.log(`\n${result.disclaimer}`);
  } catch (err) {
    console.error(
      `Analysis failed: ${err instanceof Error ? err.message : "unknown error"}`
    );
    process.exit(1);
  }
}

main();
