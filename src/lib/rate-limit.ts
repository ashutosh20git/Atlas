// Sliding-window rate limiter kept in memory. It limits per server instance only; a
// deployment with many instances should move this to a shared store (see README).

const MAX_KEYS = 10_000;

export function createLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  const hits = new Map<string, number[]>();

  // Keep memory bounded without letting a flood of new keys reset anyone who is blocked:
  // drop expired entries first, then keys still under their limit. Blocked keys stay.
  function prune(now: number) {
    for (const [k, ts] of hits) if (ts.every((t) => now - t >= windowMs)) hits.delete(k);
    if (hits.size <= MAX_KEYS) return;
    for (const [k, ts] of hits) {
      if (hits.size <= MAX_KEYS * 0.9) break;
      if (ts.filter((t) => now - t < windowMs).length < limit) hits.delete(k);
    }
  }

  return {
    check(key: string, now = Date.now()): boolean {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.set(key, recent);
      if (hits.size > MAX_KEYS) prune(now);
      return true;
    },
  };
}
