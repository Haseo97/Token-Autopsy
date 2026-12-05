// Build analog feature profiles from REAL data — no hand-typed numbers.
//
//   node scripts/build-analogs.mjs            (reads CASES from lib/analogs.js, writes lib/analog-profiles.js)
//
// Inputs (CASES in lib/analogs.js): per case the mint, a reference date (`asOf`: the defining event for rugs /
// unlocks, or "snapshot" for survivors) and the public sources (URL + quote) for the narrative and dates.
// Every numeric feature is fetched here and stored with its provenance:
//   - CoinGecko on-chain: token info (top-10 %, holder count, dev %, GT score, mint/freeze flags),
//     top pools (liquidity, first pool date, DEX ids), holders_chart (holder count at `asOf`, from Oct 2024)
//   - CoinGecko coins: market_chart/range around `asOf` (price, market cap, 24h change), coins/markets (ATH)
//   - Solana RPC: mint account (authorities, Token-2022 extensions)
// Requires COINGECKO_API_KEY (+ COINGECKO_API_TIER) in .env.local or the environment.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['.env.local', '.env']) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const KEY = process.env.COINGECKO_API_KEY;
if (!KEY) throw new Error('COINGECKO_API_KEY missing');
const PRO = (process.env.COINGECKO_API_TIER || 'pro') !== 'demo';
const BASE = PRO ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
const HDR = { [PRO ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key']: KEY };
const RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const NET = '/onchain/networks/solana';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const DAY = 86_400_000;

async function cg(p) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(BASE + p, { headers: HDR });
    if (r.status === 429) { await sleep(3000); continue; }
    if (!r.ok) return null;
    return r.json();
  }
  return null;
}
async function rpc(method, params) {
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  return (await r.json()).result;
}
const nearest = (series, ts) => {
  let best = null;
  for (const [t, v] of series || []) {
    const d = Math.abs(t - ts);
    if (v !== null && v !== undefined && (!best || d < best.d)) best = { t, v, d };
  }
  return best;
};

