// Simple per-IP rate limit (fixed 1-minute window, in memory, no dependencies).
// On Vercel each function instance keeps its own counters, so this is a best-effort brake against a single client
// hammering the API (and the CoinGecko quota), not a global quota. Requests answered from the CDN cache
// (Cache-Control s-maxage on /api/autopsy) never reach the function and are not counted.
export const RATE_LIMIT_PER_MIN = 30;
const WINDOW_MS = 60_000;
const hits = new Map(); // ip -> { n, reset }

/** Client IP from Vercel / proxy headers, or the socket. null for in-process calls (tests) -> not limited. */
export function clientIp(req) {
  const h = req.headers || {};
  const first = (v) => (Array.isArray(v) ? v[0] : v || '').split(',')[0].trim();
  return first(h['x-vercel-forwarded-for']) || first(h['x-real-ip']) || first(h['x-forwarded-for']) || req.socket?.remoteAddress || null;
}

/**
 * @returns null when allowed, otherwise { status: 429, retryAfter, message } (message in EN or ID).
 */
export function rateLimit(req, lang = 'en', { limit = RATE_LIMIT_PER_MIN, now = Date.now() } = {}) {
  const ip = clientIp(req);
  if (!ip) return null;
  if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k); // keep memory bounded
  let e = hits.get(ip);
  if (!e || e.reset <= now) { e = { n: 0, reset: now + WINDOW_MS }; hits.set(ip, e); }
  e.n++;
  if (e.n <= limit) return null;
  const retryAfter = Math.max(1, Math.ceil((e.reset - now) / 1000));
  return {
    status: 429,
    retryAfter,
    message: lang === 'id'
      ? `Terlalu banyak permintaan: maksimal ${limit} per menit dari satu alamat IP. Coba lagi dalam ${retryAfter} detik.`
      : `Too many requests: at most ${limit} per minute from one IP address. Try again in ${retryAfter} s.`,
  };
}

export const resetRateLimit = () => hits.clear();
