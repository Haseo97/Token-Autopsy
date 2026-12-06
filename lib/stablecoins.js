// Stablecoin detection from CoinGecko data, no hand-made list:
//   1. the mint is linked to a CoinGecko coin (coingecko_coin_id from the on-chain token info), and
//   2. that coin is in a CoinGecko stablecoin category ("Stablecoins", "USD Stablecoin", "EUR Stablecoin", ...), and
//   3. its CoinGecko price, in its peg currency (from the "<CODE> Stablecoin" category), is within PEG_TOLERANCE of 1.
// Condition 4: no CoinGecko/GeckoTerminal honeypot flag. A failed Jupiter exit check doesn't remove the exception.
// A token that only uses a stablecoin-like name or symbol has no such CoinGecko link, so it is scored normally.

import { STABLE_PEERS } from './stable-peers.js';

export const PEG_TOLERANCE = 0.02; // 2 %

// Fiat currencies CoinGecko /simple/price can quote (GET /simple/supported_vs_currencies, crypto and metals excluded).
// https://docs.coingecko.com/reference/simple-supported-currencies
export const FIAT_VS = new Set(['usd', 'aed', 'ars', 'aud', 'bdt', 'bhd', 'bmd', 'brl', 'cad', 'chf', 'clp', 'cny', 'czk', 'dkk', 'eur', 'gbp', 'gel', 'hkd', 'huf', 'idr', 'ils', 'inr', 'jpy', 'krw', 'kwd', 'lkr', 'mmk', 'mxn', 'myr', 'ngn', 'nok', 'nzd', 'php', 'pkr', 'pln', 'rub', 'sar', 'sek', 'sgd', 'thb', 'try', 'twd', 'uah', 'vnd', 'zar']);

/**
 * Peg currency from CoinGecko's own "<CODE> Stablecoin" categories (USD Stablecoin, EUR Stablecoin, GBP Stablecoin, ...).
 * USD, then EUR, win when listed; otherwise exactly one fiat code CoinGecko can price. No category -> null (not checked:
 * the peg isn't proven, so the token is scored normally).
 */
export function pegOf(categories) {
  const codes = (categories || []).map((c) => /^([A-Z]{3}) Stablecoin$/.exec(c)?.[1]).filter((c) => c && FIAT_VS.has(c.toLowerCase()));
  if (codes.includes('USD')) return 'USD';
  if (codes.includes('EUR')) return 'EUR';
  return codes.length === 1 ? codes[0] : null;
}

/**
 * @param coinId      coingecko_coin_id of the mint (or null)
 * @param categories  CoinGecko categories of that coin (or null)
 * @param prices      /simple/price response, e.g. { "usds": { "usd": 0.9999, "eur": 0.92 } }
 * @returns null when the coin isn't in a stablecoin category, otherwise
 *          { coinId, peg: 'USD'|'EUR'|'GBP'|…|null, price, deviation, onPeg, backing: 'fiat'|'synthetic'|'unclassified', source }
 */
export function stableProfile(coinId, categories, prices) {
  if (!coinId || !Array.isArray(categories)) return null;
  if (!categories.some((c) => /stablecoin/i.test(c))) return null;
  const peg = pegOf(categories);
  const p = prices?.[coinId] || {};
  const price = peg ? p[peg.toLowerCase()] ?? null : null;
  const deviation = typeof price === 'number' ? price - 1 : null;
  // backing from CoinGecko's own categories: a synthetic/crypto-backed label wins over "Fiat-backed Stablecoin"
  const backing = categories.some((c) => /synthetic|algorithmic|crypto-backed|yield-bearing|delta.neutral/i.test(c)) ? 'synthetic'
    : categories.some((c) => /fiat-backed/i.test(c)) ? 'fiat' : 'unclassified';
  return {
    coinId, peg, price, deviation,
    onPeg: deviation === null ? null : Math.abs(deviation) <= PEG_TOLERANCE,
    backing,
    source: `https://www.coingecko.com/en/coins/${encodeURIComponent(coinId)}`,
  };
}

// ------------------------------------------------------------------ tokenized real-world assets (gold, stocks, ETFs)
// CoinGecko's own categories for issuer-backed tokens that track an off-chain asset. Same idea as stablecoins: the issuer
// controls (mint/freeze authority, permanent delegate) and the treasury are how these products work, not a rug signal.
const RWA_CATEGORIES = {
  'Tokenized Gold': 'commodity', 'Tokenized Silver': 'commodity', 'Tokenized Commodities': 'commodity',
  'Tokenized Commodity Exchange-Traded Products (ETPs)': 'commodity',
  'Tokenized Stocks': 'stock',
  'Tokenized Exchange-Traded Funds (ETFs)': 'etf', 'Tokenized Exchange-Traded Product (ETPs)': 'etf',
};

/** null unless the linked CoinGecko coin is in one of RWA_CATEGORIES. */
export function rwaProfile(coinId, categories) {
  if (!coinId || !Array.isArray(categories)) return null;
  const hit = categories.find((c) => RWA_CATEGORIES[c]);
  if (!hit) return null;
  return { coinId, assetClass: RWA_CATEGORIES[hit], category: hit, source: `https://www.coingecko.com/en/coins/${encodeURIComponent(coinId)}` };
}

