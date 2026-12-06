// GET /api/history?wallet=<pubkey> -> autopsy attestations this wallet wrote on-chain (Memo program)
import { attestationHistory, isValidAddress } from '../lib/solana.js';
import { send, query, param } from '../lib/http.js';
import { rateLimit } from '../lib/ratelimit.js';

export default async function handler(req, res) {
  const q = query(req);
  const lang = param(q.lang) === 'id' ? 'id' : 'en';
  const wallet = param(q.wallet).trim();
  if (!isValidAddress(wallet)) return send(res, 400, { error: lang === 'id' ? 'Alamat wallet tidak valid.' : 'Invalid wallet.', code: 'invalid_address' });
  const limited = rateLimit(req, lang);
  if (limited) return send(res, 429, { error: limited.message, code: 'rate_limited' }, { 'Retry-After': String(limited.retryAfter) });
  try {
    send(res, 200, { wallet, items: await attestationHistory(wallet) });
  } catch (e) {
    send(res, 502, { error: e.message });
  }
}
