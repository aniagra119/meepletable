interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Lightweight zero-dependency per-IP fixed-window rate limiter with bounded memory.
 */
export class IpRateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private readonly timer: ReturnType<typeof setInterval>;

  constructor(
    private readonly maxEntries = 5000,
    sweepIntervalMs = 60_000,
  ) {
    this.timer = setInterval(() => this.sweep(Date.now()), sweepIntervalMs);
    this.timer.unref();
  }

  check(
    key: string,
    limit: number,
    windowMs: number,
    now = Date.now(),
  ): { allowed: boolean; retryAfterSec: number } {
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      if (this.buckets.size >= this.maxEntries && !existing) {
        this.sweep(now);
        if (this.buckets.size >= this.maxEntries) {
          const oldestKey = this.buckets.keys().next().value;
          if (oldestKey !== undefined) {
            this.buckets.delete(oldestKey);
          }
        }
      }
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, retryAfterSec: 0 };
    }

    if (existing.count >= limit) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    existing.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }

  sweep(now = Date.now()): void {
    for (const [k, v] of this.buckets) {
      if (v.resetAt <= now) {
        this.buckets.delete(k);
      }
    }
  }

  close(): void {
    clearInterval(this.timer);
    this.buckets.clear();
  }
}