/**
 * Decide whether the stablecoin exception applies (mutates F: F.issuer, F.depeg, F.sellPressure).
 * - Listed official issuer (lib/issuers.js, the fallback list): exception, unless CoinGecko shows it off its peg.
 * - Auto-detected: stablecoin category + on peg + no honeypot flag (a failed exit check is its own finding).
 * - Off peg (> 2 %): no exception, and a depeg finding is added by score().
 */
export function resolveStable(F) {
  const prof = F.stable || null;
  const depeg = prof && prof.peg && prof.onPeg === false;
  F.depeg = depeg ? { peg: prof.peg, price: prof.price, deviation: prof.deviation } : null;
  // Only a depeg or a CoinGecko/GeckoTerminal honeypot flag removes the exception; a failed exit check is scored as its own finding.
  const failed = F.honeypot === 'yes';
  let issuer = null;
  // listed issuers are regulated fiat-backed issuers (sources in lib/issuers.js): no backing note even if CoinGecko lacks the category
  if (F.issuerStatic && !depeg) issuer = { ...F.issuerStatic, backing: 'fiat' };
  else if (prof && prof.peg && prof.onPeg && !failed) {
    issuer = {
      symbol: F.symbol || '?', issuer: F.name || prof.coinId, kind: 'stablecoin', auto: true,
      peg: prof.peg, price: prof.price, deviation: prof.deviation, backing: prof.backing, coinId: prof.coinId, source: prof.source,
    };
  }
  // Tokenized commodity / stock / ETF (CoinGecko category): same exception, removed only by a honeypot flag.
  if (!issuer && !depeg && F.rwa && !failed) {
    issuer = { symbol: F.symbol || '?', issuer: F.name || F.rwa.coinId, kind: 'tokenized', auto: true, assetClass: F.rwa.assetClass, category: F.rwa.category, coinId: F.rwa.coinId, source: F.rwa.source };
  }
  F.issuer = issuer;
  if (F.sellPressureRaw === undefined) F.sellPressureRaw = F.sellPressure;
  F.sellPressure = issuer ? { skipped: issuer.kind === 'tokenized' ? 'tokenized_asset' : 'official_stablecoin' } : F.sellPressureRaw;
  return issuer;
}

