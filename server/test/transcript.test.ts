import { describe, expect, it } from "vitest";
import { normaliseTranscript, normaliseItem } from "../src/normalize.js";
import {
  validContainsStatement,
  validMayContainStatement,
} from "../src/extract.js";

describe("normaliseTranscript (Reader B text)", () => {
  it("joins words hyphenated across lines", () => {
    const result = normaliseTranscript(
      "Water, Bis-\nethylhexyl\nSulfonate, Glycerin"
    );
    expect(result.map((i) => i.name)).toEqual([
      "Aqua",
      "Bis-ethylhexyl Sulfonate",
      "Glycerin",
    ]);
  });

  it("drops headers and label text items", () => {
    const result = normaliseTranscript(
      "Active ingredient(s): Avobenzone. Inactive ingredient(s): Aqua, Glycerin. Purpose: Sunscreen. Uses: Warnings:"
    );
    const names = result.map((i) => i.name);
    expect(names).toContain("Avobenzone");
    expect(names).not.toContain("Active ingredient(s)");
    expect(names).not.toContain("Inactive ingredient(s)");
    expect(names).not.toContain("Purpose");
    expect(names).not.toContain("Sunscreen");
    expect(names).not.toContain("Uses");
    expect(names).not.toContain("Warnings");
  });

  it("strips a leading INGREDIENTS: prefix", () => {
    const result = normaliseTranscript("Ingredients: Aqua, Glycerin");
    expect(result.map((i) => i.name)).toEqual(["Aqua", "Glycerin"]);
  });

  it("strips dotted leaders", () => {
    const result = normaliseTranscript("Aqua ......... Glycerin");
    const names = result.map((i) => i.name);
    expect(names).not.toContain("Aqua .........");
  });

  it("keeps X from 'Contains 2% or less of X' and drops the phrase", () => {
    const result = normaliseTranscript("Flour, contains 2% or less of: Wheat Starch");
    const names = result.map((i) => i.name);
    expect(names.some((n) => /^wheat starch$/i.test(n))).toBe(true);
    expect(names.some((n) => /or less/i.test(n))).toBe(false);
  });

  it("handles 'contains two percent or less of' spelling", () => {
    const result = normaliseTranscript(
      "CONTAINS TWO PERCENT OR LESS OF: COCOA"
    );
    const names = result.map((i) => i.name);
    // name kept as printed (all caps), the phrase dropped
    expect(names.some((n) => /^cocoa$/i.test(n))).toBe(true);
    expect(names.some((n) => /percent|less/i.test(n))).toBe(false);
  });

  it("flattens round-bracket sub-ingredient groups without fragments", () => {
    const result = normaliseTranscript(
      "Enriched flour (wheat flour, niacin, reduced iron, thiamin mononitrate)"
    );
    const names = result.map((i) => i.name);
    expect(names).toContain("Enriched flour");
    expect(names).toContain("Wheat flour");
    expect(names).toContain("Niacin");
    // no stray fragments like "Enriched flour (wheat flour"
    expect(names.some((n) => n.includes("(") || n.includes(")"))).toBe(false);
  });

  it("flattens square-bracket groups too", () => {
    const result = normaliseTranscript("Colors [Blue 1, Red 40], Water");
    const names = result.map((i) => i.name);
    expect(names).toContain("Colors");
    expect(names).toContain("Blue 1");
    expect(names).toContain("Red 40");
  });

  it("never emits an item ending with an unclosed bracket", () => {
    const result = normaliseTranscript("Water (, Glycerin");
    for (const item of result) {
      expect(hasBalancedBrackets(item.name)).toBe(true);
    }
  });

  it("moves dough conditioner into a note, not an ingredient", () => {
    const result = normaliseTranscript("Flour, dough conditioner");
    const names = result.map((i) => i.name);
    expect(names).not.toContain("Dough conditioner");
    const flour = result.find((i) => i.name === "Flour");
    expect(flour?.note).toBe("dough conditioner");
  });
});

describe("normaliseItem edge cases", () => {
  it("drops standalone header-like items", () => {
    expect(normaliseItem("Directions")).toEqual([]);
    expect(normaliseItem("Sunscreen")).toEqual([]);
    expect(normaliseItem("Inactive ingredients:")).toEqual([]);
  });

  it("keeps '2% or less' ingredient, drops the phrase", () => {
    const items = normaliseItem("Contains 2% or less of Cocoa");
    expect(items.map((i) => i.name)).toEqual(["Cocoa"]);
  });
});

describe("label statement validation", () => {
  it("accepts Contains with an allergen list", () => {
    expect(validContainsStatement("CONTAINS: WHEAT.")).toBe("CONTAINS: WHEAT.");
    expect(validContainsStatement("Allergens: milk, soy")).toBe("Allergens: milk, soy");
    expect(validContainsStatement("Allergy advice: contains nuts")).toBe(
      "Allergy advice: contains nuts"
    );
  });

  it("rejects the 2%-or-less statement", () => {
    expect(
      validContainsStatement("CONTAINS TWO PERCENT OR LESS OF: WHEAT STARCH")
    ).toBeNull();
    expect(validContainsStatement("Contains 2% or less of cocoa")).toBeNull();
  });

  it("rejects statements without a valid prefix or with no list", () => {
    expect(validContainsStatement("Wheat and soy")).toBeNull();
    expect(validContainsStatement("Contains:")).toBeNull();
    expect(validContainsStatement(null)).toBeNull();
  });

  it("accepts May contain and facility statements", () => {
    expect(validMayContainStatement("May contain milk, eggs, soy")).toBe(
      "May contain milk, eggs, soy"
    );
    expect(
      validMayContainStatement("Processed in a facility that handles nuts")
    ).toBe("Processed in a facility that handles nuts");
  });

  it("rejects invalid may-contain forms", () => {
    expect(validMayContainStatement("Contains 2% or less of X")).toBeNull();
    expect(validMayContainStatement("Milk and eggs")).toBeNull();
    expect(validMayContainStatement(null)).toBeNull();
  });
});

function hasBalancedBrackets(name: string): boolean {
  let depth = 0;
  for (const c of name) {
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    if (depth < 0) return false;
  }
  return depth === 0;
}
