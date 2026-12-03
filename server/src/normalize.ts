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
  { re: /dough conditioner/i, note: "dough conditioner" },
];

const TWO_PERCENT_RE = /^contains? \d+(?:\.\d+)?%? or less of$/i;

/** "Contains 2% or less of X" - keep X, drop the phrase. */
const TWO_PERCENT_PREFIX_RE =
  /^contains? (?:\d+(?:\.\d+)?%?|two percent) or less of[:\s]+/i;

/** Header/label text that is never an ingredient. */
const HEADER_ITEM_RE =
  /^(?:active ingredients?(?:\s*\(s\))?|inactive ingredients?(?:\s*\(s\))?|purpose|sunscreen|uses|directions|warnings|ingredients?)\s*:?\.*$/i;

/** Header prefix followed by non-list text on the same item. */
const HEADER_PREFIX_STRIP_RE =
  /^(?:active ingredients?(?:\s*\(s\))?|inactive ingredients?(?:\s*\(s\))?|purpose|uses|directions|warnings)\s*:\s*/i;

/** Dotted leaders between a header and the list, e.g. "Purpose ....". */
const DOTTED_LEADER_RE = /\.{2,}/;

/** Leading "INGREDIENTS:" style prefix. */
const INGREDIENTS_PREFIX_RE = /^ingredients?(?:\s*\(s\))?\s*[:\.]\s*/i;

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
 * groups (round AND square brackets): "Lecithin (Soy)" keeps its
 * bracket note, while "Colors (Blue 1, Red 40)" and
 * "Enriched flour [wheat flour, niacin]" yield the parent plus each
 * sub-item. Never emits an item ending with an unclosed bracket.
 */
function flattenBrackets(name: string): { name: string; note?: string }[] {
  const out: { name: string; note?: string }[] = [];

  // find a trailing bracket group, either ( ) or [ ]
  const bracketMatch = name.match(/^([^([]+)[([{]([^()[\]]*)[)\]]$/);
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
  // "Contains 2% or less of X" -> keep X as the ingredient
  name = name.replace(TWO_PERCENT_PREFIX_RE, "");
  // "Active ingredient(s): Avobenzone" -> drop the header, keep the list
  name = name.replace(HEADER_PREFIX_STRIP_RE, "");
  // dotted leaders (e.g. "WATER ......")
  name = name.replace(DOTTED_LEADER_RE, " ").replace(/\s+/g, " ").trim();
  name = name.replace(/\.+$/, "");
  if (!name) return [];

  // header or label text, never an ingredient
  if (HEADER_ITEM_RE.test(name)) return [];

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

  // standalone qualifier item after a comma: dropped here; the
  // transcript pipeline converts it into a note on the previous item.
  const loweredLeft = name.toLowerCase();
  if (
    !name ||
    QUALIFIER_PATTERNS.some((q) => new RegExp(`^(?:${q.re.source})$`, "i").test(loweredLeft))
  ) {
    return [];
  }

  const flattened = flattenBrackets(name);
  return flattened
    .filter((f) => f.name && !hasUnclosedBracket(f.name))
    .map((f) => ({
      name: normaliseCase(f.name),
      note: f.note ?? note,
    }));
}

/** True when brackets in the name do not balance. */
function hasUnclosedBracket(name: string): boolean {
  let depth = 0;
  for (const c of name) {
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    if (depth < 0) return true;
  }
  return depth !== 0;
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

/**
 * Normalise a free-text transcription (Reader B / pasted text).
 *
 * 1. Join words hyphenated across line breaks ("bis-\nethylhexyl" ->
 *    "bis-ethylhexyl"), then join all line breaks into spaces.
 * 2. Strip a leading "INGREDIENTS:" prefix.
 * 3. Split on top-level commas (and "(and)" groups).
 * 4. Per-item cleanup via normaliseItem: headers ("Active
 *    ingredient(s)", "Purpose", "Sunscreen", "Uses", "Directions",
 *    "Warnings"), dotted leaders, stray "and"/"with", "contains 2% or
 *    less of" qualifiers and bracket flattening all handled there.
 */
export function normaliseTranscript(raw: string): RawIngredient[] {
  let text = raw.replace(/\r\n/g, "\n");

  // de-hyphenate words wrapped across lines
  text = text.replace(/([A-Za-z])-\n([a-z])/g, "$1-$2");
  // join remaining line breaks into spaces
  text = text.replace(/\n+/g, " ").replace(/\s+/g, " ").trim();

  // leading "INGREDIENTS:" / "Ingredients:" prefix
  text = text.replace(INGREDIENTS_PREFIX_RE, "");
  // dotted leaders anywhere (e.g. "Purpose ...... Water")
  text = text.replace(/\s*\.{2,}\s*/g, " ");

  if (!text) return [];

  // Sentence-ending periods separate header sentences from lists
  // ("...Avobenzone. Inactive ingredient(s): Aqua..."). Only split at
  // ". " followed by a capital/uppercase word - trailing periods of a
  // final item are trimmed per-item later.
  text = text.replace(/\. (?=[A-Z])/g, ", ");

  const parts = splitIngredientList(text);

  // A standalone qualifier part ("dough conditioner", "for freshness")
  // after a comma attaches as a note to the previous ingredient instead
  // of becoming its own list entry. Part-level so normaliseItem's drop
  // of standalone qualifiers does not hide the note.
  const merged: RawIngredient[] = [];
  for (const part of parts) {
    const note = standaloneQualifierNote(part);
    if (note !== undefined) {
      if (merged.length && !merged[merged.length - 1].note) {
        merged[merged.length - 1].note = note;
      }
      continue;
    }
    merged.push(...normaliseItem(part));
  }

  return correctTypos(
    dedupeAndAlias(merged.filter((i) => !/unreadable/i.test(i.name)))
  );
}

/** Full-part match of a qualifier phrase, or undefined. */
function standaloneQualifierNote(part: string): string | undefined {
  const cleaned = part.trim().replace(/\.+$/, "").trim();
  if (!cleaned) return undefined;
  for (const q of QUALIFIER_PATTERNS) {
    if (new RegExp(`^(?:${q.re.source})$`, "i").test(cleaned)) {
      return q.note;
    }
  }
  return undefined;
}
