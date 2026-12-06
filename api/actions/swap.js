// Solana Action: swap SOL -> token through Jupiter (Swap API v2 /build, Metis routing, no fees).
// GET  /api/actions/swap?address=<mint>            -> Action metadata (same gating as the autopsy Blink)
// POST /api/actions/swap?address=<mint>&amount=<SOL>[&confirm=yes]  body { account } -> unsigned v0 swap transaction
import { autopsy } from '../../lib/autopsy.js';
import { isValidAddress } from '../../lib/solana.js';
import { buildSwapTx } from '../../lib/jupiter.js';
import { swapPolicy, swapPolicyText, SWAP_MIN_SOL, SWAP_MAX_SOL } from '../../lib/swappolicy.js';
import { ACTION_HEADERS, send, baseUrl, readBody, query, param } from '../../lib/http.js';
import { rateLimit } from '../../lib/ratelimit.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') { res.writeHead(204, ACTION_HEADERS); return res.end(); }
  const q = query(req);
  const lang = param(q.lang) === 'id' ? 'id' : 'en';
  const t = (id, en) => (lang === 'id' ? id : en);
  const address = param(q.address).trim();
  if (!isValidAddress(address)) return send(res, 400, { message: t('Mint address tidak valid', 'Invalid mint address') }, ACTION_HEADERS);
  const limited = rateLimit(req, lang);
  if (limited) return send(res, 429, { message: limited.message }, { ...ACTION_HEADERS, 'Retry-After': String(limited.retryAfter) });

  try {
    if (req.method === 'GET') {
      // Swap is offered inside the autopsy Blink so users always see the report first.
      res.statusCode = 302;
      for (const [k, v] of Object.entries(ACTION_HEADERS)) res.setHeader(k, v);
      res.setHeader('Location', `${baseUrl(req)}/api/actions/autopsy?address=${address}&lang=${lang}`);
      return res.end();
    }
    if (req.method !== 'POST') return send(res, 405, { message: 'Method not allowed' }, ACTION_HEADERS);

    const body = await readBody(req);
    if (!body.account || !isValidAddress(body.account)) return send(res, 400, { message: t('Akun wallet tidak valid', 'Invalid wallet account') }, ACTION_HEADERS);
    const rawAmount = param(q.amount).trim().replace(',', '.');
    const amount = /^\d+(\.\d+)?$/.test(rawAmount) ? Number(rawAmount) : NaN; // plain decimal only (no 1e3, 0x10, Infinity)
    if (!Number.isFinite(amount) || amount < SWAP_MIN_SOL || amount > SWAP_MAX_SOL) {
      return send(res, 400, { message: t(`Jumlah harus antara ${SWAP_MIN_SOL} dan ${SWAP_MAX_SOL} SOL`, `Amount must be between ${SWAP_MIN_SOL} and ${SWAP_MAX_SOL} SOL`) }, ACTION_HEADERS);
    }

    // Re-check the token server-side: the UI can be bypassed, the policy can't.
    const r = await autopsy(address, lang);
    const p = swapPolicy(r);
    if (!p.allowed) return send(res, 403, { message: swapPolicyText(p, r, lang) }, ACTION_HEADERS);
    const confirmed = ['yes', 'true', 'on', '1'].includes(String(param(q.confirm) || body.data?.confirm || '').toLowerCase());
    if (p.needsConfirm && !confirmed) {
      return send(res, 400, { message: t(`Token ini berisiko ${r.risk.level} (${r.risk.value}/100). Centang konfirmasi risiko dulu untuk melanjutkan.`, `This token is ${r.risk.level} risk (${r.risk.value}/100). Tick the risk confirmation to continue.`) }, ACTION_HEADERS);
    }

    const lamports = Math.round(amount * 1e9);
    const s = await buildSwapTx({ outputMint: address, account: body.account, lamports });
    const decimals = r.onchain?.decimals ?? null;
    const outTokens = decimals !== null ? Number(s.outAmount) / 10 ** decimals : null;
    const minTokens = decimals !== null ? Number(s.minOut) / 10 ** decimals : null;
    const fmt = (v) => (v === null ? '?' : v.toLocaleString('en-US', { maximumFractionDigits: v < 1 ? 6 : 2 }));
    return send(res, 200, {
      type: 'transaction',
      transaction: s.transaction,
      message: t(
        `Swap ${amount} SOL → ~${fmt(outTokens)} ${r.token.symbol} via Jupiter (${s.route.join(' → ')}). Minimal diterima ${fmt(minTokens)} (slippage ${s.slippageBps / 100}%). Tanpa fee tambahan.`,
        `Swap ${amount} SOL → ~${fmt(outTokens)} ${r.token.symbol} via Jupiter (${s.route.join(' → ')}). Minimum received ${fmt(minTokens)} (${s.slippageBps / 100}% slippage). No extra fees.`,
      ),
      swap: { amountSol: amount, outAmount: s.outAmount, minOut: s.minOut, route: s.route, priceImpactPct: s.priceImpactPct, computeUnits: s.computeUnits },
    }, ACTION_HEADERS);
  } catch (e) {
    const msg = e.code === 'unsafe_tx'
      ? t('Swap ditolak: transaksi dari Jupiter memuat instruksi atau biaya yang tidak diharapkan, jadi tidak dikirim ke wallet.', "Swap refused: Jupiter's transaction contained an unexpected instruction or fee, so it was not sent to your wallet.")
      : e.code === 'simulation_failed'
      ? t('Simulasi swap gagal — pastikan saldo SOL cukup untuk jumlah swap + biaya jaringan.', 'Swap simulation failed — make sure you have enough SOL for the amount plus network fees.')
      : e.code === 'no_route' ? t('Jupiter tidak menemukan rute untuk jumlah ini.', 'Jupiter found no route for this amount.')
        : e.code === 'rate_limited' ? t('Jupiter sedang sibuk, coba lagi sebentar.', 'Jupiter is busy, please try again in a moment.')
          : e.message;
    send(res, e.code ? 400 : (e.status || 500), { message: msg }, ACTION_HEADERS);
  }
}