async function profile(c, snapshotAt) {
  const prov = {};
  const [infoJ, tokJ, chartJ, topJ] = [
    await cg(`${NET}/tokens/${c.address}/info`),
    await cg(`${NET}/tokens/${c.address}?include=top_pools`),
    await cg(`${NET}/tokens/${c.address}/holders_chart?days=max`),
    await cg(`${NET}/tokens/${c.address}/top_holders`),
  ];
  // Same definition as the live report: top-10 share minus holders CoinGecko labels as LP.
  const top = topJ?.data?.attributes?.holders || [];
  const lpPct = top.slice(0, 10).filter((h) => /\b(LP|pool|liquidity)\b/i.test(h.label || '')).reduce((s, h) => s + (num(h.percentage) || 0), 0);
  const info = infoJ?.data?.attributes || {};
  const tok = tokJ?.data?.attributes || {};
  const pools = (tokJ?.included || []).filter((x) => x.type === 'pool');
  const mintAcc = (await rpc('getAccountInfo', [c.address, { encoding: 'jsonParsed' }]))?.value;
  const mintInfo = mintAcc?.data?.parsed?.info || {};
  const exts = (mintInfo.extensions || []).map((e) => e.extension);
  const transferFee = (mintInfo.extensions || []).find((e) => e.extension === 'transferFeeConfig');
  const sellControl = exts.some((e) => ['permanentDelegate', 'transferHook', 'defaultAccountState'].includes(e));

  const firstPool = Math.min(...pools.map((p) => Date.parse(p.attributes?.pool_created_at)).filter(Boolean));
  const launchTs = c.launchDate ? Date.parse(c.launchDate) : Number.isFinite(firstPool) ? firstPool : null;
  prov.launch = c.launchDate ? 'source (launchDate)' : 'CoinGecko: earliest top-pool pool_created_at';
  const asOfTs = c.asOf && c.asOf !== 'snapshot' ? Date.parse(c.asOf) : snapshotAt;
  prov.asOf = c.asOf && c.asOf !== 'snapshot' ? 'source (event date)' : 'snapshot date';

  // holder count at asOf (CoinGecko holders_chart, weekly-ish points from Oct 2024)
  const hl = (chartJ?.data?.attributes?.token_holders_list || []).map(([d, v]) => [Date.parse(d), v]);
  const hAt = nearest(hl, asOfTs);
  // ignore near-empty first points (e.g. HAWK's chart starts at 1 holder) — fall back to the current count
  const holdersAtEvent = hAt && hAt.d <= 10 * DAY && hAt.v >= 50 ? hAt.v : null;

  // price / market cap around asOf (CoinGecko coins market_chart/range) + ATH
  const coinId = info.coingecko_coin_id || null;
  let mcapAt = null, change24h = null, ath = null, athDate = null, mcapNow = null, priceNow = null, fromAthPct = null, change30dAfter = null, categories = null;
  if (coinId) {
    const from = Math.floor((asOfTs - 2 * DAY) / 1000), to = Math.floor((asOfTs + 1 * DAY) / 1000);
    const mc = await cg(`/coins/${coinId}/market_chart/range?vs_currency=usd&from=${from}&to=${to}`);
    const m = nearest(mc?.market_caps, asOfTs);
    mcapAt = m && m.d <= 2 * DAY && m.v > 0 ? m.v : null;
    const p0 = nearest(mc?.prices, asOfTs), p1 = nearest(mc?.prices, asOfTs - DAY);
    if (p0 && p1 && p1.v > 0 && p0.d <= DAY) change24h = ((p0.v - p1.v) / p1.v) * 100;
    const det = await cg(`/coins/${coinId}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`);
    categories = det?.categories || null;
    const mk = (await cg(`/coins/markets?vs_currency=usd&ids=${coinId}`))?.[0];
    ath = mk?.ath ?? null; athDate = mk?.ath_date ?? null; mcapNow = mk?.market_cap ?? null; priceNow = mk?.current_price ?? null;
    fromAthPct = mk?.ath_change_percentage ?? null;
    // price reaction around a dated event: price at asOf vs 30 days later (CoinGecko market_chart/range)
    if (c.asOf && c.asOf !== 'snapshot') {
      const pc = await cg(`/coins/${coinId}/market_chart/range?vs_currency=usd&from=${Math.floor((asOfTs - DAY) / 1000)}&to=${Math.floor((asOfTs + 31 * DAY) / 1000)}`);
      const a = nearest(pc?.prices, asOfTs), b = nearest(pc?.prices, asOfTs + 30 * DAY);
      if (a && b && a.v > 0 && a.d <= DAY && b.d <= 2 * DAY) change30dAfter = ((b.v - a.v) / a.v) * 100;
    }
  }
  const liqNow = num(tok.total_reserve_in_usd);
  // liquidity and market cap from the SAME moment (snapshot) so the ratio is consistent
  const mcapRef = num(tok.market_cap_usd) ?? num(tok.fdv_usd);

  const dist = info.holders?.distribution_percentage || {};
  const f = {
    top10: num(dist.top_10) !== null ? Math.max(0, num(dist.top_10) - (top.length ? lpPct : 0)) : null,
    liqUsd: liqNow,
    liqToMcap: liqNow !== null && mcapRef ? liqNow / mcapRef : null,
    mintActive: mintAcc ? (mintInfo.mintAuthority ? 1 : 0) : null,
    freezeActive: mintAcc ? (mintInfo.freezeAuthority ? 1 : 0) : null,
    ageDays: c.eventAgeDays ?? (launchTs ? Math.max(0.01, (asOfTs - launchTs) / DAY) : null),
    gtScore: num(info.gt_score),
    holders: holdersAtEvent ?? num(info.holders?.count),
    devPct: num(info.developer_holding_percentage),
    change24h,
    taxBps: transferFee ? Number(transferFee.state?.newerTransferFee?.transferFeeBasisPoints ?? 0) : 0,
    sellControl: sellControl ? 1 : 0,
    isMeme: categories ? (categories.some((x) => /meme/i.test(x)) ? 1 : 0) : null,
  };
  for (const k of ['top10', 'liqToMcap', 'ageDays', 'gtScore', 'devPct', 'change24h']) if (f[k] !== null) f[k] = Number(f[k].toFixed(k === 'liqToMcap' ? 5 : 2));
  if (f.liqUsd !== null) f.liqUsd = Math.round(f.liqUsd);
  prov.f = {
    top10: 'CoinGecko on-chain info top_10 % minus LP-labelled holders (top_holders) @ snapshot',
    liqUsd: 'CoinGecko on-chain total_reserve_in_usd @ snapshot',
    liqToMcap: 'liquidity / market cap (or FDV), both CoinGecko on-chain @ snapshot',
    mintActive: 'Solana RPC getAccountInfo mintAuthority @ snapshot',
    freezeActive: 'Solana RPC getAccountInfo freezeAuthority @ snapshot',
    ageDays: c.eventAgeDays != null ? `source: ${c.eventAgeNote}` : `asOf − launch (${prov.launch})`,
    gtScore: 'CoinGecko on-chain info gt_score @ snapshot',
    holders: holdersAtEvent !== null ? 'CoinGecko holders_chart @ asOf' : 'CoinGecko on-chain info holders.count @ snapshot',
    devPct: 'CoinGecko on-chain info developer_holding_percentage @ snapshot',
    change24h: change24h !== null ? 'CoinGecko coins market_chart/range, price change in the 24h before asOf' : 'n/a (no CoinGecko coin id / data)',
    taxBps: 'Solana RPC mint transferFeeConfig (Token-2022) @ snapshot',
    sellControl: 'Solana RPC mint extensions permanentDelegate/transferHook/defaultAccountState @ snapshot',
    isMeme: 'CoinGecko coins/{id} categories contain "Meme"',
  };
  return {
    f, provenance: prov,
    categories,
    market: { coinId, ath, athDate, fromAthPct, priceNow, mcapNow, mcapAtEvent: mcapAt, change30dAfterEvent: change30dAfter },
    onchain: { program: mintAcc?.owner === 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PQnZrW9QZ6tLB4u' ? 'Token-2022' : mintAcc ? 'SPL Token' : null, extensions: exts,
      transferFeeBps: transferFee ? Number(transferFee.state?.newerTransferFee?.transferFeeBasisPoints ?? 0) : null },
    dexes: [...new Set(pools.map((p) => p.relationships?.dex?.data?.id).filter(Boolean))],
    name: info.name || tok.name || null, symbol: info.symbol || tok.symbol || null,
  };
}

