import { describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  writeAnalysis,
  fallbackWriter,
  validateWriterOutput,
  bmOutputHasBadTerms,
} from "../src/writer.js";
import { getUnknownCards, setCacheDir } from "../src/cards.js";
import { runRules } from "../src/rules.js";
import { detectAllergens } from "../src/allergens.js";
import { buildIndex, loadDomain, lookup } from "../src/kb.js";

// isolate the card cache per test run
const tempCache = mkdtempSync(path.join(tmpdir(), "afiat-cards-"));
setCacheDir(tempCache);
process.on("exit", () => rmSync(tempCache, { recursive: true, force: true }));

/**
 * Writer and card tests with a mocked ILMU client - no network.
 */

const skIndex = buildIndex(loadDomain("skincare"));

function rulesFor(names: string[], profile: { skin: string[]; food: string[] }) {
  const ingredients = names.map((name) => {
    const m = lookup(skIndex, name);
    return { name, entry: m?.entry };
  });
  const allergens = detectAllergens({
    ingredients: ingredients.map((i) => ({ name: i.name, entry: i.entry })),
  });
  return runRules({
    mode: "skincare",
    profile,
    ingredients,
    allergens,
    labelStatements: { contains: null, may_contain: null },
    imageQuality: { legibility: "clear", warnings: [], edited: false },
  });
}

const AI_CONFIG = { apiKey: "test", flashModel: "test-model" };

const S1 = [
  "Aqua", "Glyceryl Stearate", "Cetyl Alcohol", "Phenoxyethanol", "Fragrance",
];

describe("validateWriterOutput", () => {
  it("accepts a valid response", () => {
    const valid = validateWriterOutput({
      headline: "Use caution",
      reasons: ["Fragrance may bother your skin"],
      why_for_you: { Fragrance: "May hide triggers." },
      if_you_still_buy: ["Patch test first."],
      tips: ["Stop if it stings."],
    });
    expect(valid?.headline).toBe("Use caution");
  });

  it("rejects banned words (cure, guaranteed, 100% safe, mg doses)", () => {
    for (const banned of [
      { headline: "This will cure your eczema" },
      { headline: "Guaranteed safe" },
      { headline: "100% safe for you" },
      { headline: "Take 500 mg daily" },
    ]) {
      expect(
        validateWriterOutput({
          ...banned,
          reasons: [],
          if_you_still_buy: [],
          tips: [],
        })
      ).toBeNull();
    }
  });

  it("rejects a missing headline or wrong types", () => {
    expect(validateWriterOutput({ reasons: [] })).toBeNull();
    expect(validateWriterOutput({ headline: "x", tips: "not a list" })).toBeNull();
    expect(validateWriterOutput(null)).toBeNull();
  });
});

