import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

/**
 * /api/extract and /api/extract-text route tests. The ILMU client is
 * mocked at module level - no network is ever touched.
 */

const readerAJason = (opts: {
  ingredients?: string[];
  legibility?: string;
  contains?: string | null;
}) =>
  JSON.stringify({
    product_type: "skincare",
    legibility: opts.legibility ?? "clear",
    ingredients: opts.ingredients ?? ["Water", "Glycerin", "Fragrance"],
    contains_statement: opts.contains ?? null,
    may_contain_statement: null,
    unreadable: null,
  });

const readerBText = (list: string[]) => list.join(", ");

type MockState = {
  a: { resolve?: string; reject?: Error } | null;
  b: { resolve?: string; reject?: Error } | null;
  callsA: string[];
  callsB: string[];
};

let mockState: MockState;

vi.mock("../src/ilmu.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/ilmu.js")>();
  return {
    ...actual,
    callFlash: vi.fn(async (_config: unknown, prompt: string) => {
      mockState.callsA.push(prompt);
      if (mockState.a?.reject) throw mockState.a.reject;
      return mockState.a?.resolve ?? readerAJason({});
    }),
    callVision: vi.fn(async (_config: unknown, prompt: string) => {
      mockState.callsB.push(prompt);
      if (mockState.b?.reject) throw mockState.b.reject;
      return mockState.b?.resolve ?? readerBText(["Water", "Glycerin"]);
    }),
  };
});

const { createApp } = await import("../src/app.js");

const IMAGE = "data:image/jpeg;base64,AAAA";
const ENV = { ILMU_API_KEY: "test-key" };