const { CASES: cases } = await import('../lib/analogs.js');
const snapshotAt = Date.now();
const out = {};
for (const c of cases.filter((x) => x.address)) {
  process.stdout.write(`${c.id.padEnd(14)} `);
  try {
    const p = await profile(c, snapshotAt);
    out[c.id] = p;
    console.log(`age ${p.f.ageDays?.toFixed(2)}d top10 ${p.f.top10} holders ${p.f.holders} liq ${p.f.liqUsd?.toFixed(0)} mint ${p.f.mintActive} freeze ${p.f.freezeActive} gt ${p.f.gtScore?.toFixed(0)} chg24 ${p.f.change24h?.toFixed(0)} fromAth ${p.market.fromAthPct?.toFixed(1)} after30d ${p.market.change30dAfterEvent?.toFixed(1)} coin ${p.market.coinId}`);
  } catch (e) {
    console.log('ERROR', e.message);
  }
  await sleep(400);
}
const banner = `// GENERATED by scripts/build-analogs.mjs on ${new Date(snapshotAt).toISOString()} — do not edit by hand.
// Real data: CoinGecko API (on-chain + coins endpoints) and Solana mainnet RPC. Field provenance is stored per case.
`;
fs.writeFileSync(path.join(root, 'lib/analog-profiles.js'), `${banner}export const SNAPSHOT_AT = '${new Date(snapshotAt).toISOString()}';\nexport const PROFILES = ${JSON.stringify(out, null, 1)};\n`);
console.log(`\nwrote lib/analog-profiles.js (${Object.keys(out).length} profiles)`);