describe("writeAnalysis fallback", () => {
  it("uses the deterministic fallback when the AI call fails", async () => {
    const failing = async () => {
      throw new Error("network down");
    };
    const rules = rulesFor(S1, { skin: ["eczema_prone"], food: [] });
    const result = await writeAnalysis(
      { lang: "en", mode: "skincare", verdict: "caution", rules, allergenLines: [] },
      AI_CONFIG,
      failing as unknown as Parameters<typeof writeAnalysis>[2]
    );
    expect(result.usedFallback).toBe(true);
    expect(result.headline).toBe("Use caution");
    expect(result.ifYouStillBuy.some((s) => /patch test/i.test(s))).toBe(true);
  });

  it("falls back when the AI returns a banned phrase", async () => {
    const rules = rulesFor(S1, { skin: ["eczema_prone"], food: [] });
    const result = await writeAnalysis(
      { lang: "en", mode: "skincare", verdict: "caution", rules, allergenLines: [] },
      AI_CONFIG,
      (async () =>
        JSON.stringify({
          headline: "This product will cure eczema",
          reasons: [],
          if_you_still_buy: [],
          tips: [],
        })) as unknown as Parameters<typeof writeAnalysis>[2]
    );
    expect(result.usedFallback).toBe(true);
    expect(result.headline).toBe("Use caution");
  });

  it("uses the AI output when valid", async () => {
    const rules = rulesFor(S1, { skin: ["eczema_prone"], food: [] });
    const result = await writeAnalysis(
      { lang: "en", mode: "skincare", verdict: "caution", rules, allergenLines: [] },
      AI_CONFIG,
      (async () =>
        JSON.stringify({
          headline: "Fine for most people",
          reasons: ["Fragrance can bother eczema"],
          why_for_you: { Fragrance: "May hide triggers." },
          if_you_still_buy: ["Patch test on the inner forearm for 48 hours."],
          tips: ["Moisturise after."],
        })) as unknown as Parameters<typeof writeAnalysis>[2]
    );
    expect(result.usedFallback).toBe(false);
    expect(result.headline).toBe("Fine for most people");
  });

  it("A2: falls back when the headline mentions an unselected allergen", async () => {
    const rules = rulesFor(S1, { skin: [], food: [] });
    const result = await writeAnalysis(
      {
        lang: "en",
        mode: "food",
        verdict: "caution",
        rules,
        allergenLines: [],
        // wheat detected on the label but the user has no wheat chip
        informationalAllergens: ["wheat"],
      },
      AI_CONFIG,
      (async () =>
        JSON.stringify({
          headline: "Contains wheat - be careful",
          reasons: [],
          if_you_still_buy: [],
          tips: [],
        })) as unknown as Parameters<typeof writeAnalysis>[2]
    );
    expect(result.usedFallback).toBe(true);
  });

  it("A2: a headline without unselected allergens passes", async () => {
    const rules = rulesFor(S1, { skin: [], food: [] });
    const result = await writeAnalysis(
      {
        lang: "en",
        mode: "food",
        verdict: "caution",
        rules,
        allergenLines: [],
        informationalAllergens: ["wheat"],
      },
      AI_CONFIG,
      (async () =>
        JSON.stringify({
          headline: "Sugar is listed early",
          reasons: ["Sugar appears in the first three ingredients"],
          if_you_still_buy: [],
          tips: [],
        })) as unknown as Parameters<typeof writeAnalysis>[2]
    );
    expect(result.usedFallback).toBe(false);
  });

  it("BM fallback is natural Malay", async () => {
    const rules = rulesFor(S1, { skin: ["eczema_prone"], food: [] });
    const result = await writeAnalysis(
      { lang: "ms", mode: "skincare", verdict: "avoid", rules, allergenLines: [] },
      AI_CONFIG,
      (async () => {
        throw new Error("down");
      }) as unknown as Parameters<typeof writeAnalysis>[2]
    );
    expect(result.headline).toBe("Lebih baik dielak");
  });

  it("BM glossary: falls back when the AI writes 'pengekang'", async () => {
    const rules = rulesFor(S1, { skin: ["eczema_prone"], food: [] });
    const result = await writeAnalysis(
      { lang: "ms", mode: "skincare", verdict: "caution", rules, allergenLines: [] },
      AI_CONFIG,
      (async () =>
        JSON.stringify({
          headline: "Produk ini mengandungi bahan pengekang",
          reasons: ["Bahan pengekang boleh merengsakan kulit"],
          if_you_still_buy: ["Buat ujian tampalan dahulu."],
          tips: ["Berhenti jika gatal."],
        })) as unknown as Parameters<typeof writeAnalysis>[2]
    );
    expect(result.usedFallback).toBe(true);
    // the deterministic fallback never uses the bad term
    expect(JSON.stringify(result)).not.toMatch(/pengekang/i);
  });

  it("BM glossary: falls back when the AI writes 'pengawat'", async () => {
    const rules = rulesFor(S1, { skin: [], food: [] });
    const result = await writeAnalysis(
      { lang: "ms", mode: "skincare", verdict: "ok", rules, allergenLines: [] },
      AI_CONFIG,
      (async () =>
        JSON.stringify({
          headline: "Mengandungi pengawat",
          reasons: [],
          if_you_still_buy: [],
          tips: [],
        })) as unknown as Parameters<typeof writeAnalysis>[2]
    );
    expect(result.usedFallback).toBe(true);
  });

  it("BM glossary: correct term 'pengawet' passes", async () => {
    const rules = rulesFor(S1, { skin: [], food: [] });
    const result = await writeAnalysis(
      { lang: "ms", mode: "skincare", verdict: "caution", rules, allergenLines: [] },
      AI_CONFIG,
      (async () =>
        JSON.stringify({
          headline: "Mengandungi pengawet yang mungkin merengsakan",
          reasons: ["Pengawet ini boleh mengganggu kulit sensitif"],
          if_you_still_buy: ["Buat ujian tampalan pada lengan dalaman."],
          tips: ["Berhenti jika kulit terasa gatal."],
        })) as unknown as Parameters<typeof writeAnalysis>[2]
    );
    expect(result.usedFallback).toBe(false);
  });
});

