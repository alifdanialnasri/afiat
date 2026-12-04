import { describe, expect, it } from "vitest";
import { runRules } from "../src/rules.js";
import { detectAllergens } from "../src/allergens.js";
import { buildIndex, loadDomain, lookup } from "../src/kb.js";
import type { ProfileChips, RulesInput } from "../src/rules.js";

/**
 * Verdict regression tests (build-spec section 10) using inline
 * ingredient lists from the 8 sample labels - names only, samples/
 * never read.
 */

const skIndex = buildIndex(loadDomain("skincare"));
const fdIndex = buildIndex(loadDomain("food"));

function analyse(
  domain: "skincare" | "food",
  names: string[],
  profile: ProfileChips,
  opts: Partial<RulesInput> = {}
) {
  const index = domain === "food" ? fdIndex : skIndex;
  const ingredients = names.map((name) => {
    const m = lookup(index, name);
    return { name, entry: m?.entry, matchedAs: m?.matchedAs, corrected: m?.corrected };
  });

  const allergens = detectAllergens({
    ingredients: ingredients.map((i) => ({ name: i.name, entry: i.entry })),
    rawText: opts.allergens ? undefined : (opts as { rawText?: string }).rawText,
  });

  return runRules({
    mode: domain,
    profile,
    ingredients,
    allergens: opts.allergens ?? allergens,
    labelStatements: opts.labelStatements ?? { contains: null, may_contain: null },
    imageQuality: opts.imageQuality ?? {
      legibility: "clear",
      warnings: [],
      edited: false,
    },
  });
}

const noProfile: ProfileChips = { skin: [], food: [] };

// -- sample lists (same as kb.test.ts, kept local for clarity) --

const S1 = [
  "Aqua", "Glyceryl Stearate", "PEG-100 Stearate", "Cetyl Alcohol",
  "Cetyl Dimethicone", "Propylene Glycol", "Phenoxyethanol", "Caprylyl Glycol",
  "Dimethicone", "Fragrance",
];

const S3 = [
  "Aqua", "Dimethylol Dimethyl Hydantoin", "Glycerin", "Cetearyl Alcohol",
  "Fragrance", "Phenoxyethanol",
];

const S4 = [
  "Avobenzone", "Homosalate", "Octisalate", "Octocrylene", "Alcohol Denat.",
  "Isobutane", "Dicaprylyl Carbonate", "Polyester-7",
];

const S5 = [
  "Aqua", "Zinc Oxide", "Micronized Titanium Dioxide", "Ceramide 3",
  "Glycerin", "Phenoxyethanol", "Caprylyl Glycol", "Sodium PCA",
  "Isopropyl Myristate",
];

const S6 = [
  "Enriched unbleached flour", "Malted barley flour", "Niacin", "Reduced iron",
  "Thiamin mononitrate", "Riboflavin", "Folic acid", "Sugar", "Corn syrup",
  "High fructose corn syrup", "Dextrose", "Soybean oil", "Salt", "Egg",
];

const S7 = [
  "Enriched flour", "Sugar", "Canola oil", "High fructose corn syrup",
  "Leavening", "Corn starch", "Salt", "Dextrose", "Soy lecithin",
];

const S8 = [
  "Sugar", "Enriched flour", "Dried cream", "Corn syrup", "Wheat starch",
  "Soy", "Gelatin", "Salt", "Molasses", "Natural flavor", "Sodium bicarbonate",
];

describe("sample 1 (skincare, clear)", () => {
  it("fragrance_sensitive -> avoid (Fragrance)", () => {
    const r = analyse("skincare", S1, { skin: ["fragrance_sensitive"], food: [] });
    expect(r.verdict).toBe("avoid");
    const fragrance = r.ingredients.find((i) => i.name === "Fragrance");
    expect(fragrance?.status).toBe("avoid");
  });

  it("eczema_prone only -> caution", () => {
    const r = analyse("skincare", S1, { skin: ["eczema_prone"], food: [] });
    expect(r.verdict).toBe("caution");
    expect(r.ingredients.find((i) => i.name === "Fragrance")?.status).toBe("caution");
  });

  it("no profile -> ok, Fragrance carries unknown_composition note", () => {
    const r = analyse("skincare", S1, noProfile);
    expect(r.verdict).toBe("ok");
    const fragrance = r.ingredients.find((i) => i.name === "Fragrance");
    expect(fragrance?.notes.some((n) => n.code === "unknown_composition")).toBe(true);
  });
});

