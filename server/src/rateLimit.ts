/**
 * Minimal in-memory fixed-window per-IP rate limiter. The app runs
 * behind a Cloudflare Tunnel (app.set("trust proxy", 1)), so
 * req.ip is the real client IP from X-Forwarded-For.
 */

type Window = { count: number; resetAt: number };

export class RateLimiter {
  private windows = new Map<string, Window>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number
  ) {}

  /** true when the request is allowed; false when over the limit. */
  allow(key: string, now = Date.now()): boolean {
    const win = this.windows.get(key);
    if (!win || win.resetAt <= now) {
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    if (win.count >= this.limit) return false;
    win.count++;
    return true;
  }

  /** true when one more request would be allowed. Does not count it. */
  check(key: string, now = Date.now()): boolean {
    const win = this.windows.get(key);
    if (!win || win.resetAt <= now) return true;
    return win.count < this.limit;
  }

  /** Periodically drop expired windows so the map does not grow forever. */
  sweep(now = Date.now()): void {
    for (const [key, win] of this.windows) {
      if (win.resetAt <= now) this.windows.delete(key);
    }
  }
}

export function minuteLimiter(limit: number): RateLimiter {
  const limiter = new RateLimiter(limit, 60_000);
  const timer = setInterval(() => limiter.sweep(), 60_000);
  timer.unref?.();
  return limiter;
}
