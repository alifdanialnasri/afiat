import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

/**
 * /api/analyze route tests. The AI writer and card fetcher are NOT
 * mocked here (they degrade to deterministic fallback without a key)
 * - these tests exercise the full pipeline with the fallback path,
 * plus validation, rate limiting and the no-logging guarantee.
 */

const ENV = { ILMU_API_KEY: "" }; // no key -> deterministic fallback

const BODY = {
  mode: "skincare",
  lang: "en",
  profile: { skin: ["fragrance_sensitive"], food: [] },
  ingredients: ["Aqua", "Glycerin", "Fragrance"],
  edited: false,
};

describe("POST /api/analyze", () => {
  it("returns the full result shape with a deterministic fallback", async () => {
    const res = await request(createApp(ENV)).post("/api/analyze").send(BODY);
    expect(res.status).toBe(200);

    expect(["ok", "caution", "avoid"]).toContain(res.body.verdict);
    expect(res.body.verdict).toBe("avoid"); // fragrance_sensitive
    expect(typeof res.body.headline).toBe("string");
    expect(Array.isArray(res.body.reasons)).toBe(true);
    expect(Array.isArray(res.body.ingredients)).toBe(true);
    expect(Array.isArray(res.body.if_you_still_buy)).toBe(true);
    expect(Array.isArray(res.body.tips)).toBe(true);
    expect(res.body.disclaimer).toMatch(/not medical advice/i);

    const fragrance = res.body.ingredients.find(
      (i: { name: string }) => i.name === "Fragrance"
    );
    expect(fragrance.status).toBe("avoid");
    expect(fragrance.source.type).toBe("curated");
    expect(fragrance.source.links.length).toBeGreaterThan(0);
  });

  it("BM output uses Malay text", async () => {
    const res = await request(createApp(ENV))
      .post("/api/analyze")
      .send({ ...BODY, lang: "ms", profile: { skin: [], food: [] } });
    expect(res.status).toBe(200);
    expect(res.body.disclaimer).toMatch(/bukan nasihat perubatan/i);
  });

  it("allergen verdict for food mode with may_contain", async () => {
    const res = await request(createApp(ENV))
      .post("/api/analyze")
      .send({
        mode: "food",
        lang: "en",
        profile: { skin: [], food: ["milk"] },
        ingredients: ["Sugar", "Enriched Flour", "Salt"],
        labelStatements: {
          contains: "CONTAINS: Wheat.",
          may_contain: "May contain milk, eggs, soy and tree nuts.",
        },
      });
    expect(res.status).toBe(200);
    expect(res.body.verdict).toBe("caution");
    expect(res.body.allergens.label_statement).toBe("CONTAINS: Wheat.");
  });

  it("rawText allergen reported as possible", async () => {
    const res = await request(createApp(ENV))
      .post("/api/analyze")
      .send({
        mode: "food",
        lang: "en",
        profile: { skin: [], food: ["wheat"] },
        ingredients: ["Sugar", "Corn Starch"],
        rawText: "SUGAR, WHEAT STARCH, CORN STARCH",
      });
    expect(res.status).toBe(200);
    expect(res.body.verdict).toBe("caution");
    expect(res.body.allergens.possible.some((p: { key: string }) => p.key === "wheat")).toBe(true);
  });

  it("A3: every ingredient carries printedName and canonicalName when matched", async () => {
    const res = await request(createApp(ENV))
      .post("/api/analyze")
      .send({
        mode: "food",
        lang: "en",
        profile: { skin: [], food: [] },
        ingredients: ["dried cream", "Totally Made Up Polymer Qqq"],
      });
    expect(res.status).toBe(200);
    const cream = res.body.ingredients.find(
      (i: { printedName: string }) => i.printedName === "dried cream"
    );
    expect(cream.canonicalName).toBe("Dried Cream");
    const unknown = res.body.ingredients.find(
      (i: { printedName: string }) => /made up/i.test(i.printedName)
    );
    expect(unknown.canonicalName).toBeUndefined();
    expect(unknown.printedName).toBe("Totally Made Up Polymer Qqq");
  });

  it("BM output translates allergen names: gandum, never wheat (sample-6 style)", async () => {
    const res = await request(createApp(ENV))
      .post("/api/analyze")
      .send({
        mode: "food",
        lang: "ms",
        profile: { skin: [], food: ["wheat"] },
        ingredients: [
          "Enriched unbleached flour", "Wheat flour", "Malted barley flour",
          "Sugar", "Corn syrup", "Dextrose", "Soybean oil", "Salt", "Egg",
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.verdict).toBe("avoid");

    // user-visible translated text (printed ingredient names stay as
    // on the label, so they are excluded from the no-English check)
    const whyForYou = (res.body.ingredients as { why_for_you: string }[])
      .map((i) => i.why_for_you)
      .join(" ");
    const translatedFields = [
      res.body.headline,
      ...(res.body.reasons as string[]),
      whyForYou,
      ...(res.body.notes as string[]),
    ].join(" ");

    // the BM word appears in the verdict text
    expect(translatedFields).toMatch(/gandum/i);
    // the English allergen key never leaks into the Malay output
    expect(translatedFields).not.toMatch(/\bwheat\b/);

    // allergens.possible hint is translated too
    const resPossible = await request(createApp(ENV))
      .post("/api/analyze")
      .send({
        mode: "food",
        lang: "ms",
        profile: { skin: [], food: ["wheat"] },
        ingredients: ["Sugar", "Corn Starch"],
        rawText: "SUGAR, WHEAT STARCH, CORN STARCH",
      });
    const possible = resPossible.body.allergens.possible as { key: string; hint: string }[];
    const wheatPossible = possible.find((p) => p.key === "wheat");
    expect(wheatPossible?.hint).toMatch(/gandum/i);
    expect(wheatPossible?.hint).not.toMatch(/\bwheat\b/i);
  });

  it("A2: headline never mentions unselected allergens (deterministic fallback path)", async () => {
    // sample 7-like: low_sugar chip only, wheat/gluten/soy on label
    const res = await request(createApp(ENV))
      .post("/api/analyze")
      .send({
        mode: "food",
        lang: "en",
        profile: { skin: [], food: ["low_sugar"] },
        ingredients: [
          "Enriched flour", "Sugar", "Canola oil", "High fructose corn syrup",
          "Leavening", "Corn starch", "Salt", "Dextrose", "Soy lecithin",
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.verdict).toBe("caution");
    const headlineAndReasons = [res.body.headline, ...res.body.reasons].join(" ").toLowerCase();
    expect(headlineAndReasons).not.toMatch(/\bwheat\b|\bgluten\b|\bsoy\b/);
    // the sugar driver IS mentioned
    expect(headlineAndReasons).toMatch(/sugar/);
    // detected allergens still appear as information
    expect(res.body.allergens.detected).toContain("wheat");
  });

  it("unknown ingredient works without a key (no AI cards, status unknown)", async () => {
    const res = await request(createApp(ENV))
      .post("/api/analyze")
      .send({
        ...BODY,
        profile: { skin: [], food: [] },
        ingredients: ["Aqua", "Totally Made Up Polymer Zzz"],
      });
    expect(res.status).toBe(200);
    const unknown = res.body.ingredients.find(
      (i: { name: string }) => /made up/i.test(i.name)
    );
    expect(unknown.status).toBe("unknown");
    expect(unknown.source.type).toBe("curated"); // no entry -> empty curated source
    expect(unknown.source.links).toEqual([]);
  });

  it("rejects invalid mode", async () => {
    const res = await request(createApp(ENV))
      .post("/api/analyze")
      .send({ ...BODY, mode: "nonsense" });
    expect(res.status).toBe(400);
  });

  it("rejects invalid profile chips", async () => {
    const res = await request(createApp(ENV))
      .post("/api/analyze")
      .send({ ...BODY, profile: { skin: ["made_up_chip"], food: [] } });
    expect(res.status).toBe(400);
  });

  it("rejects an empty ingredient list", async () => {
    const res = await request(createApp(ENV))
      .post("/api/analyze")
      .send({ ...BODY, ingredients: [] });
    expect(res.status).toBe(400);
  });

  it("rejects invalid lang", async () => {
    const res = await request(createApp(ENV))
      .post("/api/analyze")
      .send({ ...BODY, lang: "fr" });
    expect(res.status).toBe(400);
  });

  it("rate limit: 61st request gets 429", async () => {
    const app = createApp(ENV);
    for (let i = 0; i < 60; i++) {
      const res = await request(app).post("/api/analyze").send(BODY);
      expect(res.status).toBe(200);
    }
    const blocked = await request(app).post("/api/analyze").send(BODY);
    expect(blocked.status).toBe(429);
  }, 60_000);

  it("never logs ingredient names, profile or raw text", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const secret = "TotallySecretIngredientQwerty";
    const app = createApp(ENV);
    await request(app).post("/api/analyze").send({
      ...BODY,
      ingredients: [secret],
      profile: { skin: ["eczema_prone"], food: [] },
      rawText: `RAWTEXT ${secret}`,
    });

    const allLogged = [...spy.mock.calls, ...errSpy.mock.calls, ...warnSpy.mock.calls]
      .map((args) => args.map(String).join(" "))
      .join(" ");
    expect(allLogged).not.toContain(secret);
    expect(allLogged).not.toContain("eczema_prone");
    expect(allLogged).not.toContain("RAWTEXT");

    spy.mockRestore();
    errSpy.mockRestore();
    warnSpy.mockRestore();
  });
});
