/**
 * Shared allergen-name translations (EN key -> BM display name).
 *
 * THE CANONICAL COPY lives at server/src/allergenNames.ts and is
 * mirrored verbatim at client/src/allergenNames.ts - a test asserts
 * the two files stay identical. Use `allergenName(key, lang)`
 * everywhere an allergen key is shown to a user.
 */

export type AllergenLang = "en" | "ms";

export const ALLERGEN_NAMES_MS: Record<string, string> = {
  wheat: "gandum",
  gluten: "gluten",
  milk: "susu",
  egg: "telur",
  soy: "soya",
  peanut: "kacang tanah",
  tree_nuts: "kacang pokok",
  fish: "ikan",
  shellfish: "kerang-kerangan",
  sesame: "bijan",
  sulfites: "sulfit",
};

/** User-facing allergen name in the requested language. */
export function allergenName(key: string, lang: AllergenLang): string {
  if (lang === "ms") {
    return ALLERGEN_NAMES_MS[key] ?? key;
  }
  // EN display: underscores to spaces, e.g. tree_nuts -> tree nuts
  return key.replace(/_/g, " ");
}