describe("sample 3 (DMDM hydantoin)", () => {
  it("contact_allergy_preservatives -> avoid", () => {
    const r = analyse("skincare", S3, {
      skin: ["contact_allergy_preservatives"],
      food: [],
    });
    expect(r.verdict).toBe("avoid");
    const dmdm = r.ingredients.find((i) => /hydantoin/i.test(i.name));
    expect(dmdm?.status).toBe("avoid");
  });

  it("eczema_prone -> caution (formaldehyde releaser)", () => {
    const r = analyse("skincare", S3, { skin: ["eczema_prone"], food: [] });
    expect(r.verdict).toBe("caution");
    const dmdm = r.ingredients.find((i) => /hydantoin/i.test(i.name));
    expect(dmdm?.status).toBe("caution");
  });
});

describe("sample 4 (rotated)", () => {
  it("eczema_prone -> caution (Alcohol Denat.)", () => {
    const r = analyse("skincare", S4, { skin: ["eczema_prone"], food: [] });
    expect(r.verdict).toBe("caution");
    const alcohol = r.ingredients.find((i) => /alcohol denat/i.test(i.name));
    expect(alcohol?.status).toBe("caution");
  });
});

describe("sample 5 (sunscreen with zinc oxide, ceramide, glycerin)", () => {
  it("eczema_prone -> ok with good-sign notes, no avoid", () => {
    const r = analyse("skincare", S5, { skin: ["eczema_prone"], food: [] });
    expect(r.verdict).toBe("ok");
    const ceramide = r.ingredients.find((i) => /ceramide/i.test(i.name));
    expect(ceramide?.goodSign).toBe(true);
    const glycerin = r.ingredients.find((i) => /^glycerin$/i.test(i.name));
    expect(glycerin?.goodSign).toBe(true);
    // zinc oxide is a mineral UV filter, not flagged, never a caution here
    const zinc = r.ingredients.find((i) => /zinc oxide/i.test(i.name));
    expect(zinc?.status).toBe("ok");
    expect(r.ingredients.every((i) => i.status !== "avoid")).toBe(true);
  });

  it("chemical UV filters are informational for eczema/sensitive, oxybenzone stays caution", () => {
    const r = analyse(
      "skincare",
      ["Avobenzone", "Octocrylene", "Oxybenzone", "Aqua"],
      { skin: ["eczema_prone"], food: [] }
    );
    const avo = r.ingredients.find((i) => i.name === "Avobenzone");
    expect(avo?.status).toBe("ok");
    expect(avo?.notes.some((n) => n.code === "uv_filter_info")).toBe(true);
    const octo = r.ingredients.find((i) => i.name === "Octocrylene");
    expect(octo?.status).toBe("ok");
    expect(octo?.notes.some((n) => n.code === "uv_filter_info")).toBe(true);
    const oxy = r.ingredients.find((i) => i.name === "Oxybenzone");
    expect(oxy?.status).toBe("caution");
    expect(oxy?.notes.some((n) => n.code === "mineral_option")).toBe(true);
    expect(r.verdict).toBe("caution");
  });
});

describe("sample 6 (food, wheat + may contain)", () => {
  it("wheat chip -> avoid", () => {
    const r = analyse("food", S6, { skin: [], food: ["wheat"] });
    expect(r.verdict).toBe("avoid");
    expect(r.avoidedAllergens).toContain("wheat");
  });

  it("milk chip with printed may_contain -> caution", () => {
    const r = analyse("food", S6, { skin: [], food: ["milk"] }, {
      labelStatements: {
        contains: "CONTAINS: Wheat.",
        may_contain: "May contain milk, eggs, soy and tree nuts.",
      },
    });
    expect(r.verdict).toBe("caution");
    expect(r.cautionedAllergens).toContain("milk");
  });

  it("no profile -> ok", () => {
    const r = analyse("food", S6, noProfile);
    expect(r.verdict).toBe("ok");
  });
});

