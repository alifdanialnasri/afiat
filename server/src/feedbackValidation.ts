/**
 * Feedback validation (pure functions). Friendly reason codes the
 * client maps to human messages. Never returns or logs the offending
 * text itself.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { timingSafeEqual } from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const profanityList: string[] = JSON.parse(
  readFileSync(path.resolve(here, "../data/profanity.json"), "utf8")
).words as string[];

export const CATEGORIES = ["skincare", "food", "bug", "idea", "other"] as const;

/** Collapse whitespace and trim. */
export function cleanText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|my|co|info|xyz|biz)\b)/i;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_RE = /(?:\+?\d[\d\s-]{5,}\d)/;
const IC_RE = /\b\d{6}-?\d{2}-?\d{4}\b/;

export type RejectionCode =
  | "honeypot"
  | "rating"
  | "category"
  | "message_too_short"
  | "message_too_long"
  | "nickname_too_long"
  | "link"
  | "email"
  | "phone"
  | "personal_id"
  | "language"
  | "repeated";

export type ValidatedFeedback = {
  nickname: string;
  rating: number;
  category: string;
  message: string;
  lang: string;
};

/**
 * Validate a submission. Returns { ok: true, value } or
 * { ok: false, code } - never the submitted text.
 */
export function validateFeedback(input: {
  nickname?: unknown;
  rating?: unknown;
  category?: unknown;
  message?: unknown;
  lang?: unknown;
  hp?: unknown;
}): { ok: true; value: ValidatedFeedback } | { ok: false; code: RejectionCode } {
  // honeypot: any content means a bot
  if (typeof input.hp === "string" && input.hp.trim().length > 0) {
    return { ok: false, code: "honeypot" };
  }

  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, code: "rating" };
  }

  const category = typeof input.category === "string" ? input.category : "";
  if (!(CATEGORIES as readonly string[]).includes(category)) {
    return { ok: false, code: "category" };
  }

  const rawMessage = typeof input.message === "string" ? input.message : "";
  const message = cleanText(rawMessage);
  if (message.length < 10) return { ok: false, code: "message_too_short" };
  if (message.length > 280) return { ok: false, code: "message_too_long" };

  let nickname = "Anonymous";
  if (typeof input.nickname === "string" && input.nickname.trim().length > 0) {
    nickname = cleanText(input.nickname).slice(0, 24);
    if (nickname.length > 24) return { ok: false, code: "nickname_too_long" };
    if (LINK_RE.test(nickname) || EMAIL_RE.test(nickname) || PHONE_RE.test(nickname) || IC_RE.test(nickname)) {
      return { ok: false, code: "link" };
    }
    if (containsProfanity(nickname)) return { ok: false, code: "language" };
  }

  // message content rules: specific patterns (email, IC, phone)
  // before the broad link rule so they get their own reason codes
  if (EMAIL_RE.test(message)) return { ok: false, code: "email" };
  if (IC_RE.test(message)) return { ok: false, code: "personal_id" };
  if (PHONE_RE.test(message)) return { ok: false, code: "phone" };
  if (LINK_RE.test(message)) return { ok: false, code: "link" };
  if (containsProfanity(message)) return { ok: false, code: "language" };
  if (isMostlyRepeated(message)) return { ok: false, code: "repeated" };

  const lang = input.lang === "ms" ? "ms" : "en";

  return { ok: true, value: { nickname, rating, category, message, lang } };
}

function containsProfanity(text: string): boolean {
  const lower = text.toLowerCase();
  return profanityList.some((word) => lower.includes(word));
}

/** True when one character (or short sequence) dominates the message. */
function isMostlyRepeated(text: string): boolean {
  const compact = text.replace(/\s/g, "");
  if (compact.length < 10) return false;
  const counts = new Map<string, number>();
  for (const ch of compact) {
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  const max = Math.max(...counts.values());
  // a single character making up 70%+ of the message
  if (max / compact.length >= 0.7) return true;
  // or a 1-3 char unit repeated to dominate
  for (const unit of [compact.slice(0, 1), compact.slice(0, 2), compact.slice(0, 3)]) {
    if (unit.length < 1) continue;
    const parts = compact.split(unit).length - 1;
    if (parts >= 4 && unit.length * parts / compact.length >= 0.6) return true;
  }
  return false;
}

/** Constant-time string comparison (admin token). */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // still do a comparison to keep timing uniform
    timingSafeEqual(bufA, bufA);
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}
