#!/usr/bin/env node
// Snapshot of how every CoinGecko stablecoin with a Solana mint exits through Jupiter, for stablecoin peer cards.
//   set -a && . ./.env.local && set +a && node scripts/build-stable-peers.mjs
// Writes lib/stable-peers.js (GENERATED, do not edit by hand):
//   - scanned: how many stablecoins (CoinGecko category "stablecoins" with a Solana platform address) were checked
//   - counts per Jupiter exit status (ok / no_sell_route / no_buy_route / unavailable)
//   - peers: full profile of every stablecoin Jupiter can buy but can't sell back (status no_sell_route)
// Data: CoinGecko /coins/markets?category=stablecoins, /coins/list?include_platform=true, /coins/{id};
// GeckoTerminal on-chain token + info endpoints (via CoinGecko API); Jupiter Swap API /build ($100 USDC round trip).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = process.env.COINGECKO_API_KEY;
if (!KEY) { console.error('COINGECKO_API_KEY is not set (load .env.local first).'); process.exit(1); }
const TIER = (process.env.COINGECKO_API_TIER || 'pro').toLowerCase();
const BASE = TIER === 'demo' ? 'https://api.coingecko.com/api/v3' : 'https://pro-api.coingecko.com/api/v3';
const HDR = { [TIER === 'demo' ? 'x-cg-demo-api-key' : 'x-cg-pro-api-key']: KEY };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cg = async (p) => {
  for (let a = 1; a <= 3; a++) {
    try { const r = await fetch(BASE + p, { headers: HDR }); if (r.ok) return r.json(); } catch {}
    await sleep(1500 * a);
  }
  return null;
};
const { roundTrip } = await import('../lib/jupiter.js');
const { clearCache } = await import('../lib/cache.js');
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

// ---------------------------------------------------------------- every stablecoin with a Solana mint
const markets = [];
for (let page = 1; page <= 4; page++) {
  const r = await cg(`/coins/markets?vs_currency=usd&category=stablecoins&per_page=250&page=${page}`);
  if (!Array.isArray(r) || !r.length) break;
  markets.push(...r);
}
const list = (await cg('/coins/list?include_platform=true')) || [];
const solMint = new Map(list.map((c) => [c.id, c.platforms?.solana || null]));
const coins = markets.map((m) => ({ id: m.id, symbol: m.symbol.toUpperCase(), name: m.name, mint: solMint.get(m.id), mcapUsd: m.market_cap || null }))
  .filter((c) => c.mint && c.mint !== USDC); // USDC is the round-trip quote asset itself
console.log(`${markets.length} CoinGecko stablecoins, ${coins.length} with a Solana mint (USDC excluded: it is the quote asset)`);

// ---------------------------------------------------------------- Jupiter $100 round trip, retried when rate limited
const exits = [];
for (const c of coins) {
  let r;
  for (let a = 0; a < 5; a++) {
    clearCache();
    r = await roundTrip(c.mint, 100).catch((e) => ({ status: 'unavailable', error: e.message }));
    if (!(r.status === 'unavailable' && /too many|429|rate/i.test(r.error || ''))) break;
    await sleep(3000 * (a + 1));
  }
  exits.push({ ...c, status: r.status, buyRoute: r.buyRoute || null });
  process.stdout.write(r.status === 'ok' ? '.' : `[${c.symbol}:${r.status}]`);
  await sleep(700);
}
console.log();
const counts = exits.reduce((m, x) => ((m[x.status] = (m[x.status] || 0) + 1), m), {});

// ---------------------------------------------------------------- profiles of the "buy but no sell" stablecoins
const NET = '/onchain/networks/solana';
const peers = [];
for (const c of exits.filter((x) => x.status === 'no_sell_route')) {
  const [coin, tok, info] = await Promise.all([
    cg(`/coins/${c.id}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`),
    cg(`${NET}/tokens/${c.mint}?include=top_pools`),
    cg(`${NET}/tokens/${c.mint}/info`),
  ]);
  const cats = coin?.categories || [];
  const pools = (tok?.included || []).filter((x) => x.type === 'pool');
  peers.push({
    id: c.id, symbol: c.symbol, name: c.name, mint: c.mint, buyRoute: c.buyRoute,
    peg: cats.includes('EUR Stablecoin') ? 'EUR' : cats.includes('USD Stablecoin') ? 'USD' : null,
    backing: cats.some((x) => /synthetic|algorithmic|crypto-backed|yield-bearing|delta.neutral/i.test(x)) ? 'synthetic' : cats.some((x) => /fiat-backed/i.test(x)) ? 'fiat' : 'unclassified',
    backingCategory: cats.find((x) => /synthetic|yield-bearing|algorithmic|crypto-backed|fiat-backed/i.test(x)) || null,
    priceUsd: coin?.market_data?.current_price?.usd ?? null,
    mcapUsd: coin?.market_data?.market_cap?.usd ?? c.mcapUsd,
    chains: Object.keys(coin?.platforms || {}).filter(Boolean).length,
    solanaLiquidityUsd: pools.reduce((s, p) => s + (Number(p.attributes?.reserve_in_usd) || 0), 0),
    solanaPools: pools.length,
    holders: info?.data?.attributes?.holders?.count ?? null,
    homepage: coin?.links?.homepage?.find(Boolean) || null,
  });
}

const out = {
  measuredAt: new Date().toISOString(),
  method: 'Jupiter Swap API /build: buy $100 of the token with USDC, then quote selling exactly that amount back to USDC',
  scanned: coins.length,
  counts,
  peers,
};
const file = path.join(ROOT, 'lib', 'stable-peers.js');
fs.writeFileSync(file, `// GENERATED by scripts/build-stable-peers.mjs on ${out.measuredAt}. Do not edit by hand.\n`
  + '// Real data: CoinGecko API (stablecoin category, Solana platform addresses, market data), GeckoTerminal on-chain\n'
  + '// endpoints via the CoinGecko API (Solana pools, holders), Jupiter Swap API /build ($100 USDC round trip).\n'
  + `export const STABLE_PEERS = ${JSON.stringify(out, null, 1)};\n`);
console.log(`counts: ${JSON.stringify(counts)} | no-sell-route peers: ${peers.map((p) => p.symbol).join(', ') || 'none'} -> ${path.relative(ROOT, file)}`);
