// Jupiter Swap API V2 — /build (Metis routing; per Jupiter docs "No swap fees are charged by Jupiter").
// Docs: https://developers.jup.ag/docs/api-reference/swap/build
// Keyless requests are allowed (rate-limited); set JUPITER_API_KEY to raise the limit.
import { cached } from './cache.js';
import { compileV0, setComputeUnitLimitIx } from './txv0.js';
import { simulateTx } from './solana.js';
import { assertSafeSwap } from './txguard.js';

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
    // monotonic clock: wall-clock jumps (or a frozen Date.now in the offline tests) can't stall the queue
    const wait = last + GAP - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = performance.now();
    return fn();
  });
  chain = run.catch(() => {});
  return run;
}

/** GET /build. Returns the parsed response or throws JupError (code 'no_route' when Jupiter finds none). */
export async function build({ inputMint, outputMint, amount, taker = QUOTE_TAKER, slippageBps, maxBytes }) {
  const q = new URLSearchParams({ inputMint, outputMint, amount: String(amount), taker });
  if (slippageBps !== undefined) q.set('slippageBps', String(slippageBps));
  if (maxBytes) q.set('maxBytes', String(maxBytes)); // see https://developers.jup.ag/docs/swap/advanced/reduce-transaction-size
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

const toIx = (ix) => ({ programId: ix.programId, accounts: ix.accounts, data: Buffer.from(ix.data, 'base64') });

/** Instructions of a Jupiter /build response, in transaction order (our own CU-limit instruction is added separately). */
export function swapInstructions(b) {
  return [
    ...(b.computeBudgetInstructions || []).filter((ix) => Buffer.from(ix.data, 'base64')[0] !== 0x02).map(toIx), // we set our own CU limit
    ...(b.setupInstructions || []).map(toIx),
    toIx(b.swapInstruction),
    ...(b.cleanupInstruction ? [toIx(b.cleanupInstruction)] : []),
    ...(b.otherInstructions || []).map(toIx),
    ...(b.tipInstruction ? [toIx(b.tipInstruction)] : []),
  ];
}

/**
 * Build an unsigned, fee-free swap transaction (SOL -> token) for `account` via Jupiter /build.
 * The transaction is assembled here as a v0 message with Jupiter's lookup tables, simulated to size the
 * compute-unit limit, and returned unsigned for the user's wallet to sign and send.
 * No platform fee is requested (no platformFeeBps / feeAccount).
 */
export async function buildSwapTx({ outputMint, account, lamports, slippageBps = 200, inputMint = WSOL }) {
  const MAX_TX = 1232;
  // Ask Metis for a route that fits a byte budget, leaving room for our compute-unit-limit instruction.
  // If the final transaction is still too large, lower the budget by the overflow and retry (Jupiter docs).
  let maxBytes = 1200;
  for (let attempt = 0; attempt < 3; attempt++) {
    const b = await build({ inputMint, outputMint, amount: lamports, taker: account, slippageBps, maxBytes });
    const body = swapInstructions(b);
    // Server-side check: no platform fee, only the expected programs used in the expected way (lib/txguard.js).
    assertSafeSwap({ payer: account, build: b, instructions: [setComputeUnitLimitIx(1), ...body] });
    const blockhash = b.blockhashWithMetadata.blockhash;
    const lookupTables = b.addressesByLookupTableAddress || {};
    const compile = (units) => compileV0({ payer: account, instructions: [setComputeUnitLimitIx(units), ...body], blockhash, lookupTables });

    const probe = compile(1_400_000);
    if (probe.size > MAX_TX) { maxBytes -= probe.size - MAX_TX + 16; continue; }

    // Size the CU limit from a simulation (as Jupiter recommends; max 1.4M).
    const sim = await simulateTx(probe.base64);
    if (sim.err) {
      const e = new JupError(400, `Swap simulation failed: ${JSON.stringify(sim.err)}`, 'simulation_failed');
      e.logs = sim.logs.slice(-8);
      throw e;
    }
    const units = Math.min(1_400_000, Math.ceil(sim.unitsConsumed * 1.2) + 1000);
    const tx = compile(units);
    return {
      transaction: tx.base64,
      inAmount: b.inAmount,
      outAmount: b.outAmount,
      minOut: b.otherAmountThreshold,
      slippageBps: b.slippageBps,
      priceImpactPct: Number(b.priceImpactPct || 0) * 100,
      route: (b.routePlan || []).map((r) => r.swapInfo?.label).filter(Boolean),
      computeUnits: units,
      size: tx.size,
    };
  }
  throw new JupError(400, 'Jupiter route does not fit in a single transaction', 'too_large');
}
