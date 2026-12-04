/** Client-side API types mirroring server/src/types.ts. */

export type Legibility = "clear" | "partial" | "poor";
export type ExtractMode = "skincare" | "bodycare" | "food" | "unknown";

export type IngredientItem = {
  name: string;
  flags?: string[];
  note?: string;
};

export type LabelStatements = {
  contains: string | null;
  may_contain: string | null;
};

export type ExtractResponse = {
  mode: ExtractMode;
  legibility: Legibility;
  ingredients: IngredientItem[];
  label_statements: LabelStatements;
  warnings: string[];
  unreadable?: string;
  message?: string;
  /** Reader B's cleaned verbatim transcription, may be empty */
  raw_text?: string;
};

export type ExtractRequest = {
  image?: string;
  text?: string;
  lang: string;
  imageMeta?: { width: number; height: number };
};

export async function callExtract(
  body: ExtractRequest,
  signal?: AbortSignal
): Promise<ExtractResponse> {
  const res = await fetch("/api/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "extract failed");
  }
  return (await res.json()) as ExtractResponse;
}

export async function callExtractText(
  body: { text: string; lang: string },
  signal?: AbortSignal
): Promise<ExtractResponse> {
  const res = await fetch("/api/extract-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "extract-text failed");
  }
  return (await res.json()) as ExtractResponse;
}

// ---------- /api/analyze ----------

export type Verdict = "ok" | "caution" | "avoid";
export type IngredientStatus = "ok" | "caution" | "avoid" | "unknown";

export type AnalyzedIngredient = {
  name: string;
  printedName: string;
  canonicalName?: string;
  status: IngredientStatus;
  what_it_does: string;
  why_for_you: string;
  source: { type: "curated" | "ai_generated"; links: string[] };
  matchedAs?: string;
  corrected?: boolean;
  note?: string;
  good_sign?: boolean;
};

export type AnalyzeResponse = {
  verdict: Verdict;
  headline: string;
  reasons: string[];
  ingredients: AnalyzedIngredient[];
  allergens: {
    detected: string[];
    possible: { key: string; hint: string }[];
    label_statement: string | null;
  };
  notes: string[];
  if_you_still_buy: string[];
  tips: string[];
  disclaimer: string;
};

export type AnalyzeRequest = {
  mode: string;
  lang: string;
  profile: { skin: string[]; food: string[] };
  ingredients: string[];
  edited?: boolean;
  legibility?: string;
  warnings?: string[];
  rawText?: string;
  labelStatements?: { contains: string | null; may_contain: string | null };
};

export async function callAnalyze(
  body: AnalyzeRequest,
  signal?: AbortSignal
): Promise<AnalyzeResponse> {
  const res = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "analyze failed");
  }
  return (await res.json()) as AnalyzeResponse;
}

// ---------- shared analysis logic (pure) ----------

/** Status weight for sorting: avoid first, then caution, unknown, ok. */
const STATUS_WEIGHT: Record<IngredientStatus, number> = {
  avoid: 0,
  caution: 1,
  unknown: 2,
  ok: 3,
};

export type IngredientGroups = {
  attention: AnalyzedIngredient[];
  unknown: AnalyzedIngredient[];
  fine: AnalyzedIngredient[];
};

/**
 * Group ingredients by status: "Needs your attention" (avoid then
 * caution, in that order), "Unknown", "Looks fine". Original order is
 * preserved within each group.
 */
export function groupIngredients(
  ingredients: AnalyzedIngredient[]
): IngredientGroups {
  const attention: AnalyzedIngredient[] = [];
  const unknown: AnalyzedIngredient[] = [];
  const fine: AnalyzedIngredient[] = [];
  for (const ing of ingredients) {
    if (ing.status === "avoid" || ing.status === "caution") attention.push(ing);
    else if (ing.status === "unknown") unknown.push(ing);
    else fine.push(ing);
  }
  attention.sort((a, b) => STATUS_WEIGHT[a.status] - STATUS_WEIGHT[b.status]);
  return { attention, unknown, fine };
}

/**
 * B2 retake gate: show the prominent warning card when BOTH
 * low_resolution and partial_legibility are present, or legibility is
 * poor.
 */
export function needsRetakeGate(
  legibility: string,
  warnings: string[]
): boolean {
  const hasLow = warnings.includes("low_resolution");
  const hasPartial = warnings.includes("partial_legibility");
  return legibility === "poor" || (hasLow && hasPartial);
}
