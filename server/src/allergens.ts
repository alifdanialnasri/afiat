/**
 * Deterministic allergen detector (build-spec section 4.4).
 *
 * Allergens NEVER come from an AI model. Sources:
 * 1. The confirmed ingredient list, via the seed `allergens` field and
 *    a rule table of aliases (case-insensitive substring/word match).
 * 2. An optional rawText (verbatim label text) scanned with the same
 *    aliases - an allergen found only there is reported as "possible":
 *    "seen in the label text but not in your confirmed list, check the
 *    label". It counts as caution, never silently ok.
 * 3. Printed label statements (contains / may_contain) are passed
 *    through verbatim, clearly separate. A may_contain match for a
 *    profile chip adds caution.
 *
 * The detector runs in food mode AND skincare/bodycare mode (nut,
 * sesame, soy, milk or wheat derived oils and proteins in skincare
 * matter to allergic users). The app never clears an allergen.
 */

import type { KbEntry } from "./kb.js";

export const ALLERGEN_KEYS = [
  "wheat",
  "gluten",
  "milk",
  "egg",
  "soy",
  "peanut",
  "tree_nuts",
  "fish",
  "shellfish",
  "sesame",
  "sulfites",
] as const;

export type AllergenKey = (typeof ALLERGEN_KEYS)[number];

/** Profile chip -> allergen keys (spec: wheat chip covers wheat+gluten). */
export const CHIP_TO_ALLERGENS: Record<string, AllergenKey[]> = {
  wheat: ["wheat", "gluten"],
  gluten: ["gluten", "wheat"],
  tree_nuts: ["tree_nuts"],
  peanut: ["peanut"],
  milk: ["milk"],
  egg: ["egg"],
  soy: ["soy"],
  fish: ["fish"],
  shellfish: ["shellfish"],
  sesame: ["sesame"],
};

/**
 * Rule-table aliases (section 4.4), independent of the seed so unknown
 * ingredients with allergen-looking names are still caught.
 */
const ALIAS_TABLE: Record<AllergenKey, string[]> = {
  wheat: [
    "wheat", "wheat flour", "enriched flour", "enriched wheat flour",
    "barley", "malt", "malted barley", "rye", "spelt", "semolina",
    "cracker meal", "modified wheat starch", "wheat starch", "wheat protein",
    "hydrolyzed wheat protein", "wheat germ oil",
  ],
  gluten: ["gluten", "barley", "malt", "rye", "spelt", "semolina"],
  milk: [
    "milk", "cream", "dried cream", "whey", "casein", "lactose",
    "butter", "ghee", "milk protein", "hydrolyzed milk protein",
    "milk extract", "goat milk",
  ],
  egg: ["egg", "albumen", "albumin", "lysozyme", "egg white", "egg yolk", "egg powder"],
  soy: [
    "soy", "soybean", "soybean oil", "soy lecithin", "soy protein",
    "soybean oil", "hydrolyzed soy protein", "soy extract", "tocopherol",
  ],
  peanut: ["peanut", "arachis oil", "peanut oil", "groundnut", "groundnut oil"],
  tree_nuts: [
    "almond", "sweet almond oil", "cashew", "walnut", "hazelnut",
    "pistachio", "pecan", "macadamia", "shea butter", "coconut",
    "coconut oil", "cocoa butter",
  ],
  fish: ["fish", "fish oil", "fish extract", "cod liver oil", "anchovy", "sardine", "tuna"],
  shellfish: ["prawn", "shrimp", "crab", "lobster", "crayfish", "shellfish", "krill"],
  sesame: ["sesame", "sesame oil", "sesame seed", "sesame protein", "sesamum indicum"],
  sulfites: ["sulfite", "sulphite", "sulfur dioxide", "sodium metabisulfite", "potassium metabisulfite"],
};

/** Whole-word or phrase match, case-insensitive, boundaries respected. */
function textMentions(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, "i");
  return re.test(text);
}

/**
 * Detect allergens from KB entry allergen fields + alias rules over
 * the confirmed ingredient names, and separately over the rawText.
 */
export type AllergenHit = {
  key: AllergenKey;
  /** ingredient names in the confirmed list that triggered the hit */
  ingredients: string[];
  /** KB entries (if resolved) for richer reporting */
  entries: KbEntry[];
};

export type AllergenResult = {
  /** detected in the confirmed ingredient list */
  detected: AllergenHit[];
  /** seen only in rawText, not in the confirmed list */
  possible: { key: AllergenKey; hint: string }[];
};

export type AllergenInput = {
  ingredients: { name: string; entry?: KbEntry }[];
  rawText?: string;
};

export function detectAllergens(input: AllergenInput): AllergenResult {
  const detected = new Map<AllergenKey, AllergenHit>();

  const addDetected = (key: AllergenKey, name: string, entry?: KbEntry) => {
    const hit = detected.get(key) ?? { key, ingredients: [], entries: [] };
    if (!hit.ingredients.includes(name)) hit.ingredients.push(name);
    if (entry && !hit.entries.some((e) => e.id === entry.id)) hit.entries.push(entry);
    detected.set(key, hit);
  };

  for (const { name, entry } of input.ingredients) {
    // 1. seed allergen field
    for (const key of entry?.allergens ?? []) {
      if ((ALLERGEN_KEYS as readonly string[]).includes(key)) {
        addDetected(key as AllergenKey, name, entry);
      }
    }
    // 2. rule-table aliases on the name itself
    for (const key of ALLERGEN_KEYS) {
      for (const alias of ALIAS_TABLE[key]) {
        if (textMentions(name, alias)) {
          addDetected(key, name, entry);
          break;
        }
      }
    }
  }

  // rawText scan: allergens found only there are "possible"
  const possible: { key: AllergenKey; hint: string }[] = [];
  if (input.rawText) {
    const raw = input.rawText;
    for (const key of ALLERGEN_KEYS) {
      const alreadyDetected = detected.has(key);
      if (alreadyDetected) continue;
      const aliasHit = ALIAS_TABLE[key].find((alias) => textMentions(raw, alias));
      if (aliasHit) {
        possible.push({
          key,
          hint: `seen in the label text ("${aliasHit}") but not in your confirmed list, check the label`,
        });
      }
    }
  }

  return { detected: [...detected.values()], possible };
}

/**
 * Whether a may_contain statement mentions a profile's allergen chips.
 * The statement text is scanned with the same alias table.
 */
export function mayContainMatches(
  statement: string | null | undefined,
  profileChips: string[]
): AllergenKey[] {
  if (!statement) return [];
  const keys = new Set<AllergenKey>();
  for (const chip of profileChips) {
    for (const key of CHIP_TO_ALLERGENS[chip] ?? []) {
      for (const alias of ALIAS_TABLE[key]) {
        if (textMentions(statement, alias)) {
          keys.add(key);
          break;
        }
      }
    }
  }
  return [...keys];
}
