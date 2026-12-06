// POST /api/send { transaction: base64 } -> relays a wallet-signed tx to Solana (for wallets that only support signTransaction)
import { RPC_URL } from '../lib/solana.js';
import { send, readBody, query, param } from '../lib/http.js';
import { rateLimit } from '../lib/ratelimit.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  const limited = rateLimit(req, param(query(req).lang) === 'id' ? 'id' : 'en');
  if (limited) return send(res, 429, { error: limited.message, code: 'rate_limited' }, { 'Retry-After': String(limited.retryAfter) });
  try {
    const { transaction } = await readBody(req);
    if (!transaction || typeof transaction !== 'string' || transaction.length > 2000) return send(res, 400, { error: 'Invalid transaction' });
    const r = await fetch(RPC_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'sendTransaction', params: [transaction, { encoding: 'base64', preflightCommitment: 'confirmed' }] }),
    });
    const j = await r.json();
    if (j.error) {
      const err = j.error.data?.err;
      const noSol = err === 'AccountNotFound' || /insufficient|no record of a prior credit/i.test(JSON.stringify(j.error));
      return send(res, 400, { error: j.error.message, code: noSol ? 'no_sol' : 'rpc_error' });
    }
    send(res, 200, { signature: j.result });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
}
