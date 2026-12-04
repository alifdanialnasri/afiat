import { describe, expect, it, beforeEach } from "vitest";

/**
 * History store tests: cap 50, delete one, clear all, and the privacy
 * guarantee - the saved JSON must never contain rawText or image data.
 */

import {
  addHistory,
  getHistory,
  deleteHistoryEntry,
  clearHistory,
  markSaved,
  getSafePicks,
  toHistoryEntry,
  getHistorySettings,
  setHistorySettings,
  HISTORY_CAP,
  type HistoryEntry,
} from "../src/history";
import type { AnalyzeResponse } from "../src/types";

class FakeLocalStorage {
  private store = new Map<string, string>();
  get length() {
    return this.store.size;
  }
  key(index: number) {
    return [...this.store.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.store.set(key, value);
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

beforeEach(() => {
  const fake = new FakeLocalStorage();
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: fake },
    configurable: true,
  });
});

function responseFixture(): AnalyzeResponse {
  return {
    verdict: "caution",
    headline: "Use caution",
    reasons: ["Fragrance may bother you"],
    ingredients: [
      {
        name: "Aqua",
        printedName: "Aqua",
        canonicalName: "Aqua",
        status: "ok",
        what_it_does: "Water.",
        why_for_you: "",
        source: { type: "curated", links: [] },
      },
      {
        name: "Fragrance",
        printedName: "Fragrance",
        canonicalName: "Fragrance",
        status: "caution",
        what_it_does: "Scent.",
        why_for_you: "May hide triggers.",
        source: { type: "curated", links: ["https://example.org"] },
      },
    ],
    allergens: {
      detected: ["wheat"],
      possible: [{ key: "soy", hint: "seen in the label text" }],
      label_statement: "CONTAINS: Wheat.",
    },
    notes: ["Photo was low quality"],
    if_you_still_buy: ["Patch test first."],
    tips: ["Stop if it stings."],
    disclaimer: "Not medical advice.",
  };
}

function entry(i: number): HistoryEntry {
  return toHistoryEntry(responseFixture(), {
    mode: "skincare",
    chips: { skin: ["eczema_prone"], food: [] },
    lang: "en",
    productName: `Product ${i}`,
  });
}

describe("history store", () => {
  it("stores an entry and reads it back", () => {
    const entries = addHistory(entry(1));
    expect(entries).toHaveLength(1);
    expect(getHistory()[0].headline).toBe("Use caution");
    expect(getHistory()[0].productName).toBe("Product 1");
  });

  it("caps at 50 entries, dropping the oldest", () => {
    for (let i = 0; i < HISTORY_CAP + 5; i++) {
      addHistory(entry(i));
    }
    const entries = getHistory();
    expect(entries).toHaveLength(HISTORY_CAP);
    // newest first
    expect(entries[0].productName).toBe(`Product ${HISTORY_CAP + 4}`);
    // oldest kept is Product 5 (0-4 dropped)
    expect(entries[entries.length - 1].productName).toBe("Product 5");
  });

  it("deletes one entry by id", () => {
    addHistory(entry(1));
    const second = entry(2);
    const entries = addHistory(second);
    expect(entries).toHaveLength(2);
    const after = deleteHistoryEntry(second.id);
    expect(after).toHaveLength(1);
    expect(after[0].id).not.toBe(second.id);
  });

  it("clears everything", () => {
    addHistory(entry(1));
    clearHistory();
    expect(getHistory()).toEqual([]);
  });

  it("markSaved flags the entry and Safe picks only includes ok/caution", () => {
    const cautionEntry = entry(1);
    addHistory(cautionEntry);
    markSaved(cautionEntry.id, "My moisturiser");
    const picks = getSafePicks();
    expect(picks).toHaveLength(1);
    expect(picks[0].productName).toBe("My moisturiser");

    // an avoid-verdict saved entry is NOT a safe pick
    const avoidResponse = { ...responseFixture(), verdict: "avoid" as const };
    const avoidEntry = toHistoryEntry(avoidResponse, {
      mode: "skincare",
      chips: { skin: [], food: [] },
      lang: "en",
    });
    addHistory(avoidEntry);
    markSaved(avoidEntry.id);
    expect(getSafePicks()).toHaveLength(1);
  });

  it("NEVER stores rawText or image data", () => {
    addHistory(entry(1));
    const raw = window.localStorage.getItem("afiat.history") ?? "";
    const lower = raw.toLowerCase();
    expect(lower).not.toContain("rawtext");
    expect(lower).not.toContain("raw_text");
    expect(lower).not.toContain("image");
    expect(lower).not.toContain("photourl");
    expect(lower).not.toContain("data:image");
    // the entry shape has exactly the allowed fields
    const parsed = JSON.parse(raw) as HistoryEntry[];
    const allowed = new Set([
      "id", "date", "mode", "productName", "verdict", "headline", "reasons",
      "ingredients", "allergens", "chips", "lang", "saved",
    ]);
    for (const e of parsed) {
      for (const key of Object.keys(e)) {
        expect(allowed.has(key)).toBe(true);
      }
    }
  });
});

describe("history settings", () => {
  it("defaults to autoSave on", () => {
    expect(getHistorySettings().autoSave).toBe(true);
  });

  it("persists the setting", () => {
    setHistorySettings({ autoSave: false });
    expect(getHistorySettings().autoSave).toBe(false);
  });
});
