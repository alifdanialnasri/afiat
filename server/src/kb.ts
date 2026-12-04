/**
 * Knowledge base loader (build-spec section 7).
 *
 * Two domains: "skincare" (covers skincare + bodycare) and "food".
 * Skincare entries use `inci_name`, food entries use `name` - the
 * loader reads either. Lookups are case-, punctuation- and
 * accent-insensitive, with exact/alias matching first and Levenshtein
 * fuzzy matching (fills the Step 2 typo hook, e.g. "Cetostearly
 * Alcohol" -> "Cetearyl Alcohol").
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(here, "../data");

export type Domain = "skincare" | "food";

export type KbEntry = {
  id: string;
  /** canonical display name (inci_name for skincare, name for food) */
  name: string;
  aliases: string[];
  domain: Domain;
  category?: string;
  allergens?: string[];
  tags: string[];
  plain_en: string;
  plain_ms: string;
  sources: { name: string; url: string }[];
  reviewed?: boolean;
  source_verified?: boolean;
};

export type KbMatch = {
  entry: KbEntry;
  /** how the name matched: exact, alias, or fuzzy (typo corrected) */
  matchedAs: "exact" | "alias" | "fuzzy";
  /** true when fuzzy matching corrected a typo */
  corrected: boolean;
};

/** Normalisation key: lowercase, strip accents, punctuation, spaces. */
export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/** Levenshtein distance. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

/** Similarity in [0, 1] based on Levenshtein. */
export function similarity(a: string, b: string): number {
  if (!a.length && !b.length) return 1;
  const dist = levenshtein(a, b);
  if (dist >= 99) return 0;
  return 1 - dist / Math.max(a.length, b.length);
}

function toEntry(raw: Record<string, unknown>, domain: Domain): KbEntry {
  const name = (raw.inci_name ?? raw.name ?? "") as string;
  return {
    id: raw.id as string,
    name,
    aliases: Array.isArray(raw.aliases) ? (raw.aliases as string[]) : [],
    domain,
    category: raw.category as string | undefined,
    allergens: Array.isArray(raw.allergens) ? (raw.allergens as string[]) : undefined,
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    plain_en: (raw.plain_en ?? "") as string,
    plain_ms: (raw.plain_ms ?? "") as string,
    sources: Array.isArray(raw.sources) ? (raw.sources as { name: string; url: string }[]) : [],
    reviewed: Boolean(raw.reviewed),
    source_verified: Boolean(raw.source_verified),
  };
}

/** Load one domain's seed file. */
export function loadDomain(domain: Domain): KbEntry[] {
  const file =
    domain === "skincare"
      ? path.join(DATA_DIR, "ingredients.skincare.json")
      : path.join(DATA_DIR, "ingredients.food.json");
  const raw = JSON.parse(readFileSync(file, "utf8")) as {
    ingredients: Record<string, unknown>[];
  };
  return raw.ingredients.map((r) => toEntry(r, domain));
}

export type DomainIndex = {
  /** normalised canonical name -> entry */
  byKey: Map<string, KbEntry>;
  /** normalised alias -> entry (an alias may not repeat) */
  byAlias: Map<string, KbEntry>;
  entries: KbEntry[];
};

export function buildIndex(entries: KbEntry[]): DomainIndex {
  const byKey = new Map<string, KbEntry>();
  const byAlias = new Map<string, KbEntry>();
  for (const e of entries) {
    byKey.set(normaliseName(e.name), e);
    for (const alias of e.aliases) {
      const key = normaliseName(alias);
      if (!byKey.has(key)) byAlias.set(key, e);
    }
  }
  return { byKey, byAlias, entries };
}

/** Domain for a scan mode. */
export function domainForMode(mode: string): Domain {
  return mode === "food" ? "food" : "skincare";
}

/** Split a name into comparison tokens (words). */
function tokens(name: string): string[] {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * Token-aware similarity: full-string distance first, then per-token
 * matching so single-token typos ("C13-14 Isoparaffine" ->
 * "C13-14 Isoparaffin") and prefix ingredients ("Trideceth-6" ->
 * "PPG-1 Trideceth-6") still match. Returns the best candidate entry.
 */
function fuzzyLookup(
  index: DomainIndex,
  name: string
): { entry: KbEntry; score: number } | null {
  const key = normaliseName(name);
  const nameTokens = tokens(name);
  let best: { entry: KbEntry; score: number } | null = null;

  const consider = (entry: KbEntry, candidate: string) => {
    const candKey = normaliseName(candidate);

    // 1. full-string fuzzy: distance <= 2 and similarity >= 0.9
    const dist = levenshtein(key, candKey);
    if (dist <= 2) {
      const sim = 1 - dist / Math.max(key.length, candKey.length);
      if (sim >= 0.9 && (!best || sim > best.score)) best = { entry, score: sim };
      return;
    }

    // 2. token matching: every token of the shorter name matches a
    // token of the longer one with distance <= 2 (long tokens only,
    // so short generic words do not trigger it)
    const candTokens = tokens(candidate);
    const [shortT, longT] =
      nameTokens.length <= candTokens.length
        ? [nameTokens, candTokens]
        : [candTokens, nameTokens];
    if (shortT.length && longT.length && shortT.length < longT.length) {
      let matched = 0;
      for (const st of shortT) {
        if (st.length < 5) continue;
        if (longT.some((lt) => levenshtein(st, lt) <= 2)) matched++;
      }
      if (matched === shortT.filter((t) => t.length >= 5).length) {
        // the shorter side is fully covered by the longer one; accept
        // even a small overlap ratio (handles "Trideceth-6" ->
        // "PPG-1 Trideceth-6") as long as generic prefixes differ
        const filtered = shortT.filter((t) => t.length >= 5).length;
        if (filtered > 0 && (!best || best.score < 0.92)) {
          best = { entry, score: 0.92 };
        }
      }
    }
  };

  for (const entry of index.entries) {
    consider(entry, entry.name);
    for (const alias of entry.aliases) consider(entry, alias);
  }

  return best;
}

/**
 * Look up one ingredient in a domain. Exact name/alias match first
 * (case/punctuation/accent-insensitive); then fuzzy (Levenshtein <= 2
 * or similarity >= 0.9, token-aware) marking the match "corrected".
 * Returns null when nothing matches.
 */
export function lookup(
  index: DomainIndex,
  name: string
): KbMatch | null {
  const key = normaliseName(name);
  if (!key) return null;

  const exact = index.byKey.get(key);
  if (exact) return { entry: exact, matchedAs: "exact", corrected: false };

  const alias = index.byAlias.get(key);
  if (alias) return { entry: alias, matchedAs: "alias", corrected: false };

  const fuzzy = fuzzyLookup(index, name);
  if (fuzzy) return { entry: fuzzy.entry, matchedAs: "fuzzy", corrected: true };
  return null;
}
