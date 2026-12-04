// GET /api/history?wallet=<pubkey> -> autopsy attestations this wallet wrote on-chain (Memo program)
import { attestationHistory, isValidAddress } from '../lib/solana.js';
import { send, query } from '../lib/http.js';

export default async function handler(req, res) {
  const { wallet } = query(req);
  if (!wallet || !isValidAddress(wallet)) return send(res, 400, { error: 'Invalid wallet.' });
  try {
    send(res, 200, { wallet, items: await attestationHistory(wallet) });
  } catch (e) {
    send(res, 502, { error: e.message });
  }
}
