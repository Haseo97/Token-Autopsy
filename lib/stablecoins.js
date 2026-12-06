// Stablecoin detection from CoinGecko data, no hand-made list:
//   1. the mint is linked to a CoinGecko coin (coingecko_coin_id from the on-chain token info), and
//   2. that coin is in a CoinGecko stablecoin category ("Stablecoins", "USD Stablecoin", "EUR Stablecoin", ...), and
//   3. its CoinGecko price is within PEG_TOLERANCE of 1 USD (USD stablecoins) or 1 EUR (EUR stablecoins).
// Condition 4 (Jupiter exit check not failed, no honeypot flag) is applied in autopsy.js once the exit check is in.
// A token that only uses a stablecoin-like name or symbol has no such CoinGecko link, so it is scored normally.

export const PEG_TOLERANCE = 0.02; // 2 %

/**
 * @param coinId      coingecko_coin_id of the mint (or null)
 * @param categories  CoinGecko categories of that coin (or null)
 * @param prices      /simple/price response, e.g. { "usds": { "usd": 0.9999, "eur": 0.92 } }
 * @returns null when the coin isn't in a stablecoin category, otherwise
 *          { coinId, peg: 'USD'|'EUR'|null, price, deviation, onPeg, backing: 'fiat'|'synthetic'|'unclassified', source }
 */
export function stableProfile(coinId, categories, prices) {
  if (!coinId || !Array.isArray(categories)) return null;
  if (!categories.some((c) => /stablecoin/i.test(c))) return null;
  const peg = categories.some((c) => /^USD Stablecoin$/i.test(c)) ? 'USD'
    : categories.some((c) => /^EUR Stablecoin$/i.test(c)) ? 'EUR' : null;
  const p = prices?.[coinId] || {};
  const price = peg === 'USD' ? p.usd ?? null : peg === 'EUR' ? p.eur ?? null : null;
  const deviation = typeof price === 'number' ? price - 1 : null;
  // backing from CoinGecko's own categories: a synthetic/crypto-backed label wins over "Fiat-backed Stablecoin"
  const backing = categories.some((c) => /synthetic|algorithmic|crypto-backed|yield-bearing|delta.neutral/i.test(c)) ? 'synthetic'
    : categories.some((c) => /fiat-backed/i.test(c)) ? 'fiat' : 'unclassified';
  return {
    coinId, peg, price, deviation,
    onPeg: deviation === null ? null : Math.abs(deviation) <= PEG_TOLERANCE,
    backing,
    source: `https://www.coingecko.com/en/coins/${coinId}`,
  };
}

/**
 * Decide whether the stablecoin exception applies (mutates F: F.issuer, F.depeg, F.sellPressure).
 * - Listed official issuer (lib/issuers.js, the fallback list): exception, unless CoinGecko shows it off its peg.
 * - Auto-detected: stablecoin category + on peg + exit check not failed (no sell route) + no honeypot flag.
 * - Off peg (> 2 %): no exception, and a depeg finding is added by score().
 */
export function resolveStable(F) {
  const prof = F.stable || null;
  const depeg = prof && prof.peg && prof.onPeg === false;
  F.depeg = depeg ? { peg: prof.peg, price: prof.price, deviation: prof.deviation } : null;
  const failed = F.honeypot === 'yes' || F.exit?.status === 'no_sell_route';
  let issuer = null;
  if (F.issuerStatic && !depeg) issuer = { ...F.issuerStatic, backing: prof?.backing || 'fiat' };
  else if (prof && prof.peg && prof.onPeg && !failed) {
    issuer = {
      symbol: F.symbol || '?', issuer: F.name || prof.coinId, kind: 'stablecoin', auto: true,
      peg: prof.peg, price: prof.price, deviation: prof.deviation, backing: prof.backing, coinId: prof.coinId, source: prof.source,
    };
  }
  F.issuer = issuer;
  if (F.sellPressureRaw === undefined) F.sellPressureRaw = F.sellPressure;
  F.sellPressure = issuer ? { skipped: 'official_stablecoin' } : F.sellPressureRaw;
  return issuer;
}
