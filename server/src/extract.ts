/**
 * Extraction pipeline (build-spec section 4): two readers in parallel,
 * code-based normalisation, reconciliation. No request bodies, images,
 * or ingredient text are ever logged here.
 */

import {
  callFlash,
  callVision,
  configFromEnv,
  MissingApiKeyError,
  type IlmuConfig,
} from "./ilmu.js";
import {
  normaliseItem,
  dedupeAndAlias,
  safeParseJson,
  type RawIngredient,
} from "./normalize.js";
import type {
  ExtractResponse,
  IngredientItem,
  ReaderAResponse,
} from "./types.js";

/** Prompt 4.1, verbatim from build-spec. */
export const READER_A_PROMPT = `Read this product label photo and transcribe it. Use only text you can actually
read. Return JSON only: {"product_type":"skincare|bodycare|food|unknown",
"legibility":"clear|partial|poor","ingredients":["..."],
"contains_statement":"verbatim text of a printed Contains/Allergen sentence or null",
"may_contain_statement":"verbatim text of a printed May contain sentence or null",
"unreadable":"what you could not read"}.
Include active and inactive ingredients. Flatten bracketed sub-ingredients into
separate items. Split "(and)" groups. Keep names as printed. Do not guess
unreadable words. Do not add typical ingredients. If you cannot read the list,
return an empty ingredients array and legibility "poor".`;

/** Prompt 4.2, verbatim from build-spec. */
export const READER_B_PROMPT = `Transcribe the ingredient list exactly as printed, in order. Output plain text
only. If part is unreadable write [unreadable]. Do not guess.`;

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

export function makeReaders(config: IlmuConfig): Readers {
  return {
    readA: (prompt, imageDataUrl) => callFlash(config, prompt, imageDataUrl),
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

/** Run both readers in parallel; each failure is tolerated. */
async function runReaders(
  readers: Readers,
  input: PipelineInput
): Promise<{ a: ReaderResult; b: ReaderResult }> {
  const [a, b] = await Promise.allSettled([
    readers.readA(READER_A_PROMPT, input.imageDataUrl),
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
  const items = ingredients.flatMap((raw) => normaliseItem(raw));
  const seen = new Map<string, RawIngredient>();
  for (const item of items) {
    const key = ingredientKey(item.name);
    if (!key) continue;
    const existing = seen.get(key);
    if (!existing) seen.set(key, { ...item });
    else if (!existing.note && item.note) existing.note = item.note;
  }
  return [...seen.values()];
}

/** Reconcile A and B normalised sets: flags + overlap ratio. */
function reconcile(
  aItems: RawIngredient[],
  bItems: RawIngredient[]
): { items: IngredientItem[]; overlap: number } {
  const aKeys = new Set(aItems.map((i) => ingredientKey(i.name)));
  const bKeys = new Set(bItems.map((i) => ingredientKey(i.name)));
  const inBoth = [...aKeys].filter((k) => bKeys.has(k)).length;
  const overlap =
    aKeys.size && bKeys.size ? inBoth / Math.min(aKeys.size, bKeys.size) : 1;

  const merged = new Map<string, IngredientItem>();
  for (const item of aItems) {
    const key = ingredientKey(item.name);
    merged.set(key, {
      name: item.name,
      note: item.note,
      flags: bKeys.has(key) ? [] : ["check"],
    });
  }
  for (const item of bItems) {
    const key = ingredientKey(item.name);
    if (!merged.has(key)) {
      merged.set(key, {
        name: item.name,
        note: item.note,
        flags: aKeys.has(key) ? [] : ["check"],
      });
    }
  }

  return { items: [...merged.values()], overlap };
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

  if (readerA) {
    legibility = readerA.legibility;
    mode = readerA.product_type;
    statements.contains = readerA.contains_statement;
    statements.may_contain = readerA.may_contain_statement;
    unreadable = readerA.unreadable ?? undefined;
    if (legibility === "partial" || legibility === "poor") {
      warnings.push("partial_legibility");
    }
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
    };
  }

  if (!readerA && !bTextOk) {
    throw new ExtractError(RETRY_OR_PASTE, 502);
  }

  const { items, overlap } = reconcile(aItems, bItems);
  if (overlap < OVERLAP_THRESHOLD) warnings.push("readers_disagree");

  return {
    mode,
    legibility,
    ingredients: items,
    label_statements: statements,
    warnings: dedupe(warnings),
    unreadable,
  };
}

/** Normalise a free-text ingredient list (Reader B / pasted text). */
function normaliseBItems(text: string): RawIngredient[] {
  return dedupeAndAlias(
    splitTextList(text)
      .flatMap((raw) => normaliseItem(raw))
      .filter((i) => !/unreadable/i.test(i.name))
  );
}

function splitTextList(text: string): string[] {
  return text
    .split(/\r?\n/)
    .flatMap((line) => line.split(","))
    .map((s) => s.trim())
    .filter(Boolean);
}

function dedupe<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

export function buildReadersForEnv(env: NodeJS.ProcessEnv): {
  config: IlmuConfig;
  readers: Readers;
} {
  const config = configFromEnv(env);
  return { config, readers: makeReaders(config) };
}

export { MissingApiKeyError };
