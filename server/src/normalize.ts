/**
 * Ingredient text normaliser (build-spec 4.3). Pure functions, no AI.
 *
 * Pipeline: splitIngredientList -> per-item cleanup (flatten brackets,
 * drop stray words, move qualifiers to notes) -> dedupe with alias
 * merging.
 *
 * STEP 3 HOOK: fuzzy typo correction against the knowledge base goes in
 * `correctTypos()` below - until then it is an identity function and
 * "Cetostearly alcohol"-style typos are deliberately left as-is.
 */

export type RawIngredient = {
  name: string;
  note?: string;
};

/** Canonical alias groups: all members normalise to the first entry. */
const ALIASES: Record<string, string> = {
  "d.m. water": "Aqua",
  water: "Aqua",
  aqua: "Aqua",
};

const STRAY_WORDS = new Set(["and", "with"]);

/** Qualifier phrases that become a note on the preceding ingredient. */
const QUALIFIER_PATTERNS: { re: RegExp; note: string }[] = [
  { re: /processed with (?:alkali|cocoa|alkali and cocoa)/i, note: "processed with alkali" },
  { re: /for freshness/i, note: "for freshness" },
  { re: /\(?color added\)?/i, note: "color added" },
  { re: /to (?:help )?preserve freshness/i, note: "to preserve freshness" },
];

const TWO_PERCENT_RE = /^contains? \d+(?:\.\d+)?%? or less of$/i;

/** Parse a model response that may be fenced, BOM-prefixed, or have trailing text. */
export function safeParseJson<T>(text: string): T | null {
  let cleaned = text.replace(/^\uFEFF/, "").trim();

  const fence = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  if (fence) cleaned = fence[1].trim();

  // smart quotes that break JSON parsing
  cleaned = cleaned
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'");

  // find the outermost JSON object and ignore trailing prose
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    cleaned = cleaned.slice(start, end + 1);
  }

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

/** True if char at index is inside (...) or [...] nesting. */
function insideBrackets(text: string, index: number): boolean {
  let depth = 0;
  for (let i = 0; i < index; i++) {
    const c = text[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
  }
  return depth > 0;
}

/**
 * Split an ingredient list on top-level commas and "(and)" groups,
 * respecting bracket nesting. "A (B, C) and D" -> ["A (B, C)", "D"],
 * with D plus the bracketed sub-ingredients flattened separately.
 */
export function splitIngredientList(raw: string): string[] {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) return [];

  // replace top-level "(and)" with a comma separator
  let normalised = "";
  for (let i = 0; i < text.length; i++) {
    const slice = text.slice(i, i + 5).toLowerCase();
    if (slice === "(and)" && !insideBrackets(text, i)) {
      normalised += ",";
      i += 4;
    } else {
      normalised += text[i];
    }
  }

  const parts: string[] = [];
  let current = "";
  for (let i = 0; i < normalised.length; i++) {
    const c = normalised[i];
    if (c === "," && !insideBrackets(normalised, i)) {
      parts.push(current.trim());
      current = "";
    } else {
      current += c;
    }
  }
  if (current.trim()) parts.push(current.trim());

  return parts.filter((p) => p.length > 0);
}

/**
 * Split a Reader A/B name into sub-ingredients, flattening bracketed
 * groups: "Lecithin (Soy)" keeps its bracket note, while
 * "Colors (Blue 1, Red 40)" yields the parent and each sub-item.
 */
function flattenBrackets(name: string): { name: string; note?: string }[] {
  const out: { name: string; note?: string }[] = [];
  const bracketMatch = name.match(/^([^([]+)\(([^()]*)\)$/);
  if (!bracketMatch) {
    return [{ name }];
  }

  const parent = bracketMatch[1].trim().replace(/,$/, "");
  const inner = bracketMatch[2].trim();

  // Heuristic: if the bracket contains commas or "and", it is a
  // sub-ingredient group -> flatten; otherwise it is a qualifier
  // (e.g. "Lecithin (Soy)") -> keep as note.
  const looksLikeGroup = /,|\band\b/i.test(inner);
  if (!looksLikeGroup) {
    return [{ name: parent, note: inner.replace(/,$/, "").trim() }];
  }

  if (parent) out.push({ name: parent });
  for (const sub of inner.split(/,|\band\b/i)) {
    const trimmed = sub.trim();
    if (trimmed) out.push({ name: trimmed });
  }
  return out.length ? out : [{ name: parent || name }];
}

function normaliseCase(name: string): string {
  // Only the first character of the whole name is upcased; the rest is
  // kept as printed ("Keep names as printed", build-spec 4.1/4.3).
  if (!name) return name;
  const [first, ...rest] = name;
  return first.toUpperCase() + rest.join("");
}

function dedupeKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Full normalisation of one raw ingredient string: trim trailing
 * periods, drop stray "and"/"with"/"contains 2% or less of", flatten
 * brackets, move qualifiers to notes, normalise capitalisation.
 */
export function normaliseItem(raw: string): RawIngredient[] {
  let name = raw.trim().replace(/^[-•*\u2022]\s*/, "").replace(/\.+$/, "");
  // leading conjunction from a "..., and X" split
  name = name.replace(/^(?:and|with)\s+/i, "").replace(/\.+$/, "");
  name = name.replace(/\s+/g, " ").trim();
  if (!name) return [];

  const lowered = name.toLowerCase().replace(/\.+$/, "");
  if (STRAY_WORDS.has(lowered)) return [];
  if (TWO_PERCENT_RE.test(lowered)) return [];

  // trailing qualifier phrase -> note on this item
  let note: string | undefined;
  for (const q of QUALIFIER_PATTERNS) {
    const m = name.match(new RegExp(`[,\\s]+(${q.re.source})$`, "i"));
    if (m) {
      note = m[1].replace(/\(|\)/g, "").trim();
      name = name.slice(0, m.index).replace(/[,\\s]+$/, "").trim();
      break;
    }
  }

  // standalone qualifier item after a comma
  const loweredLeft = name.toLowerCase();
  if (
    !name ||
    QUALIFIER_PATTERNS.some((q) => new RegExp(`^(?:${q.re.source})$`, "i").test(loweredLeft))
  ) {
    return [];
  }

  const flattened = flattenBrackets(name);
  return flattened.map((f) => ({
    name: normaliseCase(f.name),
    note: f.note ?? note,
  }));
}

/**
 * Deduplicate case-insensitively (alphanumeric key), keeping the first
 * occurrence, and merge Aqua/Water/D.M. Water aliases.
 */
export function dedupeAndAlias(items: RawIngredient[]): RawIngredient[] {
  const seen = new Map<string, RawIngredient>();
  for (const item of items) {
    const canonical = ALIASES[item.name.toLowerCase()] ?? item.name;
    const key = dedupeKey(canonical);
    if (!key) continue;
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, { name: canonical, note: item.note });
    } else if (!existing.note && item.note) {
      existing.note = item.note;
    }
  }
  return [...seen.values()];
}

/**
 * STEP 3 HOOK: fuzzy Levenshtein correction against knowledge-base
 * names. Identity until the knowledge base lands.
 */
export function correctTypos(items: RawIngredient[]): RawIngredient[] {
  return items;
}

/** Normalise a complete ingredient list string. */
export function normaliseList(raw: string): RawIngredient[] {
  const parts = splitIngredientList(raw);
  const items = parts.flatMap((p) => normaliseItem(p));
  return correctTypos(dedupeAndAlias(items));
}
