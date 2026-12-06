// GET /api/autopsy?address=<mint>  -> full autopsy JSON
import { autopsy } from '../lib/autopsy.js';
import { isValidAddress } from '../lib/solana.js';
import { send, query, param } from '../lib/http.js';
import { rateLimit } from '../lib/ratelimit.js';

export default async function handler(req, res) {
  const q = query(req);
  const lang = param(q.lang) === 'id' ? 'id' : 'en';
  const address = param(q.address).trim();
  // validated before anything else: an invalid mint never reaches CoinGecko
  if (!isValidAddress(address)) return send(res, 400, { error: lang === 'id' ? 'Alamat mint Solana tidak valid.' : 'Invalid Solana mint address.', code: 'invalid_address' });
  const limited = rateLimit(req, lang);
  if (limited) return send(res, 429, { error: limited.message, code: 'rate_limited' }, { 'Retry-After': String(limited.retryAfter) });
  try {
    const r = await autopsy(address, lang);
    send(res, 200, r, { 'Cache-Control': 's-maxage=60, stale-while-revalidate=120' });
  } catch (e) {
    send(res, e.status || 500, { error: e.message });
  }
}
