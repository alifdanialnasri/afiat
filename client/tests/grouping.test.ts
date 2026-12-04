import { describe, expect, it } from "vitest";

/**
 * Pure-logic tests for the analysis result grouping and the retake
 * gate condition.
 */

import {
  groupIngredients,
  needsRetakeGate,
  type AnalyzedIngredient,
} from "../src/types";

function ing(name: string, status: AnalyzedIngredient["status"]): AnalyzedIngredient {
  return {
    name,
    printedName: name,
    status,
    what_it_does: "",
    why_for_you: "",
    source: { type: "curated", links: [] },
  };
}

describe("groupIngredients", () => {
  it("groups avoid and caution into attention, unknown separately, ok last", () => {
    const groups = groupIngredients([
      ing("Glycerin", "ok"),
      ing("Fragrance", "caution"),
      ing("Milk", "avoid"),
      ing("Mystery X", "unknown"),
      ing("Aqua", "ok"),
    ]);
    expect(groups.attention.map((i) => i.name)).toEqual(["Milk", "Fragrance"]);
    expect(groups.unknown.map((i) => i.name)).toEqual(["Mystery X"]);
    expect(groups.fine.map((i) => i.name)).toEqual(["Glycerin", "Aqua"]);
  });

  it("sorts avoid before caution within attention", () => {
    const groups = groupIngredients([
      ing("Caution One", "caution"),
      ing("Avoid One", "avoid"),
      ing("Caution Two", "caution"),
    ]);
    expect(groups.attention.map((i) => i.status)).toEqual([
      "avoid",
      "caution",
      "caution",
    ]);
  });

  it("preserves original order within each group", () => {
    const groups = groupIngredients([
      ing("First", "ok"),
      ing("Second", "ok"),
      ing("Third", "ok"),
    ]);
    expect(groups.fine.map((i) => i.name)).toEqual(["First", "Second", "Third"]);
  });

  it("empty input yields empty groups", () => {
    const groups = groupIngredients([]);
    expect(groups.attention).toEqual([]);
    expect(groups.unknown).toEqual([]);
    expect(groups.fine).toEqual([]);
  });
});

describe("needsRetakeGate", () => {
  it("triggers when BOTH low_resolution and partial_legibility", () => {
    expect(needsRetakeGate("partial", ["low_resolution", "partial_legibility"])).toBe(true);
  });

  it("triggers on poor legibility alone", () => {
    expect(needsRetakeGate("poor", [])).toBe(true);
  });

  it("does NOT trigger on low_resolution alone with clear legibility", () => {
    expect(needsRetakeGate("clear", ["low_resolution"])).toBe(false);
  });

  it("does NOT trigger on partial_legibility alone", () => {
    expect(needsRetakeGate("partial", ["partial_legibility"])).toBe(false);
  });

  it("does NOT trigger on a clean scan", () => {
    expect(needsRetakeGate("clear", [])).toBe(false);
  });
});
