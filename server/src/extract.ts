/**
 * Extraction pipeline (build-spec section 4): two readers in parallel,
 * code-based normalisation, reconciliation. No request bodies, images,
 * or ingredient text are ever logged here.
 */

import {
  callFlash,
  callGemini,
  callVision,
  configFromEnv,
  geminiConfigFromEnv,
  MissingApiKeyError,
  type GeminiConfig,
  type IlmuConfig,
} from "./ilmu.js";
import {
  normaliseItem,
  dedupeAndAlias,
  normaliseTranscript,
  safeParseJson,
  type RawIngredient,
} from "./normalize.js";
import type {
  ExtractResponse,
  IngredientItem,
  ReaderAResponse,
} from "./types.js";

/** Prompt 4.1, verbatim from build-spec. */
export const READER_A_PROMPT = `Read this product label photo and transcribe the ingredient list. Use only text you
can actually read. Return JSON only: {"product_type":"skincare|bodycare|food|unknown",
"legibility":"clear|partial|poor","cut_off":false,"ingredients":["..."],
"contains_statement":"verbatim text of a printed Contains/Allergen sentence or null",
"may_contain_statement":"verbatim text of a printed May contain sentence or null",
"unreadable":"what you could not read"}.
The photo may be cropped, tilted, glary, or show only PART of the ingredient list.
Capture every ingredient you can read, even if the list is incomplete. Do NOT return
an empty list just because part of the list is missing from the photo. Set
"cut_off": true (and legibility "partial") ONLY when the ingredient text itself is
truncated: the list begins mid-way, stops without its natural end, or ingredient lines are
clipped at the edge of the photo. Do NOT set it just because other parts of the label
(directions, warnings, barcode) are cropped or out of frame. Say what is missing in "unreadable".
Include an item only when its full name is readable; skip a name that is cut in half.
Include active and inactive ingredients. Flatten bracketed sub-ingredients into
separate items. Split "(and)" groups. Keep names as printed. Never guess unreadable
words. Never add typical ingredients that are not visible. Use legibility "poor" with
an empty ingredients array only when no ingredient text is readable at all.`;

/** Prompt 4.2, verbatim from build-spec. */
export const READER_B_PROMPT = `Transcribe the ingredient list exactly as printed, in order. Output plain text
only. If part is unreadable write [unreadable]. Do not guess.`;

/** Text mode (pasted ingredients): same JSON shape, no photo involved. */
export const READER_A_TEXT_PROMPT = `Read this pasted ingredient list and structure it. Use only the text given.
Return JSON only: {"product_type":"skincare|bodycare|food|unknown",
"legibility":"clear|partial|poor","ingredients":["..."],
"contains_statement":"verbatim text of a printed Contains/Allergen sentence or null",
"may_contain_statement":"verbatim text of a printed May contain sentence or null",
"unreadable":"what you could not read"}.
Include active and inactive ingredients. Flatten bracketed sub-ingredients into
separate items. Split "(and)" groups. Keep names as written. Do not guess missing
words. Do not add typical ingredients. If the list is empty or unusable, return an
empty ingredients array and legibility "poor".

PASTED TEXT:
`;

const OVERLAP_THRESHOLD = 0.6;

export type ReaderResult =
  | { ok: true; text: string }
  | { ok: false; error: string };

export type PipelineInput = {
  imageDataUrl?: string;
  text?: string;
  imageMeta?: { width: number; height: number };
  lang?: string;
};

/** Overridable reader calls so tests can mock without network. */
export type Readers = {
  readA: (prompt: string, imageDataUrl?: string) => Promise<string>;
  readB: (prompt: string, imageDataUrl: string) => Promise<string>;
};

/**
 * Reader A (structured list) uses Gemini when a key is set and falls back to
 * the ILMU flash model if Gemini is missing or fails. Reader B stays on the
 * ILMU vision model so the cross-check comes from a different model.
 */
export function makeReaders(config: IlmuConfig, gemini?: GeminiConfig): Readers {
  return {
    readA: async (prompt, imageDataUrl) => {
      if (gemini?.apiKey) {
        try {
          const out = await callGemini(gemini, prompt, imageDataUrl);
          // Gemini can answer with nothing (e.g. a recitation filter) or
          // non-JSON: treat that as a failure and use the fallback reader.
          if (safeParseJson(out)) return out;
        } catch {
          // fall through to the ILMU model (no details logged)
        }
      }
      return callFlash(config, prompt, imageDataUrl);
    },
    readB: (prompt, imageDataUrl) => callVision(config, prompt, imageDataUrl),
  };
}

export class ExtractError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "ExtractError";
  }
}

