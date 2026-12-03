import { describe, expect, it } from "vitest";
import {
  safeParseJson,
  splitIngredientList,
  normaliseItem,
  dedupeAndAlias,
  normaliseList,
} from "../src/normalize.js";

describe("splitIngredientList", () => {
  it("splits top-level commas", () => {
    expect(splitIngredientList("Water, Glycerin, Fragrance")).toEqual([
      "Water",
      "Glycerin",
      "Fragrance",
    ]);
  });

  it("keeps commas inside brackets together", () => {
    expect(splitIngredientList("Colors (Blue 1, Red 40), Water")).toEqual([
      "Colors (Blue 1, Red 40)",
      "Water",
    ]);
  });

  it("splits (and) groups", () => {
    expect(splitIngredientList("Shea Butter (and) Coconut Oil")).toEqual([
      "Shea Butter",
      "Coconut Oil",
    ]);
  });

  it("keeps (and) inside brackets", () => {
    expect(splitIngredientList("Blends (A and B), Water")).toEqual([
      "Blends (A and B)",
      "Water",
    ]);
  });

  it("normalises whitespace and ignores empty parts", () => {
    expect(splitIngredientList("  Water , , Glycerin  ")).toEqual([
      "Water",
      "Glycerin",
    ]);
  });
});

describe("normaliseItem", () => {
  it("trims trailing periods and bullets", () => {
    expect(normaliseItem("Glycerin.")[0]?.name).toBe("Glycerin");
    expect(normaliseItem("• Water")[0]?.name).toBe("Water");
  });

  it("drops stray 'and' and 'with'", () => {
    expect(normaliseItem("and")).toEqual([]);
    expect(normaliseItem("with")).toEqual([]);
  });

  it("drops 'contains 2% or less of' phrasing", () => {
    expect(normaliseItem("Contains 2% or less of")).toEqual([]);
    expect(normaliseItem("contains 2% or less of")).toEqual([]);
  });

  it("strips a leading 'and' after a comma split", () => {
    const items = normaliseItem("and Fragrance");
    expect(items.map((i) => i.name)).toEqual(["Fragrance"]);
  });

  it("flattens bracketed sub-ingredient groups", () => {
    const items = normaliseItem("Colors (Blue 1, Red 40)");
    expect(items.map((i) => i.name)).toEqual(["Colors", "Blue 1", "Red 40"]);
  });

  it("keeps a non-group bracket as a note", () => {
    const items = normaliseItem("Lecithin (Soy)");
    expect(items).toEqual([{ name: "Lecithin", note: "Soy" }]);
  });

  it("moves trailing qualifiers into a note", () => {
    const items = normaliseItem("Cocoa processed with alkali");
    expect(items).toEqual([{ name: "Cocoa", note: "processed with alkali" }]);
  });

  it("drops standalone qualifier items", () => {
    expect(normaliseItem("for freshness")).toEqual([]);
    expect(normaliseItem("(color added)")).toEqual([]);
  });

  it("leaves typos as-is (fuzzy fix is Step 3)", () => {
    expect(normaliseItem("Cetostearly alcohol")).toEqual([
      { name: "Cetostearly alcohol" },
    ]);
  });

  it("title-cases but keeps E-numbers and acronyms", () => {
    expect(normaliseItem("cetyl alcohol")[0]?.name).toBe("Cetyl alcohol");
    expect(normaliseItem("E120")[0]?.name).toBe("E120");
    expect(normaliseItem("BHT")[0]?.name).toBe("BHT");
  });
});

describe("dedupeAndAlias", () => {
  it("dedupes case-insensitively keeping the first", () => {
    const items = [
      { name: "Niacinamide" },
      { name: "niacinamide" },
      { name: "NIACINAMIDE" },
    ];
    expect(dedupeAndAlias(items)).toEqual([{ name: "Niacinamide" }]);
  });

  it("dedupes duplicate vitamins ignoring punctuation", () => {
    const items = [
      { name: "Vitamin E" },
      { name: "Vitamin  E" },
      { name: "vitamin e" },
    ];
    expect(dedupeAndAlias(items)).toEqual([{ name: "Vitamin E" }]);
  });

  it("merges Aqua / Water / D.M. Water into Aqua", () => {
    const items = [
      { name: "Water" },
      { name: "Aqua" },
      { name: "D.M. Water" },
    ];
    expect(dedupeAndAlias(items)).toEqual([{ name: "Aqua" }]);
  });

  it("merges notes into the kept first item", () => {
    const items = [
      { name: "Lecithin" },
      { name: "Lecithin", note: "Soy" },
    ];
    expect(dedupeAndAlias(items)).toEqual([
      { name: "Lecithin", note: "Soy" },
    ]);
  });
});

describe("safeParseJson", () => {
  it("parses plain JSON", () => {
    expect(safeParseJson('{"a":1}')).toEqual({ a: 1 });
  });

  it("parses fenced JSON", () => {
    expect(safeParseJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it("strips BOM and trailing prose", () => {
    expect(safeParseJson('﻿{"a":1} hope this helps')).toEqual({ a: 1 });
  });

  it("converts smart quotes", () => {
    expect(safeParseJson("{\u201Ca\u201D:1}")).toEqual({ a: 1 });
  });

  it("returns null on garbage", () => {
    expect(safeParseJson("not json at all")).toBeNull();
  });
});

describe("normaliseList (end to end)", () => {
  it("typical skincare list", () => {
    const result = normaliseList(
      "Aqua, Glycerin, Cetyl Alcohol, Phenoxyethanol, and Fragrance"
    );
    expect(result.map((i) => i.name)).toEqual([
      "Aqua",
      "Glycerin",
      "Cetyl Alcohol",
      "Phenoxyethanol",
      "Fragrance",
    ]);
  });

  it("combines (and) split with dedupe", () => {
    const result = normaliseList(
      "Water, Shea Butter (and) Coconut Oil, water"
    );
    expect(result.map((i) => i.name)).toEqual([
      "Aqua",
      "Shea Butter",
      "Coconut Oil",
    ]);
  });
});
