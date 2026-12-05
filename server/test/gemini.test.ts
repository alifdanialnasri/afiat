import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Gemini is the main label reader (Reader A) with the ILMU flash model as
 * fallback. The partial-photo prompt keeps whatever could be read. The ILMU
 * client is mocked at module level - no network is touched.
 */

const calls: string[] = [];
let geminiBehaviour: "ok" | "fail" | "empty" | "notjson" = "ok";

vi.mock("../src/ilmu.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/ilmu.js")>();
  return {
    ...actual,
    callGemini: vi.fn(async () => {
      calls.push("gemini");
      if (geminiBehaviour === "fail") throw new Error("gemini down");
      if (geminiBehaviour === "empty") return "";
      if (geminiBehaviour === "notjson") return "Sorry, I cannot help with that.";
      return '{"from":"gemini"}';
    }),
    callFlash: vi.fn(async () => {
      calls.push("flash");
      return "from-flash";
    }),
    callVision: vi.fn(async () => {
      calls.push("vision");
      return "from-vision";
    }),
  };
});

import {
  makeReaders,
  runExtraction,
  READER_A_PROMPT,
  buildReadersForEnv,
} from "../src/extract.js";
import { configFromEnv, geminiConfigFromEnv } from "../src/ilmu.js";

const ilmu = configFromEnv({ ILMU_API_KEY: "ilmu-test" });
const gemini = geminiConfigFromEnv({ GEMINI_API_KEY: "gem-test" });

beforeEach(() => {
  calls.length = 0;
  geminiBehaviour = "ok";
});

describe("Reader A provider order", () => {
  it("uses Gemini first", async () => {
    const readers = makeReaders(ilmu, gemini);
    expect(await readers.readA("p", "data:image/jpeg;base64,xx")).toBe('{"from":"gemini"}');
    expect(calls).toEqual(["gemini"]);
  });

  it("falls back to ILMU flash when Gemini fails", async () => {
    geminiBehaviour = "fail";
    const readers = makeReaders(ilmu, gemini);
    expect(await readers.readA("p", "data:image/jpeg;base64,xx")).toBe("from-flash");
    expect(calls).toEqual(["gemini", "flash"]);
  });

  it("falls back when Gemini returns nothing (recitation filter)", async () => {
    geminiBehaviour = "empty";
    const readers = makeReaders(ilmu, gemini);
    expect(await readers.readA("p", "data:image/jpeg;base64,xx")).toBe("from-flash");
    expect(calls).toEqual(["gemini", "flash"]);
  });

  it("falls back when Gemini returns text that is not JSON", async () => {
    geminiBehaviour = "notjson";
    const readers = makeReaders(ilmu, gemini);
    expect(await readers.readA("p", "data:image/jpeg;base64,xx")).toBe("from-flash");
    expect(calls).toEqual(["gemini", "flash"]);
  });

  it("uses ILMU flash when no Gemini key is configured", async () => {
    const readers = makeReaders(ilmu, geminiConfigFromEnv({}));
    expect(await readers.readA("p")).toBe("from-flash");
    expect(calls).toEqual(["flash"]);
  });

  it("Reader B stays on the ILMU vision model", async () => {
    const readers = makeReaders(ilmu, gemini);
    expect(await readers.readB("p", "data:image/jpeg;base64,xx")).toBe("from-vision");
    expect(calls).toEqual(["vision"]);
  });

  it("a reader is available with only a Gemini key", () => {
    expect(buildReadersForEnv({ GEMINI_API_KEY: "g" }).hasReader).toBe(true);
    expect(buildReadersForEnv({ ILMU_API_KEY: "i" }).hasReader).toBe(true);
    expect(buildReadersForEnv({}).hasReader).toBe(false);
  });
});

describe("partial photos keep what can be read", () => {
  const readers = (a: string) => ({
    readA: async () => a,
    readB: async () => {
      throw new Error("no B");
    },
  });
  const photo = { imageDataUrl: "data:image/jpeg;base64,xx" };

  it("the prompt asks for a partial capture and a cut_off flag", () => {
    expect(READER_A_PROMPT).toContain("cut_off");
    expect(READER_A_PROMPT).toMatch(/PART of the ingredient list/);
    expect(READER_A_PROMPT).toMatch(/Do NOT return\s+an empty list/);
  });

  it("legibility poor with ingredients is kept as partial, not emptied", async () => {
    const out = await runExtraction(
      photo,
      readers(
        JSON.stringify({
          product_type: "skincare",
          legibility: "poor",
          ingredients: ["Aqua", "Glycerin", "Niacinamide"],
          contains_statement: null,
          may_contain_statement: null,
          unreadable: "right side cut off",
        })
      )
    );
    expect(out.ingredients.map((i) => i.name)).toEqual(["Aqua", "Glycerin", "Niacinamide"]);
    expect(out.legibility).toBe("partial");
    expect(out.warnings).toContain("partial_legibility");
  });

  it("cut_off adds the list_incomplete warning", async () => {
    const out = await runExtraction(
      photo,
      readers(
        JSON.stringify({
          product_type: "skincare",
          legibility: "partial",
          cut_off: true,
          ingredients: ["Aqua", "Glycerin"],
          contains_statement: null,
          may_contain_statement: null,
          unreadable: "list continues below the frame",
        })
      )
    );
    expect(out.ingredients).toHaveLength(2);
    expect(out.warnings).toContain("list_incomplete");
  });

  it("nothing readable still returns an empty list and the message", async () => {
    const out = await runExtraction(
      photo,
      readers(
        JSON.stringify({
          product_type: "unknown",
          legibility: "poor",
          ingredients: [],
          contains_statement: null,
          may_contain_statement: null,
          unreadable: "everything",
        })
      )
    );
    expect(out.ingredients).toEqual([]);
    expect(out.message).toBeTruthy();
  });
});
