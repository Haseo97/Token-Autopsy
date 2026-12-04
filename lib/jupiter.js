// Jupiter Swap API V2 — /build (Metis routing; per Jupiter docs "No swap fees are charged by Jupiter").
// Docs: https://developers.jup.ag/docs/api-reference/swap/build
// Keyless requests are allowed (rate-limited); set JUPITER_API_KEY to raise the limit.
import { cached } from './cache.js';

const BASE = process.env.JUPITER_API_BASE || 'https://api.jup.ag/swap/v2';
const KEY = process.env.JUPITER_API_KEY || '';
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const WSOL = 'So11111111111111111111111111111111111111112';
// Any valid wallet works as `taker` for quote-only calls; nothing is signed or sent.
const QUOTE_TAKER = process.env.JUPITER_QUOTE_TAKER || '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';

export class JupError extends Error {
  constructor(status, msg, code) { super(msg); this.status = status; this.code = code; }
}

// Keyless limit is 0.5 RPS: serialize calls and keep them >= 2.1 s apart (per instance).
let chain = Promise.resolve();
let last = 0;
const GAP = KEY ? 300 : 2100;
function throttled(fn) {
  const run = chain.then(async () => {
    const wait = last + GAP - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    return fn();
  });
  chain = run.catch(() => {});
  return run;
}

/** GET /build. Returns the parsed response or throws JupError (code 'no_route' when Jupiter finds none). */
export async function build({ inputMint, outputMint, amount, taker = QUOTE_TAKER, slippageBps }) {
  const q = new URLSearchParams({ inputMint, outputMint, amount: String(amount), taker });
  if (slippageBps !== undefined) q.set('slippageBps', String(slippageBps));
  return throttled(async () => {
    let res;
    try {
      res = await fetch(`${BASE}/build?${q}`, { headers: KEY ? { 'x-api-key': KEY } : {}, signal: AbortSignal.timeout(12_000) });
    } catch (e) {
      throw new JupError(504, `Jupiter unreachable: ${e.message}`, 'unreachable');
    }
    const text = await res.text();
    let j;
    try { j = JSON.parse(text); } catch { j = { error: text.slice(0, 200) }; }
    if (!res.ok) {
      const msg = j.error || j.message || `HTTP ${res.status}`;
      const code = /no route|not tradable|could not find any route|TOKEN_NOT_TRADABLE/i.test(`${msg} ${j.errorCode || ''}`) ? 'no_route'
        : res.status === 429 ? 'rate_limited' : 'error';
      throw new JupError(res.status, msg, code);
    }
    return j;
  });
}

/**
 * Exit check: quote buying $amountUsd of the token with USDC, then selling exactly what you'd receive back to USDC.
 * Quote only — nothing is signed. Cached 60 s per token.
 */
export function roundTrip(mint, amountUsd = 100) {
  return cached(`jup-rt:${mint}:${amountUsd}`, 60_000, async () => {
    const usdcIn = Math.round(amountUsd * 1e6);
    const out = { amountUsd, inputMint: USDC, checkedAt: new Date().toISOString() };
    let buy;
    try {
      buy = await build({ inputMint: USDC, outputMint: mint, amount: usdcIn, slippageBps: 100 });
    } catch (e) {
      return { ...out, status: e.code === 'no_route' ? 'no_buy_route' : 'unavailable', error: e.message };
    }
    const tokens = buy.outAmount;
    const buyRoute = (buy.routePlan || []).map((r) => r.swapInfo?.label).filter(Boolean);
    let sell;
    try {
      sell = await build({ inputMint: mint, outputMint: USDC, amount: tokens, slippageBps: 100 });
    } catch (e) {
      return { ...out, status: e.code === 'no_route' ? 'no_sell_route' : 'unavailable', error: e.message, tokensReceived: tokens, buyRoute };
    }
    const backUsd = Number(sell.outAmount) / 1e6;
    return {
      ...out,
      status: 'ok',
      tokensReceived: tokens,
      backUsd,
      lossUsd: amountUsd - backUsd,
      lossPct: ((amountUsd - backUsd) / amountUsd) * 100,
      buyImpactPct: Number(buy.priceImpactPct || 0) * 100,
      sellImpactPct: Number(sell.priceImpactPct || 0) * 100,
      buyRoute,
      sellRoute: (sell.routePlan || []).map((r) => r.swapInfo?.label).filter(Boolean),
    };
  });
}