// ------------------------------------------------------------------ peer card for a stablecoin that fails the exit check
const money = (v) => (v === null || v === undefined ? 'n/a' : v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${v.toFixed(0)}`);
const num = (v) => (v === null || v === undefined ? 'n/a' : Number(v).toLocaleString('en-US'));
const BACK = { fiat: ['dijamin fiat', 'fiat-backed'], synthetic: ['sintetis / yield-bearing', 'synthetic / yield-bearing'], unclassified: ['jaminan tidak tercatat', 'backing not listed'] };

/**
 * One card for a CoinGecko stablecoin that Jupiter can buy but not sell back: the closest other stablecoin with the
 * same exit pattern from the dated snapshot in lib/stable-peers.js (closest = nearest market cap, log scale), with
 * what they share and how they differ. No similarity % is invented: the card shows how many of the scanned Solana
 * stablecoins have this pattern. Returns [] when the pattern doesn't apply or there is no other peer.
 */
export function stablePeerCards(F, address, lang = 'en') {
  if (!F.stable || F.exit?.status !== 'no_sell_route') return [];
  const t = (id, en) => (lang === 'id' ? id : en);
  const self = STABLE_PEERS.peers.find((p) => p.mint === address) || null;
  const others = STABLE_PEERS.peers.filter((p) => p.mint !== address);
  if (!others.length) return [];
  const mcap = F.mcap ?? self?.mcapUsd ?? null;
  const lg = (v) => Math.log10(Math.max(1, v || 1));
  const p = others.sort((a, b) => Math.abs(lg(a.mcapUsd) - lg(mcap)) - Math.abs(lg(b.mcapUsd) - lg(mcap)))[0];
  const date = STABLE_PEERS.measuredAt.slice(0, 10);
  const n = STABLE_PEERS.counts.no_sell_route || STABLE_PEERS.peers.length;
  const sym = F.symbol || '?';
  const route = (r) => (r?.length ? r.join(' → ') : 'Jupiter');
  const same = [
    t(`sama-sama tercatat di CoinGecko sebagai stablecoin ${p.peg || ''}`.trim(), `both listed by CoinGecko as ${p.peg ? `${p.peg} ` : ''}stablecoins`),
    t(`Jupiter bisa membeli keduanya tapi tidak menemukan rute untuk menjual kembali ke USDC`, `Jupiter can buy both but finds no route to sell either back to USDC`),
  ];
  const diff = [];
  const pair = (a, b) => `${a} vs ${b}`;
  if (mcap || p.mcapUsd) diff.push(t(`market cap ${pair(`${sym} ${money(mcap)}`, `${p.symbol} ${money(p.mcapUsd)}`)}`, `market cap: ${pair(`${sym} ${money(mcap)}`, `${p.symbol} ${money(p.mcapUsd)}`)}`));
  diff.push(t(`likuiditas di Solana: ${pair(`${sym} ${money(F.liquidity)}`, `${p.symbol} ${money(p.solanaLiquidityUsd)}`)}`, `Solana liquidity: ${pair(`${sym} ${money(F.liquidity)}`, `${p.symbol} ${money(p.solanaLiquidityUsd)}`)}`));
  if (F.holdersCount !== null && F.holdersCount !== undefined) diff.push(t(`holder di Solana: ${pair(`${sym} ${num(F.holdersCount)}`, `${p.symbol} ${num(p.holders)}`)}`, `Solana holders: ${pair(`${sym} ${num(F.holdersCount)}`, `${p.symbol} ${num(p.holders)}`)}`));
  if (F.stable.backing !== p.backing) diff.push(t(`jaminan menurut CoinGecko: ${pair(`${sym} ${BACK[F.stable.backing][0]}`, `${p.symbol} ${BACK[p.backing][0]}`)}`, `backing per CoinGecko: ${pair(`${sym} ${BACK[F.stable.backing][1]}`, `${p.symbol} ${BACK[p.backing][1]}`)}`));
  if (self && self.chains !== p.chains) diff.push(t(`jaringan: ${pair(`${sym} ${self.chains} chain`, `${p.symbol} ${p.chains} chain`)}`, `chains: ${pair(`${sym} ${self.chains}`, `${p.symbol} ${p.chains}`)}`));
  const myRoute = F.exit?.buyRoute;
  if (route(myRoute) !== route(p.buyRoute)) diff.push(t(`rute beli Jupiter: ${pair(`${sym} ${route(myRoute)}`, `${p.symbol} ${route(p.buyRoute)}`)}`, `Jupiter buy route: ${pair(`${sym} ${route(myRoute)}`, `${p.symbol} ${route(p.buyRoute)}`)}`));
  return [{
    id: `peer-${p.id}`, peer: { scanned: STABLE_PEERS.scanned, matching: n, measuredAt: STABLE_PEERS.measuredAt },
    symbol: p.symbol, name: p.name, address: p.mint, date, archetype: false, outcome: 'peer', similarity: null,
    outcomeLabel: { id: t('POLA EXIT SAMA', 'SAME EXIT PATTERN'), tone: 'warn' },
    outcomeWord: t('pola exit sama', 'same exit pattern'),
    headline: t(`Stablecoin lain yang bisa dibeli tapi tidak bisa dijual kembali lewat Jupiter`, `Another stablecoin Jupiter can buy but not sell back`),
    reason: t(`Pada ${date}, Jupiter merutekan pembelian $100 ${p.symbol} lewat ${route(p.buyRoute)}, tapi tidak menemukan rute untuk menjualnya kembali ke USDC. Dari ${STABLE_PEERS.scanned} stablecoin CoinGecko dengan mint Solana yang dicek hari itu, ${n} punya pola ini.`,
      `On ${date}, Jupiter routed a $100 buy of ${p.symbol} through ${route(p.buyRoute)} but found no route to sell it back to USDC. Of ${STABLE_PEERS.scanned} CoinGecko stablecoins with a Solana mint checked that day, ${n} had this pattern.`),
    dataNote: t(`Diukur ${date}: ${STABLE_PEERS.counts.ok || 0} bisa keluar normal, ${n} bisa dibeli tapi tidak bisa dijual, ${STABLE_PEERS.counts.no_buy_route || 0} tidak punya rute sama sekali${STABLE_PEERS.counts.unavailable ? `, ${STABLE_PEERS.counts.unavailable} tidak bisa dicek (Jupiter tidak merespons)` : ''}.`,
      `Measured ${date}: ${STABLE_PEERS.counts.ok || 0} exit normally, ${n} can be bought but not sold back, ${STABLE_PEERS.counts.no_buy_route || 0} have no route at all${STABLE_PEERS.counts.unavailable ? `, ${STABLE_PEERS.counts.unavailable} could not be checked (Jupiter didn't respond)` : ''}.`),
    traits: { same, diff },
    lesson: t('Status stablecoin tidak menjamin bisa keluar di Solana. Pastikan rute jual ada sebelum membeli, atau tebus langsung lewat penerbitnya.', "Being a stablecoin doesn't guarantee an exit on Solana. Make sure a sell route exists before buying, or redeem through the issuer."),
    sources: [
      { url: `https://www.coingecko.com/en/coins/${p.id}`, quote: t('Kategori stablecoin, market cap', 'Stablecoin category, market cap') },
      { url: `https://www.geckoterminal.com/solana/tokens/${p.mint}`, quote: t('Pool dan holder di Solana', 'Solana pools and holders') },
      { url: 'https://developers.jup.ag/docs/api-reference/swap/build', quote: t('Jupiter Swap API /build: kuotasi beli dan jual $100', 'Jupiter Swap API /build: $100 buy and sell quotes') },
    ],
    now: null,
  }];
}
