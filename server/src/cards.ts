/**
 * Unknown-ingredient cards (build-spec section 6): one batched
 * ilmu-glm-5.3 call per request for up to 15 unknown ingredients,
 * JSON mode, reasoning_effort "low". Cards are cached on disk by
 * normalised name (server/.cache/, gitignored) - the cache holds
 * ONLY ingredient facts, never user data. Cards carry NO URLs and
 * are labelled source: "ai_generated" / "AI explanation, not
 * verified".
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normaliseName, type Domain, type KbEntry } from "./kb.js";
import { callFlash } from "./ilmu.js";
import { safeParseJson } from "./normalize.js";

const here = path.dirname(fileURLToPath(import.meta.url));
let cacheDir = path.resolve(here, "../.cache");

/** Override the cache directory (tests use a temp dir). */
export function setCacheDir(dir: string): void {
  cacheDir = dir;
}

/** The tag vocabulary AI cards may use (seed tag union). */
export const AI_CARD_TAG_VOCAB = [
  "humectant", "barrier_support", "solvent", "irritant_possible",
  "preservative_booster", "stinging_possible", "soothing", "plant_extract",
  "occlusive", "emollient", "comedogenic_high", "silicone", "film_former",
  "lanolin", "allergen_possible", "ceramide", "emulsifier", "peg_compound",
  "thickener", "fatty_alcohol", "surfactant", "mild_surfactant",
  "sulfate_surfactant", "chelator", "ph_adjuster", "preservative",
  "fragrance_allergen", "formaldehyde_releaser", "isothiazolinone", "paraben",
  "fragrance", "unknown_composition", "essential_oil", "menthol_camphor",
  "astringent", "drying_possible", "denatured_alcohol", "propellant",
  "harsh_exfoliant", "retinoid", "antioxidant", "peptide", "mineral_uv_filter",
  "chemical_uv_filter", "refined_grain", "gluten_grain", "gluten_possible",
  "sugar", "bulking_agent", "sweetener", "phenylalanine", "sugar_alcohol",
  "sodium", "flavour_enhancer", "sodium_possible", "leavening", "mineral",
  "oil", "saturated_fat", "animal_derived", "origin_check", "colour",
  "alcohol_trace", "azo_dye", "child_activity_warning", "glazing_agent",
  "acidity_regulator", "vitamin", "sugar_natural",
] as const;

export type AiCard = {
  name: string;
  plain_en: string;
  plain_ms: string;
  tags: string[];
  uncertainty: string;
};

/** Cached card on disk (ingredient facts only). */
type CachedCard = {
  normalised: string;
  card: AiCard;
};

function cacheFile(normalised: string): string {
  return path.join(cacheDir, `${normalised}.json`);
}

function readCache(normalised: string): AiCard | null {
  try {
    const file = cacheFile(normalised);
    if (!existsSync(file)) return null;
    const cached = JSON.parse(readFileSync(file, "utf8")) as CachedCard;
    return cached.card ?? null;
  } catch {
    return null;
  }
}

function writeCache(normalised: string, card: AiCard): void {
  try {
    mkdirSync(cacheDir, { recursive: true });
    const payload: CachedCard = { normalised, card };
    writeFileSync(cacheFile(normalised), JSON.stringify(payload, null, 1));
  } catch {
    // cache write failures are non-fatal
  }
}

const CARD_PROMPT = `You write short factual ingredient cards for a label-checking app.
For each ingredient name, return a card in JSON. Use ONLY these tags: ${AI_CARD_TAG_VOCAB.join(", ")}.
Rules: plain language for non-experts, no jargon without a short explanation, use "may" or "can" never "will",
never promise safety, never give medical advice. If you are not sure what the ingredient is, say so in "uncertainty".
plain_en and plain_ms are one or two short sentences. plain_ms must be natural Malaysian Malay, not machine-literal.
Return JSON only: {"cards":[{"name":"...","plain_en":"...","plain_ms":"...","tags":["..."],"uncertainty":"..."}]}`;

function validCard(card: unknown): card is AiCard {
  if (!card || typeof card !== "object") return false;
  const c = card as Record<string, unknown>;
  return (
    typeof c.name === "string" &&
    typeof c.plain_en === "string" &&
    typeof c.plain_ms === "string" &&
    Array.isArray(c.tags) &&
    c.tags.every((t) => typeof t === "string" && (AI_CARD_TAG_VOCAB as readonly string[]).includes(t)) &&
    typeof c.uncertainty === "string"
  );
}

export type UnknownCardResult = {
  /** name -> card (only names that produced a valid card) */
  cards: Map<string, AiCard>;
  /** names for which the AI call failed validation entirely */
  failed: string[];
};

/** Overridable in tests. */
export type CardCaller = (
  config: { apiKey: string; baseUrl?: string; flashModel: string },
  prompt: string
) => Promise<string>;

/**
 * Fetch AI cards for up to 15 unknown ingredient names. Cached cards
 * are returned without any network call. AI failures degrade to
 * "failed" - the caller then treats the ingredient as unknown with
 * no explanation.
 */
export async function getUnknownCards(
  names: string[],
  config: { apiKey: string; baseUrl?: string; flashModel: string },
  call: CardCaller = (cfg, prompt) =>
    callFlash(
      {
        apiKey: cfg.apiKey,
        baseUrl: cfg.baseUrl,
        flashModel: cfg.flashModel,
      } as Parameters<typeof callFlash>[0],
      prompt
    )
): Promise<UnknownCardResult> {
  const cards = new Map<string, AiCard>();
  const failed: string[] = [];

  // normalise + dedupe + cap at 15
  const unique = new Map<string, string>();
  for (const name of names.slice(0, 15)) {
    const key = normaliseName(name);
    if (key) unique.set(key, name);
  }

  const toFetch: string[] = [];
  for (const [key, name] of unique) {
    const cached = readCache(key);
    if (cached) cards.set(name, cached);
    else toFetch.push(name);
  }

  if (toFetch.length) {
    try {
      const response = await call(
        {
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
          flashModel: config.flashModel,
        },
        `${CARD_PROMPT}\n\nIngredients: ${JSON.stringify(toFetch)}`
      );
      const parsed = safeParseJson<{ cards?: unknown[] }>(response);
      const list = Array.isArray(parsed?.cards) ? parsed.cards : [];
      const validCards = new Map<string, AiCard>();
      for (const card of list) {
        if (validCard(card)) validCards.set(normaliseName(card.name), card);
      }
      for (const name of toFetch) {
        const key = normaliseName(name);
        const card = validCards.get(key);
        if (card) {
          // the card's name may differ slightly; keep the label name
          const fixedCard: AiCard = { ...card, name };
          cards.set(name, fixedCard);
          writeCache(key, fixedCard);
        } else {
          failed.push(name);
        }
      }
    } catch {
      failed.push(...toFetch);
    }
  }

  return { cards, failed };
}

/** Convert an AI card to a KB-like entry for the rules/writer. */
export function cardToEntry(card: AiCard, domain: Domain): KbEntry {
  return {
    id: `ai_${normaliseName(card.name)}`,
    name: card.name,
    aliases: [],
    domain,
    tags: card.tags,
    plain_en: card.plain_en,
    plain_ms: card.plain_ms,
    sources: [],
    reviewed: false,
    source_verified: false,
  };
}
