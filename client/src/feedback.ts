/**
 * Feedback API client + types, and the device-side gentle post
 * counter (afiat.feedbackPosted, count only - never content).
 */

export type FeedbackItem = {
  id: string;
  nickname: string;
  rating: number;
  category: string;
  message: string;
  lang: string;
  createdAt: string;
};

export type FeedbackListResponse = {
  items: FeedbackItem[];
  stats: { count: number; average: number };
  nextCursor?: string;
  configured?: boolean;
};

export type FeedbackRejection = {
  reason: string;
  message: string;
};

export async function fetchFeedback(
  limit = 20,
  cursor?: string
): Promise<FeedbackListResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  const res = await fetch(`/api/feedback?${params.toString()}`);
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as FeedbackRejection | null;
    throw new Error(data?.reason ?? "list failed");
  }
  return (await res.json()) as FeedbackListResponse;
}

export async function postFeedback(
  body: {
    nickname?: string;
    rating: number;
    category: string;
    message: string;
    lang: string;
    hp?: string;
  },
  signal?: AbortSignal
): Promise<FeedbackItem> {
  const res = await fetch("/api/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as FeedbackRejection | null;
    const err = new Error(data?.reason ?? "post failed") as Error & {
      reason?: string;
      humanMessage?: string;
    };
    err.reason = data?.reason;
    err.humanMessage = data?.message;
    throw err;
  }
  return (await res.json()) as FeedbackItem;
}

export async function reportFeedback(id: string): Promise<void> {
  const res = await fetch(`/api/feedback/${id}/report`, { method: "POST" });
  if (!res.ok) {
    throw new Error("report failed");
  }
}

// ---------- device-side gentle limit (count only) ----------

const KEY = "afiat.feedbackPosted";

export function getPostedCount(): number {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return typeof parsed === "number" ? parsed : 0;
  } catch {
    return 0;
  }
}

export function incrementPostedCount(): void {
  try {
    window.localStorage.setItem(KEY, String(getPostedCount() + 1));
  } catch {
    // best-effort
  }
}

// ---------- pure helpers ----------

/** Relative time in EN or BM ("2 days ago" / "2 hari lalu"). */
export function relativeTime(
  iso: string,
  lang: "en" | "ms",
  now: Date = new Date()
): string {
  const then = new Date(iso);
  const seconds = Math.max(0, Math.floor((now.getTime() - then.getTime()) / 1000));

  if (seconds < 60) return lang === "ms" ? "baru sahaja" : "just now";

  // largest unit first
  const divisors: [number, number, string, string][] = [
    [Infinity, 31536000, "year", "tahun"],
    [31536000, 2592000, "month", "bulan"],
    [2592000, 86400, "day", "hari"],
    [86400, 3600, "hour", "jam"],
    [3600, 60, "minute", "minit"],
  ];

  for (const [limit, divisor, en, ms] of divisors) {
    const value = Math.floor(seconds / divisor);
    if (value >= 1 && seconds < limit) {
      if (lang === "ms") {
        return `${value} ${ms} lalu`;
      }
      return `${value} ${en}${value === 1 ? "" : "s"} ago`;
    }
  }
  return lang === "ms" ? "baru sahaja" : "just now";
}

/** Client-side pre-validation mirroring the server rules. */
export function validateLocally(input: {
  message: string;
  rating: number;
}): { ok: true } | { ok: false; key: string } {
  const message = input.message.replace(/\s+/g, " ").trim();
  if (message.length < 10) return { ok: false, key: "fb.error.message_too_short" };
  if (message.length > 280) return { ok: false, key: "fb.error.message_too_long" };
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return { ok: false, key: "fb.error.rating" };
  }
  return { ok: true };
}
