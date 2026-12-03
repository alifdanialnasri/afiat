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
