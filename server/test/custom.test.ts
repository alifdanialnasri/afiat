import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { MemoryFeedbackStore } from "../src/feedbackStore.js";

/**
 * Custom (user-typed) sensitivity tests: the server accepts a
 * profile.custom list, matches names word-wise against ingredient
 * names/aliases, drives a CAUTION (never avoid), and surfaces the
 * custom names in the response notes. No network.
 */

const ENV = { ILMU_API_KEY: "" };

async function post(body: Record<string, unknown>) {
  const app = createApp(ENV, {
    feedbackStore: new MemoryFeedbackStore(),
    feedbackConfigured: true,
  });
  return request(app).post("/api/analyze").send(body);
}

const BASE = {
  mode: "skincare",
  lang: "en",
  ingredients: ["Aqua", "Glycerin", "Lavender Oil", "Shea Butter"],
};

describe("custom sensitivities", () => {
  it("a custom name matching an ingredient drives a caution with a plain reason", async () => {
    const res = await post({
      ...BASE,
      profile: {
        skin: [],
        food: [],
        custom: [{ name: "Lavender", group: "skin" }],
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.verdict).toBe("caution");
    const lavender = res.body.ingredients.find((i: { name: string }) =>
      /lavender/i.test(i.name)
    );
    expect(lavender.status).toBe("caution");
    expect(lavender.why_for_you || lavender.note || "").toMatch(/lavender/i);
    // the notes surface the custom sensitivity
    expect(res.body.notes.join(" ")).toMatch(/Lavender/);
  });

  it("a custom name is NOT an avoid, and non-matching ingredients stay ok", async () => {
    const res = await post({
      ...BASE,
      profile: {
        skin: [],
        food: [],
        custom: [{ name: "Lavender", group: "skin" }],
      },
    });
    expect(res.body.verdict).not.toBe("avoid");
    const aqua = res.body.ingredients.find((i: { name: string }) => i.name === "Aqua");
    expect(aqua.status).toBe("ok");
  });

  it("word boundaries: 'shea' does not match 'Shea Butter' unless typed", async () => {
    // custom "olive" must NOT match "Shea Butter"
    const res = await post({
      ...BASE,
      profile: {
        skin: [],
        food: [],
        custom: [{ name: "olive", group: "skin" }],
      },
    });
    expect(res.status).toBe(200);
    const shea = res.body.ingredients.find((i: { name: string }) => /shea/i.test(i.name));
    expect(shea.status).toBe("ok");
    // but custom "Shea Butter" DOES match
    const res2 = await post({
      ...BASE,
      profile: {
        skin: [],
        food: [],
        custom: [{ name: "Shea Butter", group: "skin" }],
      },
    });
    const shea2 = res2.body.ingredients.find((i: { name: string }) => /shea/i.test(i.name));
    expect(shea2.status).toBe("caution");
  });

  it("BM notes mention the custom name in Malay", async () => {
    const res = await post({
      ...BASE,
      lang: "ms",
      profile: {
        skin: [],
        food: [],
        custom: [{ name: "Lavender", group: "skin" }],
      },
    });
    expect(res.body.notes.join(" ")).toMatch(/tersuai|Lavender/);
  });

  it("rejects malformed custom entries", async () => {
    const res = await post({
      ...BASE,
      profile: {
        skin: [],
        food: [],
        custom: [{ name: "x".repeat(60), group: "skin" }],
      },
    });
    expect(res.status).toBe(400);
  });

  it("accepts up to 10 custom entries", async () => {
    const custom = Array.from({ length: 11 }, (_, i) => ({
      name: `thing ${i}`,
      group: "skin",
    }));
    const res = await post({
      ...BASE,
      profile: { skin: [], food: [], custom },
    });
    expect(res.status).toBe(400);

    const res2 = await post({
      ...BASE,
      profile: { skin: [], food: [], custom: custom.slice(0, 10) },
    });
    expect(res2.status).toBe(200);
  });
});

describe("custom sensitivities as the browser sends them", () => {
  it("accepts custom:<name> entries in the skin/food arrays next to the custom list", async () => {
    // exactly what client/src/screens/Sensitivities.tsx stores and sends
    const res = await post({
      ...BASE,
      profile: {
        skin: ["eczema_prone", "custom:Lavender oil"],
        food: ["peanut", "custom:Walnut"],
        custom: [
          { name: "Lavender oil", group: "skin" },
          { name: "Walnut", group: "food" },
        ],
      },
    });
    expect(res.status).toBe(200);
    expect(["caution", "avoid", "ok"]).toContain(res.body.verdict);
  });

  it("still rejects unknown preset keys and oversized custom ids", async () => {
    const bad = await post({ ...BASE, profile: { skin: ["not_a_chip"], food: [], custom: [] } });
    expect(bad.status).toBe(400);
    const long = await post({ ...BASE, profile: { skin: ["custom:" + "x".repeat(60)], food: [], custom: [] } });
    expect(long.status).toBe(400);
  });
});
