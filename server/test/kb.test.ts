import { describe, expect, it } from "vitest";
import {
  loadDomain,
  buildIndex,
  lookup,
  normaliseName,
  levenshtein,
  domainForMode,
} from "../src/kb.js";

/**
 * Knowledge base tests: seed integrity (schema, ids, aliases), lookup
 * order (exact/alias/fuzzy), and resolution of every ingredient from
 * the 8 sample labels (build-spec section 10, names written inline -
 * samples/ never read).
 */

const skincare = loadDomain("skincare");
const food = loadDomain("food");
const skIndex = buildIndex(skincare);
const fdIndex = buildIndex(food);

describe("seed integrity", () => {
  it("every entry has id, tags, plain_en, plain_ms", () => {
    for (const entries of [skincare, food]) {
      for (const e of entries) {
        expect(e.id, `${e.name} id`).toBeTruthy();
        expect(Array.isArray(e.tags), `${e.name} tags`).toBe(true);
        expect(e.plain_en.length, `${e.name} plain_en`).toBeGreaterThan(0);
        expect(e.plain_ms.length, `${e.name} plain_ms`).toBeGreaterThan(0);
      }
    }
  });

  it("no duplicate ids within a domain", () => {
    for (const entries of [skincare, food]) {
      const ids = entries.map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("no alias clashes within a domain", () => {
    for (const index of [skIndex, fdIndex]) {
      // the same normalised key must not map to two different entries
      const keyToEntry = new Map<string, string>();
      const check = (key: string, entryId: string) => {
        const existing = keyToEntry.get(key);
        if (existing !== undefined && existing !== entryId) {
          throw new Error(`alias clash on "${key}": ${existing} vs ${entryId}`);
        }
        keyToEntry.set(key, entryId);
      };
      for (const e of index.entries) {
        check(normaliseName(e.name), e.id);
        for (const a of e.aliases) check(normaliseName(a), e.id);
      }
      expect(keyToEntry.size).toBeGreaterThan(0);
    }
  });
});

describe("normaliseName", () => {
  it("is case, punctuation and accent insensitive", () => {
    expect(normaliseName("Aqua")).toBe(normaliseName("aqua"));
    expect(normaliseName("C13-14 Isoparaffin")).toBe(
      normaliseName("c1314isoparaffin")
    );
    expect(normaliseName("Café")).toBe(normaliseName("cafe"));
  });
});

describe("lookup", () => {
  it("exact match on name", () => {
    const m = lookup(skIndex, "Cetyl Alcohol");
    expect(m?.entry.id).toBe("cetyl_alcohol");
    expect(m?.matchedAs).toBe("exact");
    expect(m?.corrected).toBe(false);
  });

  it("alias match: Aqua -> water entry", () => {
    const m = lookup(skIndex, "Aqua");
    expect(m?.entry.id).toBe("water");
    expect(m?.matchedAs).toBe("alias");
  });

  it("resolves 'Cetostearly Alcohol' to Cetearyl Alcohol (seed alias)", () => {
    const m = lookup(skIndex, "Cetostearly Alcohol");
    expect(m?.entry.id).toBe("cetearyl_alcohol");
    expect(m?.corrected).toBe(false);
    expect(m?.matchedAs).toBe("alias");
  });

  it("fuzzy corrects 'C13-14 Isoparaffine' to C13-14 Isoparaffin", () => {
    const m = lookup(skIndex, "C13-14 Isoparaffine");
    expect(m?.entry.id).toBe("c13_14_isoparaffin");
    expect(m?.corrected).toBe(true);
    expect(m?.matchedAs).toBe("fuzzy");
  });

  it("returns null for nonsense", () => {
    expect(lookup(skIndex, "Xyzzyplughstuff")).toBeNull();
  });

  it("food domain uses name field", () => {
    const m = lookup(fdIndex, "Enriched Flour");
    expect(m?.entry.id).toBe("enriched_flour");
  });
});

describe("levenshtein", () => {
  it("computes distances", () => {
    expect(levenshtein("abc", "abc")).toBe(0);
    expect(levenshtein("isoparaffine", "isoparaffin")).toBe(1);
    expect(levenshtein("kitten", "sitting")).toBe(3);
  });
});

describe("domainForMode", () => {
  it("maps modes", () => {
    expect(domainForMode("food")).toBe("food");
    expect(domainForMode("skincare")).toBe("skincare");
    expect(domainForMode("bodycare")).toBe("skincare");
    expect(domainForMode("unknown")).toBe("skincare");
  });
});

/**
 * Sample-label ingredient lists, written inline from build-spec
 * section 10 (names as they appear on the labels / in extraction).
 */
const SAMPLE_1 = [
  "Aqua", "Glyceryl Stearate", "PEG-100 Stearate", "Cetyl Alcohol",
  "Cetyl Dimethicone", "Propylene Glycol", "Phenoxyethanol", "Caprylyl Glycol",
  "Dimethicone", "Fragrance",
];

const SAMPLE_2 = ["Aqua", "Glycerin", "Trideceth-6", "Stearic Acid"];

const SAMPLE_3 = [
  "Aqua", "Dimethylol Dimethyl Hydantoin", "Glycerin", "Cetearyl Alcohol",
  "Fragrance", "Phenoxyethanol",
];

const SAMPLE_4 = [
  "Avobenzone", "Homosalate", "Octisalate", "Octocrylene", "Alcohol Denat.",
  "Isobutane", "Dicaprylyl Carbonate", "Polyester-7",
];

const SAMPLE_5 = [
  "Aqua", "Ethylhexyl Methoxycinnamate", "Butyl Methoxydibenzoylmethane",
  "Phospholipids", "1,3-Butylene Glycol", "Phenoxyethanol", "Polyacrylamide",
  "C13-14 Isoparaffin", "Laureth-7", "Zinc Oxide", "Micronized Titanium Dioxide",
  "Potassium Cetyl Phosphate", "Sodium Acrylates Copolymer", "Lecithin",
  "Phenoxyethanol", "Ethylhexylglycerin", "Glycerine", "Sodium PCA",
  "Isopropyl Myristate", "Ceramide 3",
];

const SAMPLE_6 = [
  "Enriched unbleached flour", "Wheat flour", "Malted barley flour",
  "Ascorbic acid", "Niacin", "Reduced iron",
  "Thiamin mononitrate", "Riboflavin", "Folic acid", "Sugar", "Corn syrup",
  "High fructose corn syrup", "Dextrose", "Soybean oil", "Salt", "Egg",
];

const SAMPLE_7 = [
  "Enriched flour", "Sugar", "Canola oil", "High fructose corn syrup",
  "Leavening", "Corn starch", "Salt", "Dextrose", "Soy lecithin",
];

const SAMPLE_8 = [
  "Sugar", "Enriched flour", "Dried cream", "Corn syrup", "Wheat starch",
  "Soy", "Gelatin", "Salt", "Molasses", "Natural flavor", "Sodium bicarbonate",
];

const SAMPLES: [string, string[], ReturnType<typeof buildIndex>][] = [
  ["sample 1 (skincare, clear)", SAMPLE_1, skIndex],
  ["sample 2 (tiny tube)", SAMPLE_2, skIndex],
  ["sample 3 (DMDM hydantoin)", SAMPLE_3, skIndex],
  ["sample 4 (rotated, Alcohol Denat.)", SAMPLE_4, skIndex],
  ["sample 5 ((and) groups)", SAMPLE_5, skIndex],
  ["sample 6 (food, wheat)", SAMPLE_6, fdIndex],
  ["sample 7 (blurry food)", SAMPLE_7, fdIndex],
  ["sample 8 (long food)", SAMPLE_8, fdIndex],
];

describe("sample label ingredients resolve in the KB", () => {
  for (const [label, ingredients, index] of SAMPLES) {
    it(`${label}: every ingredient resolves (exact, alias or fuzzy)`, () => {
      const unresolved: string[] = [];
      for (const name of ingredients) {
        const m = lookup(index, name);
        if (!m) unresolved.push(name);
      }
      // unknown_composition items like Fragrance and Natural flavor
      // still resolve to entries; anything unresolved is a KB gap
      expect(unresolved).toEqual([]);
    });
  }
});
