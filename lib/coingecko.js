// CoinGecko API client (on-chain / GeckoTerminal endpoints + coins/markets).
// Data by CoinGecko API — https://www.coingecko.com/en/api
import { cached } from './cache.js';

const KEY = process.env.COINGECKO_API_KEY || '';
// "pro" (default) -> pro-api.coingecko.com + x-cg-pro-api-key
// "demo"           -> api.coingecko.com     + x-cg-demo-api-key
const TIER = (process.env.COINGECKO_API_TIER || 'pro').toLowerCase();
const BASE = TIER === 'demo' ? 'https://api.coingecko.com/api/v3' : 'https://pro-api.coingecko.com/api/v3';
const HEADER = TIER === 'demo' ? 'x-cg-demo-api-key' : 'x-cg-pro-api-key';

export class CGError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

async function cg(path, { ttl = 60_000, optional = false } = {}) {
  return cached(`cg:${path}`, ttl, async () => {
    if (!KEY) throw new CGError(500, 'COINGECKO_API_KEY belum di-set');
    const res = await fetch(BASE + path, { headers: { [HEADER]: KEY, accept: 'application/json' } });
    if (!res.ok) {
      if (optional) return null;
      const body = await res.text().catch(() => '');
      throw new CGError(res.status, `CoinGecko ${res.status}: ${body.slice(0, 200)}`);
    }
    return res.json();
  });
}

const NET = '/onchain/networks/solana';

/** GeckoTerminal token info: gt_score, holders distribution, mint/freeze authority, dev holding, socials. */
export const tokenInfo = (addr) => cg(`${NET}/tokens/${addr}/info`, { ttl: 120_000 });

/** Token market data + top pools (price, FDV, mcap, reserve, volume, txns, pool age). */
export const tokenWithPools = (addr) => cg(`${NET}/tokens/${addr}?include=top_pools`, { ttl: 60_000 });

/** Top holders with labels (paid plans; optional). */
export const topHolders = (addr) => cg(`${NET}/tokens/${addr}/top_holders`, { ttl: 300_000, optional: true });

/** Holder count history (paid plans; optional). */
export const holdersChart = (addr, days = 7) =>
  cg(`${NET}/tokens/${addr}/holders_chart?days=${days}`, { ttl: 600_000, optional: true });

/**
 * Last 300 trades (past 24h) of a pool. `token=<mint>` makes `kind` (buy/sell) relative to that token.
 * Docs: https://docs.coingecko.com/reference/pool-trades-contract-address
 */
export const poolTrades = (pool, token) =>
  cg(`${NET}/pools/${pool}/trades?token=${token}`, { ttl: 60_000, optional: true });

/** Many tokens at once (used for the "where are they now" view of historical analogs). */
export const tokensMulti = (addrs) => cg(`${NET}/tokens/multi/${addrs.join(',')}`, { ttl: 600_000, optional: true });

/** CoinGecko coin markets: ATH + drawdown from ATH. */
/** Coin categories (e.g. "Meme", "Decentralized Finance (DeFi)") — used to tell memecoins from project tokens. */
export const coinCategories = (id) =>
  cg(`/coins/${id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`, { ttl: 86_400_000, optional: true })
    .then((j) => j?.categories || null);

/** Aggregated USD + EUR (+ the peg currency, e.g. gbp) price of coins (peg check for stablecoins). https://docs.coingecko.com/reference/simple-price */
export const simplePrice = (ids, extra = null) =>
  cg(`/simple/price?ids=${ids.join(',')}&vs_currencies=usd,eur${extra && !['usd', 'eur'].includes(extra) ? `,${extra}` : ''}`, { ttl: 120_000, optional: true });

export const coinMarkets = (ids) =>
  cg(`/coins/markets?vs_currency=usd&ids=${ids.join(',')}&per_page=50`, { ttl: 600_000, optional: true });