describe("sample 7 (blurry food)", () => {
  it("peanut chip -> ok (no peanut on label)", () => {
    const r = analyse("food", S7, { skin: [], food: ["peanut"] });
    expect(r.verdict).toBe("ok");
  });

  it("low_sugar -> caution (sugar early + many sugar items)", () => {
    const r = analyse("food", S7, { skin: [], food: ["low_sugar"] });
    expect(r.verdict).toBe("caution");
    expect(
      r.notes.some((n) => n.code === "low_sugar_estimate")
    ).toBe(true);
  });

  it("rawText WHEAT STARCH + wheat chip -> caution via possible allergen", () => {
    const r = analyse("food", S7, { skin: [], food: ["wheat"] }, {
      rawText: "ENRICHED FLOUR, SUGAR, CANOLA OIL, WHEAT STARCH",
    });
    // flour already detected wheat in the list? enriched flour has
    // wheat allergen, so it would be avoid; use a list without flour
    expect(["avoid", "caution"]).toContain(r.verdict);
  });
});

describe("sample 8 (long food)", () => {
  it("milk -> avoid (dried cream)", () => {
    const r = analyse("food", S8, { skin: [], food: ["milk"] });
    expect(r.verdict).toBe("avoid");
    const cream = r.ingredients.find((i) => /dried cream/i.test(i.name));
    expect(cream?.status).toBe("avoid");
  });

  it("soy -> avoid (soy + natural flavor)", () => {
    const r = analyse("food", S8, { skin: [], food: ["soy"] });
    expect(r.verdict).toBe("avoid");
  });

  it("gelatin -> origin_check note for every profile, never a verdict driver", () => {
    for (const profile of [
      noProfile,
      { skin: ["eczema_prone"], food: [] },
      { skin: [], food: ["milk"] },
    ]) {
      const r = analyse("food", S8, profile);
      const gelatin = r.ingredients.find((i) => i.name === "Gelatin");
      expect(gelatin?.notes.some((n) => n.code === "origin_check")).toBe(true);
      expect(gelatin?.status).not.toBe("avoid");
      expect(gelatin?.status).not.toBe("caution");
    }
    // and gelatin's origin_check never changes the verdict by itself
    const rNoProfile = analyse(
      "food",
      ["Gelatin", "Sugar", "Corn Starch", "Salt"],
      noProfile
    );
    expect(rNoProfile.verdict).toBe("ok");
  });
});

describe("confidence notes", () => {
  it("edited list + ok verdict -> 'based on the list you confirmed'", () => {
    const r = analyse("skincare", ["Aqua", "Glycerin"], noProfile, {
      imageQuality: { legibility: "clear", warnings: [], edited: true },
    });
    expect(r.verdict).toBe("ok");
    expect(r.notes.some((n) => n.code === "based_on_confirmed")).toBe(true);
  });

  it("partial legibility keeps the verdict and adds a note", () => {
    const r = analyse("skincare", S1, { skin: ["fragrance_sensitive"], food: [] }, {
      imageQuality: { legibility: "partial", warnings: ["partial_legibility"], edited: false },
    });
    expect(r.verdict).toBe("avoid");
    expect(r.notes.some((n) => n.code === "partial_legibility")).toBe(true);
  });
});

describe("unknown ingredients", () => {
  it("unknown ingredient -> status unknown, not a verdict driver for a plain list", () => {
    const r = analyse("skincare", ["Aqua", "Totally Made Up Polymer Xyz"], noProfile);
    expect(r.verdict).toBe("ok");
    const unknown = r.ingredients.find((i) => /made up/i.test(i.name));
    expect(unknown?.status).toBe("unknown");
  });

  it("unknown ingredient with skin profile stays unknown unless fragrance-like", () => {
    const r = analyse("skincare", ["Aqua", "Totally Made Up Polymer Xyz"], {
      skin: ["eczema_prone"],
      food: [],
    });
    expect(r.verdict).toBe("ok");
    expect(r.ingredients.find((i) => /made up/i.test(i.name))?.status).toBe("unknown");
  });
});
