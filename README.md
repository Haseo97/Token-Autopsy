# 🔬 Token Autopsy — Instant Token Autopsy + Historical Analog for Solana

Paste a Solana token mint address and get, in plain language:

- a **risk score (0–100)** with the reasons behind it,
- a **historical analog**: *“this token looks like X, which pumped / rugged because of Y”*,
- **holder concentration**, **liquidity**, **GT Score**, and on-chain mint security checks.

It works as a website, as a **Solana Action / Blink**, and every result can be **recorded on-chain** (Solana Memo program) from the user's own wallet.

> **Data by [CoinGecko API](https://www.coingecko.com/en/api)** · Built on Solana

**Live demo:** https://token-autopsy-beta.vercel.app

---

## Table of contents

- [Why](#why)
- [Features](#features)
- [How it works](#how-it-works)
  - [Data sources](#data-sources)
  - [Risk score](#risk-score)
  - [Historical analog matching](#historical-analog-matching)
  - [On-chain attestation](#on-chain-attestation)
- [Solana Action / Blink](#solana-action--blink)
- [HTTP API](#http-api)
- [Languages](#languages)
- [Project structure](#project-structure)
- [Getting started (local)](#getting-started-local)
- [Environment variables](#environment-variables)
- [Deploying to Vercel (free tier)](#deploying-to-vercel-free-tier)
- [Wallet support](#wallet-support)
- [Limitations](#limitations)
- [Attribution & disclaimer](#attribution--disclaimer)

---

## Why

Most pre-swap checkers stop at a list of red flags (“mint authority: off”, “top 10: 62%”). Token Autopsy also answers *“what usually happens to tokens that look like this?”* It compares the token's feature profile with a library of real Solana cases (LIBRA, HAWK, MELANIA, TRUMP, BONK, WIF, POPCAT, …) and explains the closest matches, including what happened to them and where they trade today.

## Features

| Feature | Source |
|---|---|
| Risk score 0–100 with plain-language findings | CoinGecko + Solana RPC |
| Historical analog: top 3 closest cases from a library of 11 real tokens + 2 scam archetypes, using a weighted nearest-neighbour match | Case library + CoinGecko |
| “Where are they now” for every analog (live price, market cap, % from ATH) | CoinGecko `onchain/.../tokens/multi` + `coins/markets` |
| Holder concentration: top 10 / 11–20 / 21–40 / rest, top-10 holder list, developer holding, LP share | CoinGecko on-chain `tokens/{addr}/info`, `tokens/{addr}/top_holders` |
| Liquidity, market cap, FDV, 24h volume, price change, pool age, buys/sells | CoinGecko on-chain `tokens/{addr}?include=top_pools` |
| GT Score with breakdown (pool, transaction, creation, info, holders), honeypot flag | CoinGecko on-chain `tokens/{addr}/info` |
| ATH and drawdown from ATH for the scanned token | CoinGecko `coins/markets` |
| Mint & freeze authority, Token-2022 extensions (permanent delegate, transfer hook, transfer fee, default-frozen accounts) | **Solana RPC** `getAccountInfo` (jsonParsed) |
| Top-holder classification: regular wallet vs PDA / program-owned account (ed25519 off-curve check + account owner) | **Solana RPC** `getMultipleAccounts` |
| Solana Action / Blink: GET shows the score inside the Blink, POST returns a transaction | `/api/actions/autopsy`, `/actions.json` |
| On-chain attestation: autopsy summary written to the Memo program, signed by the user | **Solana** Memo program |
| Per-wallet history of on-chain autopsies | **Solana RPC** `getSignaturesForAddress` (memo field) |
| Wallet connect via Wallet Standard (Phantom, Solflare, Backpack, …), injected-provider fallback, mobile deep links | Browser wallets |
| Two languages: English (default) and Indonesian, covering the UI, analysis text and Blink | — |
| Shareable SVG result card (used as the Blink icon) | `/api/card` |

## How it works

```
             ┌──────────────────── CoinGecko API (core) ────────────────────┐
mint ──────▶ │ token info + GT Score · holders · top holders · pools · ATH    │
address      └──────────────────────────────────────────────────────────────┘
   │         ┌──────────────────────── Solana RPC ──────────────────────────┐
   └───────▶ │ mint account (authorities, Token-2022) · holder account owners │
             └──────────────────────────────────────────────────────────────┘
                                   │
                    features (concentration, liquidity ratio, age, …)
                    ┌──────────────┴──────────────┐
               risk score                 analog matching (case library)
                    └──────────────┬──────────────┘
                     plain-language report ──▶ web UI · Blink · on-chain Memo
```

### Data sources

**CoinGecko API (Pro or Demo key).** All market and holder data comes from CoinGecko:

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/tokens/{address}/info` | GT Score + breakdown, holder count & distribution, mint/freeze flags, developer holding, honeypot flag, socials |
| `GET /onchain/networks/solana/tokens/{address}?include=top_pools` | price, FDV, market cap, total reserve (liquidity), 24h volume, pools, pool creation dates, transactions, price change |
| `GET /onchain/networks/solana/tokens/{address}/top_holders` | top holder list with labels (e.g. LP) |
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | live data for all analog tokens in a single call |
| `GET /coins/markets?ids=…` | ATH, ATH date and % from ATH for the scanned token and the analogs |

**Solana mainnet RPC.** Reads data directly from the chain:

| Method | Used for |
|---|---|
| `getAccountInfo` (jsonParsed) | mint authority, freeze authority, supply, decimals, token program, Token-2022 extensions |
| `getMultipleAccounts` | owners of the top-holder addresses, to separate wallets from program-controlled accounts |
| `getLatestBlockhash` | building the Memo attestation transaction |
| `getSignaturesForAddress` | reading back a wallet's previous autopsy memos |
| `sendTransaction` | relay for wallets that can only `signTransaction` |

Responses are cached in memory per serverless instance (60 s for token data, 10 min for analog status), which keeps API usage low.

### Risk score

Each finding adds or subtracts points. Everything starts from a baseline of +10, because every memecoin carries some risk. The total is clamped to 0–100.

| Signal | Points |
|---|---|
| Honeypot flagged by CoinGecko | +40 |
| Token-2022 permanent delegate | +30 |
| Top 10 holders (excluding labelled LP) ≥ 80% / ≥ 60% / ≥ 40% / ≥ 25% | +25 / +18 / +9 / +3 |
| Mint authority active (on-chain) | +22 |
| Token-2022 default-frozen accounts | +20 |
| Freeze authority active (on-chain) | +18 |
| Liquidity < $10k / < $50k | +18 / +9 |
| Transfer fee ≥ 5% / > 0% | +15 / +6 |
| Liquidity < 1% / < 3% of market cap | +14 / +6 |
| Developer holds ≥ 15% / ≥ 5% | +14 / +7 |
| Pool age < 1 day / < 7 days | +12 / +6 |
| < 200 holders / < 2,000 holders | +12 / +5 |
| Down > 90% / > 75% from ATH | +12 / +5 |
| Transfer hook (Token-2022) | +10 |
| GT Score < 30 / < 50 | +10 / +4 |
| ≥ 40% / ≥ 20% of supply in non-LP program accounts (locker, vesting, other pool) | +8 / +4 |
| −50% in 24h / +300% in 24h | +8 / +6 |
| 24h volume < $1k | +6 |
| Unique sellers > 2× unique buyers (24h) | +5 |
| Mint authority revoked / pool older than 180 days / wide distribution | −3 each |
| GT Score ≥ 70 | −4 |

Risk levels: **0–24 LOW**, **25–49 MEDIUM**, **50–74 HIGH**, **75–100 CRITICAL**.

### Historical analog matching

`lib/analogs.js` is a curated library of real Solana tokens and recurring scam patterns. Each entry has an approximate **early-stage feature profile**, an outcome, a reason and a lesson.

| Outcome | Cases |
|---|---|
| Rug / insider dump | LIBRA, HAWK, MELANIA, *Mint/Freeze authority archetype*, *Bundle launch archetype* |
| Pump → bleed | TRUMP |
| Chaotic pump | SLERF |
| Pump / survived | BONK, WIF, POPCAT, Fartcoin, GOAT, BOME |

The scanned token and every case are turned into a normalised vector with these features and weights:

| Feature | Weight |
|---|---|
| Top 10 concentration | 3 |
| Liquidity / market cap ratio (log) | 2 |
| Absolute liquidity (log) | 2 |
| Mint authority active | 2 |
| Freeze authority active | 2 |
| Age (log) | 1.5 |
| Holder count (log) | 1.5 |
| Developer holding | 1.5 |
| GT Score | 1 |
| Launch venue: bonding-curve launchpad vs direct DEX pool | 1.5 |
| 24h momentum (log) | 0.7 |

Similarity is `1 − 1.5 × weighted Euclidean distance`, shown as a percentage. The top 3 matches are returned. Each match lists **shared traits** and **key differences** (for example “far less liquidity: $650 vs ~$10M”), so users can see why it matched. If the scanned token is itself in the library, the report says so and excludes it from its own matches.

**Launch venue is detected, not assumed.** Not every token launches on pump.fun. The scanned token's launch venue is detected from its mint suffix (`…pump`, `…bonk`) and the DEX ids of its pools on CoinGecko (`pump-fun`/`pumpswap`, `raydium-launchlab`, `meteora-dbc`/`bags-fm`, otherwise a direct DEX pool). Every case in the library is tagged with its own venue. Fartcoin and GOAT are tagged pump.fun; the others are direct DEX pools; scam archetypes are tagged *any venue*. The venue is part of the match and is shown on each analog card (*“Launch: Fartcoin — pump.fun bonding curve · this token — direct DEX pool”*). A different venue is listed under the key differences, and case headlines no longer mention a venue.

**Scale is computed, not hard-coded.** Case descriptions never claim a fixed size (such as “grew into the billions”). Each analog card shows a live **scale note** instead. It compares the analog's estimated peak market cap (CoinGecko ATH × circulating supply) with the scanned token's estimated peak, or its current market cap when no ATH is available. For example: *“Fartcoin peaked at a ~$2.48B market cap; this token's peak was ~$451K — about 5,499× smaller. The pattern matches; the size doesn't.”* When the gap is 10× or more, it is also listed under the key differences.

### On-chain attestation

`POST /api/actions/autopsy` builds an unsigned **legacy transaction** with a single Memo instruction, signed by the user's wallet as fee payer. Example memo:

```
TokenAutopsy v1 | LIBRA Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU | risk 55/100 HIGH | analog POPCAT:67% | data: CoinGecko API | 2026-12-04T12:27Z
```

It costs only the network fee (~0.000005 SOL). `/api/history` reads these memos back for the connected wallet.

The transaction is built without `@solana/web3.js` (see `lib/b58.js` and `lib/solana.js`). web3.js depends on `rpc-websockets`/`uuid`, which crashes Vercel's Node runtime with `ERR_REQUIRE_ESM`.

## Solana Action / Blink

- `actions.json` is served at the domain root and maps `/autopsy` and `/api/actions/**` to the Action endpoint.
- **GET** `/api/actions/autopsy?address=<mint>&lang=en|id` returns Action metadata. The risk score, summary and top findings appear inside the Blink, and the icon is a dynamic SVG score card.
- **GET** `/api/actions/autopsy` without an address returns a parameterised Action where the user types a mint address.
- **POST** `/api/actions/autopsy?address=<mint>` with body `{ "account": "<wallet>" }` returns `{ type: "transaction", transaction, message, memo }`.
- Responses include the required CORS headers plus `X-Action-Version: 2.4` and `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`.

### Built-in Blink viewer (`/blink`)

The app hosts its own Blink renderer, so “Open as Blink” works without third-party viewers like dial.to:

```
https://token-autopsy-beta.vercel.app/blink?address=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263
```

`/blink` follows the Solana Actions spec. It GETs the Action and renders the icon, title, description, buttons and parameter inputs. It then runs the POST → wallet sign → send flow with any Wallet Standard wallet. For safety it only renders actions served by this origin (`/api/actions/*`). The page also shows a share link, the raw `solana-action:` URL for Blink-enabled wallets, and a “Share on X” button. `actions.json` maps `/blink` to the Action API, so Blink-aware clients can unfurl the page URL as well.

## HTTP API

| Method | Path | Description |
|---|---|---|
| GET | `/api/autopsy?address=<mint>&lang=en\|id` | Full autopsy JSON (risk, summary, analogs, metrics, holders, GT Score, on-chain mint data) |
| GET / POST / OPTIONS | `/api/actions/autopsy` | Solana Action (see above) |
| GET | `/blink?address=<mint>&lang=en\|id` | Built-in Blink viewer for the Action |
| GET | `/api/card?s=<score>&k=<LOW\|MEDIUM\|HIGH\|CRITICAL>&sym=<symbol>&a=<analog>&o=<outcome>&lang=en\|id` | SVG share card |
| GET | `/api/history?wallet=<pubkey>` | Autopsy memos previously recorded by a wallet |
| POST | `/api/send` | Relays a wallet-signed transaction (`{ "transaction": "<base64>" }`) for wallets without `signAndSendTransaction` |

Shortened `/api/autopsy` response for LIBRA (values from a live call; market values change over time):

```json
{
  "address": "Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU",
  "lang": "en",
  "token": { "name": "LIBRA", "symbol": "LIBRA", "image": "…" },
  "risk": {
    "value": 55, "levelKey": "HIGH", "level": "HIGH",
    "factors": [{ "points": 18, "severity": "high", "title": "Top 10 holders (excl. LP) own 78.3%", "human": "Very concentrated ownership — big dump risk.", "source": "coingecko+solana" }]
  },
  "summary": "📁 This token is in our case library: LIBRA (2025-02) — … Given its current state, its profile most resembles POPCAT (2023-12) — 67% similar — …",
  "knownCase": { "symbol": "LIBRA", "outcome": "rug", "reason": "…" },
  "analogs": [{ "symbol": "POPCAT", "similarity": 67, "outcome": "pump", "headline": "…", "traits": { "same": ["…"], "diff": ["…"] }, "now": { "priceUsd": 0.0282, "fromAth": -98.6 } }],
  "metrics": { "priceUsd": 0.00142, "marketCapUsd": 427015, "liquidityUsd": 393874, "liqToMcap": 0.92, "volume24hUsd": 69.5, "ageText": "22 months" },
  "ath": { "usd": 0.7529, "date": "2025-02-17T08:40:47.000Z", "fromAthPct": -99.81 },
  "gt": { "score": 42.2, "details": { "pool": 42.857, "transaction": 0, "creation": 100, "info": 100, "holders": 75 } },
  "holders": { "count": 21547, "top10": 98.78, "top10ExLP": 78.34, "lpPct": 20.43, "programPct": 52.43, "top": ["…"] },
  "onchain": { "program": "SPL Token", "mintAuthority": null, "freezeAuthority": null, "extensions": [] }
}
```

## Languages

English is the default. Users switch with the **EN | ID** toggle in the header, and the choice is saved in `localStorage`. The language can also be set with `?lang=en` or `?lang=id` on the page, the API and the Blink URL. On-chain memos are always written in English so they share one machine-readable format.

## Project structure

```
api/
  autopsy.js            GET  /api/autopsy
  actions/autopsy.js    GET/POST/OPTIONS Solana Action (Blink)
  card.js               SVG share / Blink icon
  history.js            GET  /api/history
  send.js               POST /api/send (signed-tx relay)
lib/
  coingecko.js          CoinGecko API client (Pro/Demo)
  solana.js             RPC reads, holder classification, Memo tx builder
  b58.js                base58 + ed25519 on-curve check (no deps)
  autopsy.js            feature extraction, risk score, analog matching, narrative (EN/ID)
  analogs.js            historical case library (EN/ID)
  cache.js              in-memory TTL cache
  http.js               response helpers, Action CORS headers
public/
  index.html, app.js, style.css   frontend (i18n, Wallet Standard connect)
  blink.html, blink.js            built-in Blink viewer (renders + executes the Action)
  actions.json                    Solana Actions rules
dev-server.mjs          local server that mimics Vercel routing
vercel.json             clean URLs, headers for actions.json, function limits
```

The backend has **no npm dependencies**. It uses only Node ≥ 18 built-ins (`fetch`, `BigInt`, `Buffer`). The frontend lazy-loads `@solana/web3.js` from a CDN, and only for legacy injected wallets.

## Getting started (local)

Requirements: Node.js 18+ and a CoinGecko API key.

```bash
git clone <this-repo> token-autopsy
cd token-autopsy
cp .env.example .env.local  # then set COINGECKO_API_KEY
npm run dev                 # http://localhost:3000
```

Example addresses to try:

| Token | Mint |
|---|---|
| LIBRA (rug) | `Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU` |
| HAWK (rug) | `HAWKThXRcNL9ZGZKqgUXLm4W8tnRZ7U6MVdEepSutj34` |
| BONK | `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` |
| WIF | `EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm` |

## Environment variables

| Name | Required | Default | Description |
|---|---|---|---|
| `COINGECKO_API_KEY` | yes | — | Your CoinGecko API key. Keep it server-side only. |
| `COINGECKO_API_TIER` | no | `pro` | `pro` uses `pro-api.coingecko.com` + `x-cg-pro-api-key`; `demo` uses `api.coingecko.com` + `x-cg-demo-api-key`. |
| `SOLANA_RPC_URL` | no | `https://api.mainnet-beta.solana.com` | Any mainnet RPC. A free Helius / QuickNode / Triton endpoint is recommended for production because the public RPC is rate-limited. |

Never commit `.env.local`. `.gitignore` already excludes it.

## Deploying to Vercel (free tier)

```bash
npm i -g vercel
vercel login
vercel link
vercel env add COINGECKO_API_KEY production
vercel env add COINGECKO_API_TIER production     # "pro" or "demo"
vercel env add SOLANA_RPC_URL production         # optional
vercel deploy --prod
```

No build step is needed. Vercel serves `public/` as static files and every file in `api/` as a Node serverless function. To get automatic deploys, connect the GitHub repo in the Vercel dashboard (*Project → Settings → Git*) and add the same environment variables there.

## Wallet support

- **Desktop:** any wallet that implements the [Wallet Standard](https://github.com/wallet-standard/wallet-standard) (Phantom, Solflare, Backpack, …) appears in the wallet picker. Older wallets that only inject `window.phantom.solana` / `window.solflare` / `window.solana` are supported as a fallback.
- **Mobile:** if no wallet is detected, the picker shows deep links that open the site inside the Phantom or Solflare in-app browser.
- Signing uses `solana:signAndSendTransaction` when the wallet offers it. Otherwise it uses `solana:signTransaction` and relays through `/api/send`.
- The connected wallet needs a tiny amount of SOL for the network fee.

## Limitations

- **Analog profiles are approximations.** They reflect early-stage conditions reported publicly, not exact on-chain snapshots. They describe a pattern, not a prediction.
- **CoinGecko plan.** `top_holders` may be unavailable on a Demo key. The app then skips the top-holder list and the wallet/program classification, and keeps working with the holder distribution from `info`.
- **Concentration.** Only holders that CoinGecko labels as LP are excluded from concentration. Other program accounts (lockers, vesting, unlabelled pools) still count but are flagged separately.
- **Launch venue detection** relies on the mint suffix and the pools CoinGecko currently lists. A token that launched on a launchpad without a vanity suffix and later migrated away (for example from Meteora DBC) may show up as a direct DEX pool.
- **Brand-new tokens** (minutes old) may have incomplete holder or GT data on CoinGecko. Missing values fall back to neutral defaults.
- **Caching** is per serverless instance and in-memory only. Add Redis/KV if you need shared caching.

## Attribution & disclaimer

- **Data by [CoinGecko API](https://www.coingecko.com/en/api)**, including the GeckoTerminal on-chain endpoints. The attribution is shown in the app footer, in every Blink description and in every on-chain memo.
- Built on **Solana**: mainnet RPC, the Memo program and Solana Actions/Blinks.
- **Not financial advice.** Token Autopsy shows risk signals and historical comparisons. It cannot guarantee that a token is safe or unsafe. Always do your own research.
