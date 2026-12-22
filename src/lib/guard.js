// Request guards shared by the API routes.
//
// The limiter is best-effort: serverless instances do not share memory, so it
// blunts casual abuse and runaway client loops but is not a hard quota. For a
// real quota, put a shared store (e.g. Redis) behind the same interface.

const buckets = new Map();
const MAX_KEYS = 5000;

export function clientIp(req) {
  return (
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export function rateLimit(key, { limit, windowMs }) {
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);

  if (hits.length >= limit) {
    buckets.set(key, hits);
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - hits[0])) / 1000) };
  }

  hits.push(now);
  buckets.set(key, hits);

  if (buckets.size > MAX_KEYS) {
    for (const [k, v] of buckets) {
      if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
    }
  }
  return { ok: true };
}

// Browsers send Origin on cross-site POSTs. Reject those; requests with no
// Origin header (same-origin navigations, server-to-server) fall through to
// the rate limiter.
export function sameOrigin(req) {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}