export function ingredientKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function toResult(r: PromiseSettledResult<string>): ReaderResult {
  return r.status === "fulfilled"
    ? { ok: true, text: r.value }
    : { ok: false, error: r.reason instanceof Error ? r.reason.message : "reader failed" };
}

/**
 * Run both readers in parallel; each failure is tolerated. Text mode
 * (pasted list, no image): Reader A gets a text-specific prompt that
 * includes the pasted text, Reader B is skipped.
 */
async function runReaders(
  readers: Readers,
  input: PipelineInput
): Promise<{ a: ReaderResult; b: ReaderResult }> {
  const [a, b] = await Promise.allSettled([
    input.text
      ? readers.readA(READER_A_TEXT_PROMPT + input.text.slice(0, 20_000), undefined)
      : readers.readA(READER_A_PROMPT, input.imageDataUrl),
    input.imageDataUrl
      ? readers.readB(READER_B_PROMPT, input.imageDataUrl)
      : Promise.reject(new Error("no image")),
  ]);
  return { a: toResult(a), b: toResult(b) };
}

function parseReaderA(text: string): ReaderAResponse | null {
  const parsed = safeParseJson<ReaderAResponse>(text);
  if (!parsed || typeof parsed !== "object") return null;
  const legibility =
    parsed.legibility === "clear" || parsed.legibility === "partial" || parsed.legibility === "poor"
      ? parsed.legibility
      : "partial";
  return {
    product_type: parsed.product_type ?? "unknown",
    legibility,
    cut_off: parsed.cut_off === true,
    ingredients: Array.isArray(parsed.ingredients)
      ? parsed.ingredients.filter((i) => typeof i === "string")
      : [],
    contains_statement:
      typeof parsed.contains_statement === "string" ? parsed.contains_statement : null,
    may_contain_statement:
      typeof parsed.may_contain_statement === "string" ? parsed.may_contain_statement : null,
    unreadable: typeof parsed.unreadable === "string" ? parsed.unreadable : null,
  };
}

/** Normalise Reader A's per-item strings, keeping notes attached. */
function normaliseAItems(ingredients: string[]): RawIngredient[] {
  return dedupeAndAlias(ingredients.flatMap((raw) => normaliseItem(raw)));
}

/**
 * Reconcile A and B normalised sets. The final list is Reader A's list
 * ONLY: Reader B is used just to flag A items it could not confirm
 * (case/punctuation-insensitive key match) and to compute overlap.
 * B-only items are never appended to the list. When Reader B produced
 * nothing (did not run - text mode), NO item is flagged: the user
 * supplied the text themselves, so there is nothing to cross-check.
 */
function reconcile(
  aItems: RawIngredient[],
  bItems: RawIngredient[]
): { items: IngredientItem[]; overlap: number } {
  const aKeys = aItems.map((i) => ingredientKey(i.name));
  const bKeys = new Set(bItems.map((i) => ingredientKey(i.name)));
  const inBoth = aKeys.filter((k) => bKeys.has(k)).length;
  // Agreement is measured against the larger set: a one-item reader
  // that is a subset of the other must not count as full agreement.
  const overlap =
    aKeys.length && bKeys.size ? inBoth / Math.max(aKeys.length, bKeys.size) : 1;

  const items: IngredientItem[] = aItems.map((item, i) => ({
    name: item.name,
    note: item.note,
    // B absent (text mode) -> no flags; B present -> flag mismatches
    flags: bKeys.size === 0 || bKeys.has(aKeys[i]) ? [] : ["check"],
  }));

  return { items, overlap };
}

const RETRY_OR_PASTE =
  "We could not read the label right now. Please try again, or paste the ingredient list instead.";

