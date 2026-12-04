import { describe, expect, it } from "vitest";
import {
  detectAllergens,
  mayContainMatches,
  CHIP_TO_ALLERGENS,
} from "../src/allergens.js";
import { buildIndex, loadDomain, lookup } from "../src/kb.js";

const fdIndex = buildIndex(loadDomain("food"));
const skIndex = buildIndex(loadDomain("skincare"));

function resolve(index: ReturnType<typeof buildIndex>, name: string) {
  const m = lookup(index, name);
  return { name, entry: m?.entry };
}

describe("detectAllergens", () => {
  it("detects wheat from enriched flour and wheat starch (seed allergens)", () => {
    const r = detectAllergens({
      ingredients: [
        resolve(fdIndex, "Enriched Flour"),
        resolve(fdIndex, "Wheat Starch"),
      ],
    });
    const keys = r.detected.map((d) => d.key);
    expect(keys).toContain("wheat");
    expect(keys).toContain("gluten");
    expect(r.detected.find((d) => d.key === "wheat")?.ingredients).toContain(
      "Wheat Starch"
    );
  });

  it("detects milk from dried cream, soy from soy/soybean oil, gelatin has no allergen", () => {
    const r = detectAllergens({
      ingredients: [
        resolve(fdIndex, "Dried Cream"),
        resolve(fdIndex, "Soybean Oil"),
        resolve(fdIndex, "Soy"),
        resolve(fdIndex, "Gelatin"),
      ],
    });
    const keys = r.detected.map((d) => d.key);
    expect(keys).toContain("milk");
    expect(keys).toContain("soy");
    expect(keys).not.toContain("fish");
    expect(keys).not.toContain("milk-free");
  });

  it("detects tree nuts in skincare mode from shea butter (alias table)", () => {
    const r = detectAllergens({
      ingredients: [resolve(skIndex, "Shea Butter"), resolve(skIndex, "Coconut Oil")],
    });
    const keys = r.detected.map((d) => d.key);
    expect(keys).toContain("tree_nuts");
  });

  it("word boundaries: 'soy' does not match 'soybean-free' style noise", () => {
    const r = detectAllergens({ ingredients: [{ name: "Soylent Green Dye" }] });
    // 'soylent' contains soy but not as a word... alias 'soy' requires
    // boundaries, so this should NOT match
    expect(r.detected.map((d) => d.key)).not.toContain("soy");
  });

  it("rawText-only allergen is 'possible', not detected", () => {
    const r = detectAllergens({
      ingredients: [resolve(fdIndex, "Sugar")],
      rawText: "SUGAR, ENRICHED FLOUR, WHEAT STARCH, SALT",
    });
    expect(r.detected.map((d) => d.key)).not.toContain("wheat");
    const possible = r.possible.find((p) => p.key === "wheat");
    expect(possible).toBeDefined();
    expect(possible?.hint).toMatch(/check the label/i);
  });

  it("rawText allergen already detected is not duplicated as possible", () => {
    const r = detectAllergens({
      ingredients: [resolve(fdIndex, "Wheat Starch")],
      rawText: "WHEAT STARCH, SUGAR",
    });
    expect(r.detected.map((d) => d.key)).toContain("wheat");
    expect(r.possible.find((p) => p.key === "wheat")).toBeUndefined();
  });
});

describe("mayContainMatches", () => {
  it("may_contain statement matches milk chip -> caution", () => {
    const hits = mayContainMatches(
      "May contain milk, eggs, soy and tree nuts.",
      ["milk"]
    );
    expect(hits).toContain("milk");
    expect(hits).not.toContain("wheat");
  });

  it("tree nuts chip matches via almond mention", () => {
    const hits = mayContainMatches("May contain traces of almond.", ["tree_nuts"]);
    expect(hits).toContain("tree_nuts");
  });

  it("no statement -> no matches", () => {
    expect(mayContainMatches(null, ["milk"])).toEqual([]);
  });
});

describe("CHIP_TO_ALLERGENS", () => {
  it("wheat chip maps to wheat and gluten", () => {
    expect(CHIP_TO_ALLERGENS.wheat).toEqual(["wheat", "gluten"]);
  });
});
