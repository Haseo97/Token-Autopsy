// Assets from official, regulated issuers (fiat-backed stablecoins).
// Their mint/freeze authority, permanent delegate and transfer hook are compliance controls held by the issuer,
// so the report shows them as a note ("controlled by the official issuer") without adding risk points, and the
// memecoin-specific checks (holder concentration, sell pressure, drawdown, ...) are skipped.
// Every mint address below was taken from the issuer's own documentation (checked 2026-12-05).

export const OFFICIAL_ISSUERS = {
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: {
    symbol: 'USDC', issuer: 'Circle', kind: 'stablecoin',
    source: 'https://developers.circle.com/stablecoins/usdc-contract-addresses',
  },
  HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr: {
    symbol: 'EURC', issuer: 'Circle', kind: 'stablecoin',
    source: 'https://developers.circle.com/stablecoins/eurc-contract-addresses',
  },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: {
    symbol: 'USDT', issuer: 'Tether', kind: 'stablecoin',
    source: 'https://tether.to/en/supported-protocols/',
  },
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo': {
    symbol: 'PYUSD', issuer: 'Paxos (for PayPal)', kind: 'stablecoin',
    source: 'https://docs.paxos.com/guides/stablecoin/pyusd/mainnet',
  },
  '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH': {
    symbol: 'USDG', issuer: 'Paxos', kind: 'stablecoin',
    source: 'https://docs.paxos.com/guides/stablecoin/usdg/mainnet',
  },
};

export function issuerFor(mint) {
  return mint ? OFFICIAL_ISSUERS[mint] || null : null;
}
