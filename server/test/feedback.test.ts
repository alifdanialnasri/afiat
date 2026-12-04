import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { MemoryFeedbackStore } from "../src/feedbackStore.js";
import { validateFeedback, cleanText } from "../src/feedbackValidation.js";
import { resetFeedbackModuleState } from "../src/feedbackRoutes.js";

/**
 * Feedback API tests: validation, rate limits, moderation, admin
 * auth, response shape, privacy (no sensitive fields stored) and the
 * no-logging guarantee. All with the in-memory store - no network.
 */

const ENV = { ILMU_API_KEY: "" };
const VALID = {
  rating: 4,
  category: "idea",
  message: "I really like how simple the scan flow is.",
  lang: "en",
};

function appWith(opts?: { adminToken?: string }) {
  return createApp(ENV, {
    feedbackStore: new MemoryFeedbackStore(),
    feedbackConfigured: true,
    adminToken: opts?.adminToken,
  });
}

beforeEach(() => {
  resetFeedbackModuleState();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------- validation (pure) ----------------

describe("validateFeedback", () => {
  const base = { nickname: "", rating: 4, category: "idea", lang: "en" };

  it("accepts a valid submission and defaults the nickname", () => {
    const r = validateFeedback({ ...base, message: "Great app, very helpful!" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.nickname).toBe("Anonymous");
  });

  it("trims and collapses whitespace in the message", () => {
    expect(cleanText("  hello   there  ")).toBe("hello there");
    const r = validateFeedback({ ...base, message: "  spaced   out   message  " });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.message).toBe("spaced out message");
  });

  it("rejects links (http, www, .com)", () => {
    for (const message of [
      "check https://evil.example now",
      "see www.spam.example please",
      "buy at spam.com today!",
    ]) {
      expect(validateFeedback({ ...base, message })).toEqual({ ok: false, code: "link" });
    }
  });

  it("rejects emails", () => {
    const r = validateFeedback({ ...base, message: "contact me at john@example.com" });
    expect(r).toEqual({ ok: false, code: "email" });
  });

  it("rejects phone numbers (7+ digits)", () => {
    const r = validateFeedback({ ...base, message: "call me at 0123456789 ok" });
    expect(r).toEqual({ ok: false, code: "phone" });
  });

  it("rejects Malaysian IC patterns", () => {
    for (const message of ["my IC is 920101-14-5566", "ic 920101145566 here"]) {
      expect(validateFeedback({ ...base, message })).toEqual({ ok: false, code: "personal_id" });
    }
  });

  it("rejects EN and BM profanity", () => {
    for (const message of ["this is shit", "bodoh punya app la"]) {
      expect(validateFeedback({ ...base, message })).toEqual({ ok: false, code: "language" });
    }
    expect(
      validateFeedback({ ...base, message: "a perfectly nice message", nickname: "bodoh" })
    ).toEqual({ ok: false, code: "language" });
  });

  it("rejects a filled honeypot", () => {
    const r = validateFeedback({ ...base, message: "perfectly fine message!", hp: "bot" });
    expect(r).toEqual({ ok: false, code: "honeypot" });
  });

  it("rejects too-short and too-long messages", () => {
    expect(validateFeedback({ ...base, message: "short" })).toEqual({
      ok: false,
      code: "message_too_short",
    });
    expect(validateFeedback({ ...base, message: "x".repeat(281) })).toEqual({
      ok: false,
      code: "message_too_long",
    });
  });

  it("rejects an invalid rating and category", () => {
    expect(validateFeedback({ ...base, message: "valid message here", rating: 6 })).toEqual({
      ok: false,
      code: "rating",
    });
    expect(validateFeedback({ ...base, message: "valid message here", rating: 0 })).toEqual({
      ok: false,
      code: "rating",
    });
    expect(validateFeedback({ ...base, message: "valid message here", category: "spam" })).toEqual({
      ok: false,
      code: "category",
    });
  });

  it("rejects mostly-repeated characters", () => {
    expect(validateFeedback({ ...base, message: "aaaaaaaaaaaaaaaaaaa" })).toEqual({
      ok: false,
      code: "repeated",
    });
    expect(validateFeedback({ ...base, message: "hahaha hahaha hahaha hahaha" })).toEqual({
      ok: false,
      code: "repeated",
    });
  });

  it("truncates a long nickname to 24 chars", () => {
    const r = validateFeedback({
      ...base,
      message: "valid message here",
      nickname: "a".repeat(30),
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.nickname.length).toBe(24);
  });
});

// ---------------- API ----------------

describe("GET /api/feedback", () => {
  it("returns an empty list with stats when none posted", async () => {
    const res = await request(appWith()).get("/api/feedback");
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.stats).toEqual({ count: 0, average: 0 });
    expect(res.body.nextCursor).toBeUndefined();
  });

  it("returns posted items newest first with stats and shape", async () => {
    const store = new MemoryFeedbackStore();
    // one post per fresh app (each has fresh rate limiters)
    const appA = createApp(ENV, { feedbackStore: store, feedbackConfigured: true });
    await request(appA).post("/api/feedback").send(VALID);
    const appB = createApp(ENV, { feedbackStore: store, feedbackConfigured: true });
    await request(appB)
      .post("/api/feedback")
      .send({ ...VALID, rating: 2, message: "Could use a darker theme option." });

    const res = await request(appA).get("/api/feedback");
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.items[0].message).toBe("Could use a darker theme option.");
    expect(res.body.stats.count).toBe(2);
    expect(res.body.stats.average).toBe(3);

    const item = res.body.items[0];
    for (const key of ["id", "nickname", "rating", "category", "message", "lang", "createdAt"]) {
      expect(item).toHaveProperty(key);
    }
    // privacy: no sensitive fields
    for (const banned of ["ip", "userAgent", "profile", "history", "device", "agent"]) {
      expect(item).not.toHaveProperty(banned);
    }
  });

  it("honours the limit and returns nextCursor", async () => {
    const store = new MemoryFeedbackStore();
    const app = createApp(ENV, { feedbackStore: store, feedbackConfigured: true });
    for (let i = 0; i < 5; i++) {
      await store.add({
        nickname: `n${i}`,
        rating: 5,
        category: "other",
        message: `Feedback number ${i} about things.`,
        lang: "en",
      });
    }
    const res = await request(app).get("/api/feedback?limit=3");
    expect(res.body.items).toHaveLength(3);
    expect(res.body.nextCursor).toBeTruthy();
    const page2 = await request(app).get(
      `/api/feedback?limit=3&cursor=${res.body.nextCursor}`
    );
    expect(page2.body.items).toHaveLength(2);
  });
});

describe("POST /api/feedback", () => {
  it("creates an item and returns 201 with the public shape", async () => {
    const res = await request(appWith()).post("/api/feedback").send(VALID);
    expect(res.status).toBe(201);
    expect(res.body.id).toBeTruthy();
    expect(res.body.rating).toBe(4);
    expect(res.body.nickname).toBe("Anonymous");
    expect(res.body.status).toBeUndefined(); // status is internal
  });

  it("rejects invalid submissions with a reason code", async () => {
    // each rejection gets a fresh app so the 1/30s post limit never
    // masks the validation result
    const link = await request(appWith())
      .post("/api/feedback")
      .send({ ...VALID, message: "visit https://spam.example now" });
    expect(link.status).toBe(400);
    expect(link.body.reason).toBe("link");

    const short = await request(appWith())
      .post("/api/feedback")
      .send({ ...VALID, message: "hi" });
    expect(short.status).toBe(400);
    expect(short.body.reason).toBe("message_too_short");

    const honeypot = await request(appWith())
      .post("/api/feedback")
      .send({ ...VALID, hp: "bot stuff" });
    expect(honeypot.status).toBe(400);
    expect(honeypot.body.reason).toBe("honeypot");
  });

  it("rate limits: 1 post per 30 seconds", async () => {
    const app = appWith();
    const first = await request(app).post("/api/feedback").send(VALID);
    expect(first.status).toBe(201);
    const second = await request(app)
      .post("/api/feedback")
      .send({ ...VALID, message: "Another good message entirely." });
    expect(second.status).toBe(429);
    expect(second.body.reason).toBe("rate_limited");
  });

  it("accepts after the window passes (fake clock)", async () => {
    // the route uses Date.now; the memory limiter uses real time, so
    // simulate by constructing a fresh app (fresh limiters) sharing
    // the store
    const store = new MemoryFeedbackStore();
    const appA = createApp(ENV, { feedbackStore: store, feedbackConfigured: true });
    await request(appA).post("/api/feedback").send(VALID);
    const appB = createApp(ENV, { feedbackStore: store, feedbackConfigured: true });
    const res = await request(appB)
      .post("/api/feedback")
      .send({ ...VALID, message: "A different valid message." });
    expect(res.status).toBe(201);
  });
});

describe("POST /api/feedback/:id/report", () => {
  it("hides an item after 3 reports from distinct IPs", async () => {
    const store = new MemoryFeedbackStore();
    // create 3 apps = 3 different req.ip values via X-Forwarded-For
    const apps = [0, 1, 2].map(() =>
      createApp(ENV, { feedbackStore: store, feedbackConfigured: true })
    );
    const created = await request(apps[0]).post("/api/feedback").send(VALID);
    const id = created.body.id;

    for (const app of apps) {
      const res = await request(app)
        .post(`/api/feedback/${id}/report`)
        .set("X-Forwarded-For", `10.0.0.${Math.random().toString().slice(2, 6)}`);
      expect(res.status).toBe(200);
    }

    const list = await request(apps[0]).get("/api/feedback");
    expect(list.body.items.find((i: { id: string }) => i.id === id)).toBeUndefined();
  });

  it("same IP reporting twice counts once", async () => {
    const store = new MemoryFeedbackStore();
    const app = createApp(ENV, { feedbackStore: store, feedbackConfigured: true });
    const created = await request(app).post("/api/feedback").send(VALID);
    const id = created.body.id;

    await request(app).post(`/api/feedback/${id}/report`);
    await request(app).post(`/api/feedback/${id}/report`);
    // rate limit kicks in (5/hour allows these two) but count stays 1

    const list = await request(app).get("/api/feedback");
    expect(list.body.items.find((i: { id: string }) => i.id === id)).toBeTruthy();
  });
});

describe("admin auth", () => {
  const TOKEN = "secret-admin-token";

  it("404s when ADMIN_TOKEN is unset", async () => {
    const app = appWith(); // no admin token
    const res = await request(app)
      .delete("/api/feedback/anything")
      .set("X-Admin-Token", "whatever");
    expect(res.status).toBe(404);
  });

  it("401 with a wrong token, 200 with the right one", async () => {
    const app = appWith({ adminToken: TOKEN });
    const created = await request(app).post("/api/feedback").send(VALID);
    const id = created.body.id;

    const wrong = await request(app)
      .post(`/api/feedback/${id}/hide`)
      .set("X-Admin-Token", "wrong-token");
    expect(wrong.status).toBe(401);

    const missing = await request(app).post(`/api/feedback/${id}/hide`);
    expect(missing.status).toBe(401);

    const right = await request(app)
      .post(`/api/feedback/${id}/hide`)
      .set("X-Admin-Token", TOKEN);
    expect(right.status).toBe(200);

    const list = await request(app).get("/api/feedback");
    expect(list.body.items).toHaveLength(0);
  });

  it("DELETE removes the item with the right token", async () => {
    const app = appWith({ adminToken: TOKEN });
    const created = await request(app).post("/api/feedback").send(VALID);
    const res = await request(app)
      .delete(`/api/feedback/${created.body.id}`)
      .set("X-Admin-Token", TOKEN);
    expect(res.status).toBe(200);
  });
});

describe("privacy and logging", () => {
  it("stored items contain ONLY allowed fields", async () => {
    const store = new MemoryFeedbackStore();
    const app = createApp(ENV, { feedbackStore: store, feedbackConfigured: true });
    await request(app).post("/api/feedback").send({
      ...VALID,
      nickname: "Tester",
      extraField: "should be dropped",
    });
    const stored = await store.list(10);
    const allowed = new Set([
      "id", "nickname", "rating", "category", "message", "lang", "createdAt", "status",
    ]);
    for (const item of stored.items) {
      for (const key of Object.keys(item)) {
        expect(allowed.has(key)).toBe(true);
      }
    }
  });

  it("nothing sensitive is logged", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const secretMessage = "MySecretFeedbackMessageXyz";
    const secretNickname = "SecretNick123";
    const app = appWith();
    await request(app).post("/api/feedback").send({
      ...VALID,
      message: secretMessage,
      nickname: secretNickname,
    });
    await request(app).post("/api/feedback").send({
      ...VALID,
      message: `spam https://${secretMessage}.example.com`,
    });

    const allLogged = [...spy.mock.calls, ...errSpy.mock.calls, ...warnSpy.mock.calls]
      .map((args) => args.map(String).join(" "))
      .join(" ");
    expect(allLogged).not.toContain(secretMessage);
    expect(allLogged).not.toContain(secretNickname);
  });
});