describe("bmOutputHasBadTerms", () => {
  const output = (text: string) => ({
    headline: text,
    reasons: [],
    whyForYou: {},
    ifYouStillBuy: [],
    tips: [],
  });

  it("detects pengekang and pengawat in BM output", () => {
    expect(bmOutputHasBadTerms(output("bahan pengekang"), "ms")).toBe(true);
    expect(bmOutputHasBadTerms(output("mengandungi pengawat"), "ms")).toBe(true);
  });

  it("passes on the correct term", () => {
    expect(bmOutputHasBadTerms(output("mengandungi pengawet"), "ms")).toBe(false);
  });

  it("does not apply to EN output", () => {
    expect(bmOutputHasBadTerms(output("pengekang"), "en")).toBe(false);
  });
});

describe("fallbackWriter", () => {
  it("reasons come from rule reasons of flagged ingredients", () => {
    const rules = rulesFor(S1, { skin: ["fragrance_sensitive"], food: [] });
    const out = fallbackWriter({
      lang: "en",
      mode: "skincare",
      verdict: "avoid",
      rules,
      allergenLines: [],
    });
    expect(out.reasons.join(" ")).toMatch(/fragrance/i);
  });
});

describe("getUnknownCards", () => {
  it("returns valid cards and caches them", async () => {
    const call = vi.fn(async (_cfg: unknown, prompt: string) => {
      expect(prompt).toContain("Totally Made Up Polymer Xyz");
      return JSON.stringify({
        cards: [
          {
            name: "Totally Made Up Polymer Xyz",
            plain_en: "A synthetic film former.",
            plain_ms: "Pembentuk filem sintetik.",
            tags: ["film_former"],
            uncertainty: "not a real ingredient, test fixture",
          },
        ],
      });
    });

    const r1 = await getUnknownCards(["Totally Made Up Polymer Xyz"], AI_CONFIG, call);
    expect(r1.cards.size).toBe(1);
    const card = r1.cards.get("Totally Made Up Polymer Xyz");
    expect(card?.tags).toEqual(["film_former"]);

    // second call must be served from cache: no new network call
    const r2 = await getUnknownCards(["Totally Made Up Polymer Xyz"], AI_CONFIG, call);
    expect(r2.cards.size).toBe(1);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("rejects cards with tags outside the vocabulary", async () => {
    const r = await getUnknownCards(
      ["Weird Stuff Nine"],
      AI_CONFIG,
      (async () =>
        JSON.stringify({
          cards: [
            {
              name: "Weird Stuff Nine",
              plain_en: "??",
              plain_ms: "??",
              tags: ["made_up_tag"],
              uncertainty: "",
            },
          ],
        })) as unknown as Parameters<typeof getUnknownCards>[2]
    );
    expect(r.cards.size).toBe(0);
    expect(r.failed).toContain("Weird Stuff Nine");
  });

  it("AI failure degrades to failed names, no throw", async () => {
    const r = await getUnknownCards(
      ["Mystery One", "Mystery Two"],
      AI_CONFIG,
      (async () => {
        throw new Error("down");
      }) as unknown as Parameters<typeof getUnknownCards>[2]
    );
    expect(r.cards.size).toBe(0);
    expect(r.failed).toEqual(["Mystery One", "Mystery Two"]);
  });
});