beforeEach(() => {
  mockState = { a: null, b: null, callsA: [], callsB: [] };
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/health", () => {
  it("still returns ok without a key", async () => {
    const res = await request(createApp({})).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

describe("POST /api/extract", () => {
  it("both readers ok: normalised, reconciled result", async () => {
    mockState.a = { resolve: readerAJason({}) };
    mockState.b = { resolve: readerBText(["Water", "Glycerin", "Fragrance"]) };

    const res = await request(createApp(ENV))
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en", imageMeta: { width: 1200, height: 1600 } });

    expect(res.status).toBe(200);
    expect(res.body.mode).toBe("skincare");
    expect(res.body.legibility).toBe("clear");
    expect(res.body.ingredients.map((i: { name: string }) => i.name)).toEqual([
      "Aqua",
      "Glycerin",
      "Fragrance",
    ]);
    expect(res.body.warnings).toEqual([]);
    expect(res.body.label_statements).toEqual({
      contains: null,
      may_contain: null,
    });
    // Reader B's cleaned transcription passes through as raw_text
    expect(res.body.raw_text).toBe("Water, Glycerin, Fragrance");
  });

  it("flags items only Reader B read, and passes statements verbatim", async () => {
    mockState.a = {
      resolve: readerAJason({
        ingredients: ["Water", "Glycerin", "Dimethicone"],
        contains: "CONTAINS: WHEAT.",
      }),
    };
    mockState.b = { resolve: readerBText(["Water", "Glycerin"]) };

    const res = await request(createApp(ENV))
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en", imageMeta: { width: 800, height: 800 } });

    expect(res.status).toBe(200);
    const dimethicone = res.body.ingredients.find(
      (i: { name: string }) => i.name === "Dimethicone"
    );
    expect(dimethicone.flags).toEqual(["check"]);
    expect(res.body.label_statements.contains).toBe("CONTAINS: WHEAT.");
    // 2/3 overlap = 67% >= 60%, no readers_disagree
    expect(res.body.warnings).not.toContain("readers_disagree");
  });

  it("never appends B-only items to the final list", async () => {
    mockState.a = {
      resolve: readerAJason({ ingredients: ["Water", "Glycerin"] }),
    };
    mockState.b = {
      resolve: readerBText(["Water", "Glycerin", "SecretBOnlyItem"]),
    };

    const res = await request(createApp(ENV))
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en", imageMeta: { width: 800, height: 800 } });

    expect(res.status).toBe(200);
    const names = res.body.ingredients.map((i: { name: string }) => i.name);
    expect(names).toEqual(["Aqua", "Glycerin"]);
    expect(names).not.toContain("SecretBOnlyItem");
  });

  it("text mode: NO check flags - the user supplied the text, nothing to cross-check", async () => {
    mockState.a = {
      resolve: readerAJason({ ingredients: ["Water", "Glycerin", "Fragrance"] }),
    };
    mockState.b = null;

    const res = await request(createApp(ENV))
      .post("/api/extract-text")
      .send({ text: "Water, Glycerin, Fragrance", lang: "en" });

    expect(res.status).toBe(200);
    for (const item of res.body.ingredients) {
      expect(item.flags ?? []).toEqual([]);
    }
    // and no readers_disagree warning in single-reader text mode
    expect(res.body.warnings).not.toContain("readers_disagree");
  });

  it("rejects 2%-or-less text as a contains statement", async () => {
    mockState.a = {
      resolve: readerAJason({
        ingredients: ["Wheat Starch"],
        contains: "CONTAINS TWO PERCENT OR LESS OF: WHEAT STARCH",
      }),
    };
    mockState.b = { resolve: readerBText(["Wheat Starch"]) };

    const res = await request(createApp(ENV))
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en", imageMeta: { width: 800, height: 800 } });

    expect(res.status).toBe(200);
    expect(res.body.label_statements.contains).toBeNull();
    // the ingredient itself stays in the list
    expect(
      res.body.ingredients.some((i: { name: string }) => /wheat starch/i.test(i.name))
    ).toBe(true);
  });

  it("adds readers_disagree when overlap is under 60%", async () => {
    mockState.a = { resolve: readerAJason({ ingredients: ["Water", "Glycerin", "Niacinamide"] }) };
    mockState.b = { resolve: readerBText(["Glycerin"]) };

    const res = await request(createApp(ENV))
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en", imageMeta: { width: 1000, height: 1000 } });

    expect(res.status).toBe(200);
    expect(res.body.warnings).toContain("readers_disagree");
  });

  it("one reader fails: continues with the other and warns", async () => {
    mockState.a = { resolve: readerAJason({}) };
    mockState.b = { reject: new Error("vision down") };

    const res = await request(createApp(ENV))
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en", imageMeta: { width: 1000, height: 1000 } });

    expect(res.status).toBe(200);
    expect(res.body.warnings).toContain("reader_b_unavailable");
    expect(res.body.ingredients.length).toBeGreaterThan(0);
  });

  it("Reader A fails, B alone: deterministic split, partial legibility", async () => {
    mockState.a = { reject: new Error("flash down") };
    mockState.b = { resolve: readerBText(["Water", "Glycerin", "Tocopherol"]) };

    const res = await request(createApp(ENV))
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en", imageMeta: { width: 1000, height: 1000 } });

    expect(res.status).toBe(200);
    expect(res.body.legibility).toBe("partial");
    expect(res.body.warnings).toContain("reader_a_unavailable");
    expect(res.body.warnings).toContain("partial_legibility");
    expect(res.body.ingredients.map((i: { name: string }) => i.name)).toEqual([
      "Aqua",
      "Glycerin",
      "Tocopherol",
    ]);
  });

  it("both readers fail: friendly 502 error", async () => {
    mockState.a = { reject: new Error("a down") };
    mockState.b = { reject: new Error("b down") };

    const res = await request(createApp(ENV))
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en", imageMeta: { width: 1000, height: 1000 } });

    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/try again|paste/i);
  });

  it("poor legibility: empty list with a clear message, no invented items", async () => {
    mockState.a = { resolve: readerAJason({ ingredients: [], legibility: "poor" }) };
    mockState.b = { resolve: readerBText(["Water"]) };

    const res = await request(createApp(ENV))
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en", imageMeta: { width: 1000, height: 1000 } });

    expect(res.status).toBe(200);
    expect(res.body.ingredients).toEqual([]);
    expect(res.body.message).toMatch(/could not read/i);
  });

  it("low_resolution warning when short side < 400", async () => {
    mockState.a = { resolve: readerAJason({}) };
    mockState.b = { resolve: readerBText(["Water"]) };

    const res = await request(createApp(ENV))
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en", imageMeta: { width: 288, height: 600 } });

    expect(res.status).toBe(200);
    expect(res.body.warnings).toContain("low_resolution");
  });

  it("missing key: 503 from extract, health still 200", async () => {
    const app = createApp({});

    const extractRes = await request(app)
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en" });
    expect(extractRes.status).toBe(503);

    const healthRes = await request(app).get("/api/health");
    expect(healthRes.status).toBe(200);
    expect(healthRes.body).toEqual({ ok: true });
  });

  it("rejects non-JPEG/PNG/WebP data URIs", async () => {
    const res = await request(createApp(ENV))
      .post("/api/extract")
      .send({ image: "data:image/gif;base64,AAAA", lang: "en" });
    expect(res.status).toBe(400);
  });

  it("rejects a missing image", async () => {
    const res = await request(createApp(ENV)).post("/api/extract").send({ lang: "en" });
    expect(res.status).toBe(400);
  });

  it("rate limit: 21st request in a minute gets 429", async () => {
    const app = createApp(ENV);
    for (let i = 0; i < 20; i++) {
      const res = await request(app)
        .post("/api/extract")
        .send({ image: IMAGE, lang: "en", imageMeta: { width: 1000, height: 1000 } });
      expect(res.status).toBe(200);
    }
    const blocked = await request(app)
      .post("/api/extract")
      .send({ image: IMAGE, lang: "en", imageMeta: { width: 1000, height: 1000 } });
    expect(blocked.status).toBe(429);
  });

  it("never logs image, ingredient or raw-text data", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const secretImage = "data:image/jpeg;base64,SECRETIMAGEDATA123";
    const secretIngredient = "SuperSecretIngredientXyz";
    const secretRawText = `RawTextWith ${secretIngredient} inside`;

    mockState.a = { resolve: readerAJason({ ingredients: [secretIngredient] }) };
    mockState.b = { resolve: secretRawText };

    const app = createApp(ENV);
    await request(app)
      .post("/api/extract")
      .send({ image: secretImage, lang: "en", imageMeta: { width: 1000, height: 1000 } });

    // force an error path too
    mockState.a = { reject: new Error("boom") };
    await request(app)
      .post("/api/extract")
      .send({ image: secretImage, lang: "en", imageMeta: { width: 1000, height: 1000 } });

    const allLogged = [...spy.mock.calls, ...errSpy.mock.calls, ...warnSpy.mock.calls]
      .map((args) => args.map(String).join(" "))
      .join(" ");

    expect(allLogged).not.toContain("SECRETIMAGEDATA123");
    expect(allLogged).not.toContain("SuperSecretIngredientXyz");
    expect(allLogged).not.toContain("RawTextWith");

    spy.mockRestore();
    errSpy.mockRestore();
    warnSpy.mockRestore();
  });
});

describe("POST /api/extract-text", () => {
  it("pasted text reaches Reader A's prompt (text mode, no image prompt)", async () => {
    mockState.a = {
      resolve: readerAJason({ ingredients: ["Water", "Glycerin", "Fragrance"] }),
    };
    mockState.b = null;

    const res = await request(createApp(ENV))
      .post("/api/extract-text")
      .send({ text: "Water, Glycerin, Fragrance", lang: "en" });

    // the pasted text must be inside the prompt Reader A received
    expect(mockState.callsA.length).toBeGreaterThan(0);
    const lastPrompt = mockState.callsA[mockState.callsA.length - 1];
    expect(lastPrompt).toContain("Water, Glycerin, Fragrance");
    // the text-specific prompt, never the label-photo prompt
    expect(lastPrompt).toContain("pasted ingredient list");
    expect(lastPrompt).not.toContain("Read this product label photo");

    // and the parsed result flows through
    expect(res.status).toBe(200);
    expect(res.body.ingredients.map((i: { name: string }) => i.name)).toEqual([
      "Aqua",
      "Glycerin",
      "Fragrance",
    ]);
    expect(res.body.legibility).toBe("clear");
    // Reader B is skipped in text mode
    expect(mockState.callsB.length).toBe(0);
  });

  it("parses pasted text via Reader A and returns clear+partial flow", async () => {
    mockState.a = { resolve: readerAJason({ ingredients: ["Water", "Glycerin"] }) };
    mockState.b = null;

    const res = await request(createApp(ENV))
      .post("/api/extract-text")
      .send({ text: "Water, Glycerin, Phenoxyethanol", lang: "en" });

    // Reader A's mocked output is used as-is
    expect(res.status).toBe(200);
    expect(res.body.legibility).toBe("clear");
  });

  it("rejects too-short text", async () => {
    const res = await request(createApp(ENV))
      .post("/api/extract-text")
      .send({ text: "ab", lang: "en" });
    expect(res.status).toBe(400);
  });

  it("missing key: 503", async () => {
    const res = await request(createApp({}))
      .post("/api/extract-text")
      .send({ text: "Water, Glycerin", lang: "en" });
    expect(res.status).toBe(503);
  });
});
