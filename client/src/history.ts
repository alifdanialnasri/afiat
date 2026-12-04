/**
 * History / Safe picks store (build-spec B5, device only).
 *
 * localStorage under afiat.* keys. Entries hold ONLY the saved result
 * summary - never the photo, never rawText. Cap 50, drop the oldest.
 */

import type { AnalyzeResponse, Verdict } from "./types";

const KEY = "afiat.history";
const SETTINGS_KEY = "afiat.settings";
export const HISTORY_CAP = 50;

export type HistoryIngredient = {
  /** canonicalName when matched, printedName otherwise */
  name: string;
  status: "ok" | "caution" | "avoid" | "unknown";
  text: string;
};

export type HistoryEntry = {
  id: string;
  date: string; // ISO
  mode: string;
  /** optional user-typed product name */
  productName?: string;
  verdict: Verdict;
  headline: string;
  reasons: string[];
  ingredients: HistoryIngredient[];
  allergens: {
    detected: string[];
    possible: { key: string; hint: string }[];
    label_statement: string | null;
  };
  /** the chip ids used for the scan */
  chips: { skin: string[]; food: string[] };
  lang: string;
  /** true when the user tapped "Save product" */
  saved?: boolean;
};

function read(): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function write(entries: HistoryEntry[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    // storage unavailable - history is best-effort
  }
}

/**
 * Build a history entry from an analysis response. Contains no photo
 * and no raw text: only the summary fields above.
 */
export function toHistoryEntry(
  response: AnalyzeResponse,
  meta: {
    mode: string;
    chips: { skin: string[]; food: string[] };
    lang: string;
    productName?: string;
  }
): HistoryEntry {
  return {
    id: `h_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    date: new Date().toISOString(),
    mode: meta.mode,
    productName: meta.productName,
    verdict: response.verdict,
    headline: response.headline,
    reasons: response.reasons,
    ingredients: response.ingredients.map((i) => ({
      name: i.canonicalName ?? i.printedName,
      status: i.status,
      text: i.what_it_does,
    })),
    allergens: response.allergens,
    chips: meta.chips,
    lang: meta.lang,
  };
}

export function getHistory(): HistoryEntry[] {
  return read();
}

/** Add an entry (auto-history), capping at HISTORY_CAP. */
export function addHistory(entry: HistoryEntry): HistoryEntry[] {
  const entries = [entry, ...read()].slice(0, HISTORY_CAP);
  write(entries);
  return entries;
}

/** Mark an existing entry as saved (Safe picks). */
export function markSaved(id: string, productName?: string): HistoryEntry | null {
  const entries = read();
  const hit = entries.find((e) => e.id === id);
  if (!hit) return null;
  hit.saved = true;
  if (productName !== undefined) hit.productName = productName;
  write(entries);
  return hit;
}

export function deleteHistoryEntry(id: string): HistoryEntry[] {
  const entries = read().filter((e) => e.id !== id);
  write(entries);
  return entries;
}

export function clearHistory(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}

/** Entries the user saved with verdict ok or caution. */
export function getSafePicks(): HistoryEntry[] {
  return read().filter(
    (e) => e.saved && (e.verdict === "ok" || e.verdict === "caution")
  );
}

// ---------- history settings (Profile toggle) ----------

export type HistorySettings = { autoSave: boolean };

export function getHistorySettings(): HistorySettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { autoSave: true }; // default on
    const parsed = JSON.parse(raw) as Partial<HistorySettings>;
    return { autoSave: parsed.autoSave !== false };
  } catch {
    return { autoSave: true };
  }
}

export function setHistorySettings(settings: HistorySettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // best-effort
  }
}
