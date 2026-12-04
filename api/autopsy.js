// GET /api/autopsy?address=<mint>  -> full autopsy JSON
import { autopsy } from '../lib/autopsy.js';
import { isValidAddress } from '../lib/solana.js';
import { send, query } from '../lib/http.js';

export default async function handler(req, res) {
  const { address, lang } = query(req);
  if (!address || !isValidAddress(address.trim())) return send(res, 400, { error: lang === 'id' ? 'Alamat mint Solana tidak valid.' : 'Invalid Solana mint address.', code: 'invalid_address' });
  try {
    const r = await autopsy(address.trim(), lang);
    send(res, 200, r, { 'Cache-Control': 's-maxage=60, stale-while-revalidate=120' });
  } catch (e) {
    send(res, e.status || 500, { error: e.message });
  }
}
