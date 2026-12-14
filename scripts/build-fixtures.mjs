#!/usr/bin/env node
// Build offline test fixtures: run the real autopsy (EN + ID + Blink) for ~20 random Solana tokens from
// CoinGecko trending_pools / new_pools plus a fixed set, and save EVERY raw API response it needed
// (CoinGecko, Solana RPC, Jupiter) to test/fixtures/<label>-<mint>.json together with the snapshot date.
//
//   set -a && . ./.env.local && set +a      # COINGECKO_API_KEY (+ optional JUPITER_API_KEY, SOLANA_RPC_URL)
//   node scripts/build-fixtures.mjs [--random 20] [--seed 42]
//   node scripts/build-fixtures.mjs --only USDS,USDe,PYUSD   # (re)record just these fixed tokens, keep all other fixtures
//
// Never edit a fixture by hand: the tests only mean something because the inputs are untouched API responses.
// To refresh, re-run this script (it replaces every fixture). API keys are sent in headers and never stored;
// the script refuses to write a file that looks like it contains one.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startRecording, freezeNow, blinkGet, assertNoSecrets } from '../test/support/replay.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'test', 'fixtures');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const RANDOM_N = Number(arg('random', 20));
let seed = Number(arg('seed', Date.now() % 2 ** 31));

export const FIXED = {
  CARDS: 'CARDSccUMFKoPRZxt5vt3ksUbxEFEcnZ3H2pd3dKxYjp',
  BB84: 'BB843oCDKgqZyQXiGfF5RAHF1ZYsEBQx8oxGq5dPZqHq',
  'P=NIS': '8qaUqpEvLPLL7Yy8Qrh9U3Bm2XfQgaHRRSc3iDe7pump',
  QI: '8TiMkgvsrat9tM2esko8zVTt99LZLpefUM4SnZaziXaQ',
  STONK: '6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx',
  PYUSD: '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo',
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  BONK: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  LIBRA: 'Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU', // rug, used by the holder-endpoint 401 test
  JUP: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  USDT: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  // stablecoins detected from CoinGecko data (category + peg), not from lib/issuers.js
  USD1: 'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB',
  USDS: 'USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA',
  USDP: 'HVbpJAQGNpkgBaYBZQBR1t7yFdvaYVp2vCQQfKKEN4tM',
  FDUSD: '9zNQRsGLjNKwCUU5Gq5LR8beUCPzQMVMqKAi3SSZh54u',
  USDe: 'DEkqHyPN7GMRJ5cArtQFAWefqbZb33Hyf6s5iCwjEonT',
  USX: '6FrrzDk5mQARGc1TDYoyVnSyRdds1t4PbtohCD6p3tgG',
  EURCV: 'DghpMkatCiUsofbTmid3M3kAbDTPqDwKiYHnudXeGG52',
  EURC: 'HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr',
  // non-USD/EUR pegs read from CoinGecko "<CODE> Stablecoin" categories; BRZ has no such category (scored normally)
  VCHF: 'AhhdRu5YZdjVkKR3wbnUDaymVQL2ucjMQ63sZ3LFHsch',
  tGBP: '2zMqyX4AYCk6mgy5UZ2S7zUaLxwERhK5WjqDzkPPbSpW',
  XSGD: '71S9cppWipeUEQDFngYwxjoxB6Sz1MUqX72byLsVYJqy',
  GYEN: 'Crn4x1Y2HUKko7ox2EZMT6N2t2ZyH7eKtwkBGVnhEq1g',
  BRZ: 'BRZbFNQDcWLfcdHmAkqEVnLHCAWKTRf6eHyEaWdZp3JN',
  // tokenized commodities / stocks / ETFs, detected from CoinGecko "Tokenized ..." categories
  PAXG: '5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW',
  XAUT0: 'AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P',
  NVDAX: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
  TSLAON: 'KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo',
  SECZ: '5VzwKkvynPJzcgwhBe7ESEyNgqMbo15yBu7Sehssd9ED',
};
const ONLY = arg('only', '') ? arg('only').split(',').map((x) => x.trim()).filter(Boolean) : null;
if (ONLY) for (const l of ONLY) if (!FIXED[l]) { console.error(`--only: unknown fixed token ${l}`); process.exit(1); }
// Quote assets that show up as the base token of some pools; they're not interesting as random picks.
const SKIP = new Set(['So11111111111111111111111111111111111111112', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', ...Object.values(FIXED)]);

if (!process.env.COINGECKO_API_KEY) { console.error('COINGECKO_API_KEY is not set (load .env.local first).'); process.exit(1); }

const { autopsy } = await import('../lib/autopsy.js');
const { clearCache } = await import('../lib/cache.js');
const { default: blinkHandler } = await import('../api/actions/autopsy.js');

// ---------------------------------------------------------------- random candidates
const rand = () => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return seed / 2 ** 31; };
async function poolList(endpoint) {
  const tier = (process.env.COINGECKO_API_TIER || 'pro').toLowerCase();
  const base = tier === 'demo' ? 'https://api.coingecko.com/api/v3' : 'https://pro-api.coingecko.com/api/v3';
  const header = tier === 'demo' ? 'x-cg-demo-api-key' : 'x-cg-pro-api-key';
  const out = [];
  for (const page of [1, 2]) {
    let res = null;
    for (let attempt = 1; attempt <= 3 && !res; attempt++) {
      try { res = await fetch(`${base}/onchain/networks/solana/${endpoint}?page=${page}`, { headers: { [header]: process.env.COINGECKO_API_KEY } }); }
      catch (e) { console.log(`  retry ${endpoint} p${page} (${e.cause?.code || e.message})`); await new Promise((r) => setTimeout(r, 1500 * attempt)); }
    }
    if (!res?.ok) break;
    for (const p of (await res.json()).data || []) {
      const id = p.relationships?.base_token?.data?.id || '';
      out.push({ address: id.replace(/^solana_/, ''), pool: p.attributes?.name, origin: endpoint });
    }
  }
  return out;
}
const seen = new Set();
const candidates = ONLY ? [] : [...(await poolList('trending_pools')), ...(await poolList('new_pools'))]
  .filter((c) => c.address && !SKIP.has(c.address) && !seen.has(c.address) && seen.add(c.address));
for (let i = candidates.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [candidates[i], candidates[j]] = [candidates[j], candidates[i]]; }
console.log(`${candidates.length} random candidates from trending_pools + new_pools`);

// ---------------------------------------------------------------- record
async function record(address, origin, hint) {
  clearCache();
  const snapshotAtMs = Date.now();
  const unfreeze = freezeNow(snapshotAtMs);
  const rec = startRecording();
  let r;
  try {
    r = await autopsy(address, 'en');
    await autopsy(address, 'id');
    await blinkGet(blinkHandler, address, 'en');
    await blinkGet(blinkHandler, address, 'id');
  } finally {
    rec.restore();
    unfreeze();
  }
  const label = (r.token.symbol || hint || address.slice(0, 6)).replace(/[^A-Za-z0-9=_-]/g, '_').slice(0, 20) || address.slice(0, 6);
  const requests = [...rec.entries.values()].sort((a, b) => a.key.localeCompare(b.key));
  const fixture = {
    _note: 'Generated by scripts/build-fixtures.mjs. Raw API responses; DO NOT EDIT BY HAND. Re-run the script to refresh.',
    snapshotAt: new Date(snapshotAtMs).toISOString(),
    snapshotAtMs,
    address,
    label,
    origin,
    requestCounts: requests.reduce((m, q) => ({ ...m, [q.kind]: (m[q.kind] || 0) + 1 }), {}),
    requests,
  };
  const text = JSON.stringify(fixture);
  assertNoSecrets(text);
  const file = path.join(OUT, `${label}-${address}.json`);
  fs.writeFileSync(file, `${text}\n`);
  console.log(`  ✓ ${label.padEnd(12)} ${origin.padEnd(14)} risk ${r.risk.value} ${r.risk.levelKey.padEnd(8)} ${requests.length} responses, ${(text.length / 1024).toFixed(0)} KB`);
}

fs.mkdirSync(OUT, { recursive: true });
if (ONLY) { // replace only the selected fixtures
  for (const f of fs.readdirSync(OUT)) if (ONLY.some((l) => f.endsWith(`-${FIXED[l]}.json`))) fs.unlinkSync(path.join(OUT, f));
} else for (const f of fs.readdirSync(OUT)) if (f.endsWith('.json')) fs.unlinkSync(path.join(OUT, f));

for (const [label, address] of Object.entries(FIXED).filter(([l]) => !ONLY || ONLY.includes(l))) {
  try { await record(address, 'fixed', label); } catch (e) { console.log(`  ✗ ${label}: ${e.message}`); }
}
let got = 0;
for (const c of candidates) {
  if (got >= RANDOM_N) break;
  try { await record(c.address, c.origin, c.pool?.split(' / ')[0]); got++; } catch (e) { console.log(`  ✗ ${c.address} (${c.pool}): ${e.message}`); }
}
console.log(`done: ${ONLY ? ONLY.length : Object.keys(FIXED).length} fixed + ${got} random fixtures in ${path.relative(ROOT, OUT)}`);
