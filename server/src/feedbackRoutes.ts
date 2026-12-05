/**
 * Feedback routes. Firestore is accessed ONLY via the store injected
 * here (server-side Admin SDK); browsers never talk to Firebase.
 *
 * Privacy: no IPs, user agents, profiles or health data are stored
 * with feedback. Rate limits are keyed by a SHA-256 hash of the IP
 * which is never stored or logged (memory only).
 */

import express, { type Express, type Request, type Response } from "express";
import { createHash } from "node:crypto";
import { RateLimiter } from "./rateLimit.js";
import { validateFeedback, safeEqual } from "./feedbackValidation.js";
import type { FeedbackStore } from "./feedbackStore.js";

/** IP -> hash (never stored or logged beyond this computation). */
function ipHash(ip: string): string {
  return createHash("sha256").update(`afiat-feedback:${ip}`).digest("hex");
}

/** In-memory report counters: id -> { count, hashes } (never persisted). */
const reportState = new Map<string, { count: number; hashes: Set<string> }>();
const HIDE_THRESHOLD = 3;

/** 15-second GET response cache. */
let cachedList: { at: number; payload: unknown } | null = null;
const CACHE_MS = 15_000;

export type FeedbackRouteConfig = {
  store: FeedbackStore;
  adminToken?: string;
  /** false when Firebase is not configured (in-memory dev store) */
  configured?: boolean;
  /** tests inject fixed clocks */
  now?: () => number;
};

export function registerFeedbackRoutes(
  app: Express,
  config: FeedbackRouteConfig
): void {
  const { store, adminToken, configured = true } = config;
  const now = config.now ?? Date.now;

  // rate limiters (memory, keyed by IP hash)
  const post30s = new RateLimiter(1, 30_000);
  const postHour = new RateLimiter(3, 3_600_000);
  const attemptLimiter = new RateLimiter(40, 3_600_000);
  const getLimiter = new RateLimiter(120, 60_000);
  const reportLimiter = new RateLimiter(5, 3_600_000);

  // 8 KB JSON limit for all feedback bodies
  app.use("/api/feedback", express.json({ limit: "8kb", strict: false }));

  const friendlyError = (code: string): { reason: string; message: string } => {
    const messages: Record<string, string> = {
      honeypot: "Your submission looked automated. Please try again as a person.",
      rating: "Please choose a star rating from 1 to 5.",
      category: "Please choose a category.",
      message_too_short: "Please write at least 10 characters.",
      message_too_long: "Please keep the message under 280 characters.",
      nickname_too_long: "Please keep the nickname under 24 characters.",
      link: "Links are not allowed in feedback.",
      email: "Email addresses are not allowed in feedback.",
      phone: "Phone numbers are not allowed in feedback.",
      personal_id: "Identity numbers are not allowed in feedback.",
      language: "Please use kinder language.",
      repeated: "That message looks like repeated characters. Please write a real one.",
      rate_limited: "You are posting quickly. Please wait a moment and try again.",
      rate_limited_hour: "You have posted several times recently. Please try again later.",
      not_found: "That feedback item no longer exists.",
    };
    return { reason: code, message: messages[code] ?? "Please check your feedback and try again." };
  };

  app.get("/api/feedback", async (req: Request, res: Response) => {
    const key = ipHash(String(req.ip));
    if (!getLimiter.allow(key)) {
      res.status(429).json(friendlyError("rate_limited"));
      return;
    }

    const limitRaw = Number(req.query.limit ?? 20);
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(Math.trunc(limitRaw), 1), 50)
      : 20;
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;

    // stats are part of the cached payload
    const cacheKey = cursor ?? "__first__";
    if (cacheKey === "__first__" && cachedList && now() - cachedList.at < CACHE_MS) {
      res.json(cachedList.payload);
      return;
    }

    try {
      const { items, nextCursor } = await store.list(limit, cursor);
      const stats = await store.stats();
      const payload = { items, stats, nextCursor, configured };
      if (cacheKey === "__first__") {
        cachedList = { at: now(), payload };
      }
      res.json(payload);
    } catch {
      res.status(500).json({ error: "Something went wrong. Please try again." });
    }
  });

  app.post("/api/feedback", async (req: Request, res: Response) => {
    const key = ipHash(String(req.ip));
    // generous cap on every attempt, accepted or not, so the form cannot be hammered
    if (!attemptLimiter.allow(key)) {
      res.status(429).json(friendlyError("rate_limited"));
      return;
    }

    // a rejected post is the writer's mistake, not spam: it gets its 400 and
    // does not use up the "1 per 30 s / 3 per hour" allowance
    const result = validateFeedback(req.body ?? {});
    if (!result.ok) {
      res.status(400).json(friendlyError(result.code));
      return;
    }

    if (!post30s.check(key)) {
      res.status(429).json(friendlyError("rate_limited"));
      return;
    }
    if (!postHour.check(key)) {
      res.status(429).json(friendlyError("rate_limited_hour"));
      return;
    }
    post30s.allow(key);
    postHour.allow(key);

    try {
      const item = await store.add(result.value);
      // invalidate the GET cache so the new item shows immediately
      cachedList = null;
      const { id, nickname, rating, category, message, lang, createdAt } = item;
      res.status(201).json({ id, nickname, rating, category, message, lang, createdAt });
    } catch {
      res.status(500).json({ error: "Something went wrong. Please try again." });
    }
  });

  app.post("/api/feedback/:id/report", async (req: Request, res: Response) => {
    const key = ipHash(String(req.ip));
    if (!reportLimiter.allow(key)) {
      res.status(429).json(friendlyError("rate_limited"));
      return;
    }

    const id = req.params.id;
    const state = reportState.get(id) ?? { count: 0, hashes: new Set<string>() };
    state.hashes.add(key);
    state.count = state.hashes.size; // distinct IP hashes only
    reportState.set(id, state);

    if (state.count >= HIDE_THRESHOLD) {
      await store.hide(id);
    }
    res.json({ ok: true, reported: true });
  });

  // admin actions: constant-time token check, 404 when unset
  const requireAdmin = (req: Request, res: Response): boolean => {
    if (!adminToken) {
      res.status(404).json({ error: "Not found." });
      return false;
    }
    const token = req.header("X-Admin-Token") ?? "";
    if (!token || !safeEqual(token, adminToken)) {
      res.status(401).json({ error: "Not authorised." });
      return false;
    }
    return true;
  };

  app.post("/api/feedback/:id/hide", async (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    const ok = await store.hide(req.params.id);
    if (!ok) {
      res.status(404).json({ error: "Not found." });
      return;
    }
    cachedList = null;
    res.json({ ok: true });
  });

  app.delete("/api/feedback/:id", async (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    const ok = await store.delete(req.params.id);
    if (!ok) {
      res.status(404).json({ error: "Not found." });
      return;
    }
    cachedList = null;
    res.json({ ok: true });
  });
}

/** Test helper: reset in-memory report state and cache. */
export function resetFeedbackModuleState(): void {
  reportState.clear();
  cachedList = null;
}