export async function runExtraction(
  input: PipelineInput,
  readers: Readers
): Promise<ExtractResponse> {
  const warnings: string[] = [];

  if (input.imageMeta) {
    const shortSide = Math.min(input.imageMeta.width, input.imageMeta.height);
    if (shortSide < 400) warnings.push("low_resolution");
  }

  const { a, b } = await runReaders(readers, input);

  if (!a.ok && !b.ok) {
    throw new ExtractError(RETRY_OR_PASTE, 502);
  }

  const readerA = a.ok ? parseReaderA(a.text) : null;
  if (!a.ok || (a.ok && !readerA)) warnings.push("reader_a_unavailable");
  if (!b.ok) warnings.push("reader_b_unavailable");

  let legibility: ExtractResponse["legibility"] = "partial";
  let mode: ExtractResponse["mode"] = "unknown";
  const statements = { contains: null, may_contain: null } as ExtractResponse["label_statements"];
  let unreadable: string | undefined;
  let aItems: RawIngredient[] = [];
  // Reader B's cleaned verbatim transcription (passed through as
  // raw_text, never logged)
  const rawText = b.ok ? b.text.trim().slice(0, 20_000) : undefined;

  if (readerA) {
    legibility = readerA.legibility;
    // A partial photo that still yielded ingredients is "partial", not "poor":
    // keep what could be read (the user reviews and confirms the list).
    if (legibility === "poor" && readerA.ingredients.length > 0) legibility = "partial";
    mode = readerA.product_type;
    statements.contains = validContainsStatement(readerA.contains_statement);
    statements.may_contain = validMayContainStatement(readerA.may_contain_statement);
    unreadable = readerA.unreadable ?? undefined;
    if (legibility === "partial" || legibility === "poor") {
      warnings.push("partial_legibility");
    }
    if (readerA.cut_off) warnings.push("list_incomplete");
    aItems = normaliseAItems(readerA.ingredients);

    // Poor legibility or empty list from Reader A: empty list + clear
    // message. NEVER fill in typical ingredients.
    if (legibility === "poor" || readerA.ingredients.length === 0) {
      return {
        mode,
        legibility,
        ingredients: [],
        label_statements: statements,
        warnings: dedupe(warnings),
        unreadable,
        raw_text: rawText && rawText.length > 0 ? rawText : undefined,
        message:
          "We could not read the ingredient list clearly enough. Try again with better light, closer, or paste the list instead.",
      };
    }
  }

  // Reader B: plain transcription -> deterministic split
  let bItems: RawIngredient[] = [];
  let bTextOk = false;
  if (b.ok) {
    bItems = normaliseBItems(b.text);
    bTextOk = bItems.length > 0;
  }
  if (b.ok && !bTextOk) warnings.push("reader_b_unavailable");

  // Reader B alone succeeded (text mode also lands here): partial
  if (!readerA && bTextOk) {
    return {
      mode,
      legibility: "partial",
      ingredients: bItems.map((i) => ({
        name: i.name,
        note: i.note,
        flags: [],
      })),
      label_statements: statements,
      warnings: dedupe([...warnings, "partial_legibility"]),
      unreadable,
      raw_text: rawText && rawText.length > 0 ? rawText : undefined,
    };
  }

  if (!readerA && !bTextOk) {
    throw new ExtractError(RETRY_OR_PASTE, 502);
  }

  const { items, overlap } = reconcile(aItems, bTextOk ? bItems : []);
  if (bTextOk && overlap < OVERLAP_THRESHOLD) warnings.push("readers_disagree");

  return {
    mode,
    legibility,
    ingredients: items,
    label_statements: statements,
    warnings: dedupe(warnings),
    unreadable,
    raw_text: rawText && rawText.length > 0 ? rawText : undefined,
  };
}

/** Normalise a free-text ingredient list (Reader B / pasted text). */
function normaliseBItems(text: string): RawIngredient[] {
  return normaliseTranscript(text);
}

function dedupe<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

/**
 * Label statement validation (build-spec 4.4: allergen statements must
 * be genuinely printed statements, never model inventions or the "2% or
 * less" qualifier sentence).
 */
const TWO_PERCENT_STATEMENT_RE =
  /\b(2%|two percent|\d+\s*percent)\s+or less\b/i;

const CONTAINS_PREFIX_RE =
  /^(?:contains|allergens?|allergy advice)\s*[:,]/i;
const MAY_CONTAIN_PREFIX_RE =
  /^(?:may contain|processed in a facility)\b/i;

/** "Contains: X", "Allergens: X", or "Allergy advice: X". */
export function validContainsStatement(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (TWO_PERCENT_STATEMENT_RE.test(trimmed)) return null;
  if (!CONTAINS_PREFIX_RE.test(trimmed)) return null;
  // must have an allergen list after the colon/label, not just the header
  const rest = trimmed.replace(CONTAINS_PREFIX_RE, "").trim();
  if (!rest) return null;
  return trimmed;
}

/** "May contain X" or "Processed in a facility ...". */
export function validMayContainStatement(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (TWO_PERCENT_STATEMENT_RE.test(trimmed)) return null;
  if (!MAY_CONTAIN_PREFIX_RE.test(trimmed)) return null;
  const rest = trimmed.replace(MAY_CONTAIN_PREFIX_RE, "").replace(/^[:,\s]*/, "").trim();
  if (!rest) return null;
  return trimmed;
}

export function buildReadersForEnv(env: NodeJS.ProcessEnv): {
  config: IlmuConfig;
  gemini: GeminiConfig;
  readers: Readers;
  hasReader: boolean;
} {
  const config = configFromEnv(env);
  const gemini = geminiConfigFromEnv(env);
  return {
    config,
    gemini,
    readers: makeReaders(config, gemini),
    hasReader: Boolean(config.apiKey || gemini.apiKey),
  };
}

export { MissingApiKeyError };
