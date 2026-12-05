import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { MemoryFeedbackStore } from "../src/feedbackStore.js";
import { resetFeedbackModuleState } from "../src/feedbackRoutes.js";
import { RateLimiter } from "../src/rateLimit.js";

/** Security headers, body-size limits and the feedback rate-limit rules. */

const ENV = { ILMU_API_KEY: "" };
const VALID = {
  rating: 4,
  category: "idea",
  message: "I really like how simple the scan flow is.",
  lang: "en",
};
const app = () => createApp(ENV, { feedbackStore: new MemoryFeedbackStore(), feedbackConfigured: true });

beforeEach(() => resetFeedbackModuleState());

describe("security headers", () => {
  it("are set on API and page responses", async () => {
    for (const path of ["/api/health", "/anything-else"]) {
      const res = await request(app()).get(path);
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["x-frame-options"]).toBe("DENY");
      expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
      expect(res.headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(res.headers["permissions-policy"]).toContain("camera=(self)");
      expect(res.headers["strict-transport-security"]).toContain("max-age=");
      expect(res.headers["x-powered-by"]).toBeUndefined();
    }
  });

  it("the CSP does not restrict scripts or images (camera and photo preview keep working)", async () => {
    const csp = (await request(app()).get("/api/health")).headers["content-security-policy"];
    expect(csp).not.toMatch(/script-src|default-src|img-src|connect-src/);
  });
});

describe("body size limits", () => {
  it("an oversized photo upload gets 413, not 500", async () => {
    const big = "data:image/jpeg;base64," + "A".repeat(9 * 1024 * 1024);
    const res = await request(app()).post("/api/extract").send({ image: big });
    expect(res.status).toBe(413);
  });

  it("/api/analyze really stops at 1 MB", async () => {
    const res = await request(app())
      .post("/api/analyze")
      .send({ ingredients: ["x".repeat(2 * 1024 * 1024)] });
    expect(res.status).toBe(413);
  });

  it("pasted text stops at 64 KB", async () => {
    const res = await request(app()).post("/api/extract-text").send({ text: "a".repeat(200_000) });
    expect(res.status).toBe(413);
  });

  it("feedback stops at 8 KB", async () => {
    const res = await request(app()).post("/api/feedback").send({ ...VALID, message: "a".repeat(20_000) });
    expect(res.status).toBe(413);
  });

  it("broken JSON gets 400, not 500", async () => {
    const res = await request(app())
      .post("/api/analyze")
      .set("Content-Type", "application/json")
      .send('{"profile": ');
    expect(res.status).toBe(400);
  });
});

describe("RateLimiter.check", () => {
  it("peeks without counting", () => {
    const l = new RateLimiter(1, 1000);
    expect(l.check("k")).toBe(true);
    expect(l.check("k")).toBe(true);
    expect(l.allow("k")).toBe(true);
    expect(l.check("k")).toBe(false);
    expect(l.check("k", Date.now() + 2000)).toBe(true);
  });
});

describe("feedback limits only count accepted posts", () => {
  it("rejected posts do not use up the 30-second slot", async () => {
    const a = app();
    const bad = await request(a).post("/api/feedback").send({ ...VALID, message: "hi" });
    expect(bad.status).toBe(400);
    const good = await request(a).post("/api/feedback").send(VALID);
    expect(good.status).toBe(201);
  });

  it("many rejected posts do not use up the hourly allowance", async () => {
    const a = app();
    for (let i = 0; i < 6; i++) {
      const bad = await request(a).post("/api/feedback").send({ ...VALID, message: "hi" });
      expect(bad.status).toBe(400);
    }
    const good = await request(a).post("/api/feedback").send(VALID);
    expect(good.status).toBe(201);
  });

  it("an invalid post is always 400, even right after an accepted one", async () => {
    const a = app();
    expect((await request(a).post("/api/feedback").send(VALID)).status).toBe(201);
    const bad = await request(a).post("/api/feedback").send({ ...VALID, message: "hi" });
    expect(bad.status).toBe(400);
    const again = await request(a).post("/api/feedback").send(VALID);
    expect(again.status).toBe(429);
    expect(again.body.reason).toBe("rate_limited");
  });

  it("hammering the form is still capped (40 attempts an hour)", async () => {
    const a = app();
    let last = 0;
    for (let i = 0; i < 41; i++) {
      last = (await request(a).post("/api/feedback").send({ ...VALID, message: "hi" })).status;
    }
    expect(last).toBe(429);
  });
});
