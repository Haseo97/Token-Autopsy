# 🔬 Token Autopsy — Instant Token Autopsy + Historical Analog for Solana

[![30-second demo of Token Autopsy](docs/demo-30s.gif)](docs/demo-30s.mp4)

30-second demo: what a flag list doesn't tell you.

Paste a Solana token mint address and get, in plain language:

- a **risk score (0–100)** with the reasons behind it,
- a **historical analog**: *“this token looks like X, which pumped / rugged because of Y”*,
- **holder concentration**, **liquidity**, **GT Score**, and on-chain mint security checks.

It works as a website, as a **Solana Action / Blink**, and every result can be **recorded on-chain** (Solana Memo program) from the user's own wallet.

> **Data by [CoinGecko API](https://www.coingecko.com/en/api)** · Built on Solana

**Live demo:** https://token-autopsy-beta.vercel.app · **Blink:** https://token-autopsy-beta.vercel.app/blink

## Why Token Autopsy is different

1. **Historical analogs with sources.** Every scan is matched against 26 real Solana cases (plus 3 archetypes) whose numbers are measured from the CoinGecko API and Solana RPC, and each case cites the sources for what happened. → [TRUMP report: closest analog MELANIA, with 4 sources](https://token-autopsy-beta.vercel.app/?address=6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN&lang=en)
2. **Catches what a flag list misses.** On CARDS, 54.5% of the supply sits in one program address that isn't a known locker or vesting contract, so it can't be assumed locked and the score is held at least at MEDIUM. → [CARDS report](https://token-autopsy-beta.vercel.app/?address=CARDSccUMFKoPRZxt5vt3ksUbxEFEcnZ3H2pd3dKxYjp&lang=en)
3. **Risk-gated swap in a Blink.** HIGH and CRITICAL tokens need a ticked risk confirmation before the Jupiter swap, honeypots and tokens with no sell route get no swap button, and Token Autopsy adds no platform fee. → [TRUMP Blink (HIGH risk)](https://token-autopsy-beta.vercel.app/blink?address=6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN&lang=en) · [on-chain proof of a swap made from it](docs/swap-onchain.png)
4. **Tested, not tuned.** `npm test` replays frozen API responses for 43 real tokens (23 fixed, including 16 stablecoins, and 20 random from CoinGecko trending and new pools) offline, without an API key. Its 492 tests check general rules rather than exact scores: risk floors, stablecoins (detection, depeg, fake look-alikes), unsellable tokens, sell-pressure ratios, program labels and EN/ID text. → [test/score.test.mjs](test/score.test.mjs)

### Screenshots

**Opening `/`:** a real autopsy (TRUMP, HIGH risk, closest analog MELANIA) loads instantly with a *Sample demo* badge. Paste any mint to scan your own token.

![Token Autopsy home page with the instant TRUMP demo](docs/home-instant-demo.png)

**How it works:** architecture flow, one card per data source (the 8 CoinGecko API endpoints used, Solana RPC calls, Jupiter exit check), and a comparison with a typical pre-swap check.

![How Token Autopsy works: data sources and comparison](docs/how-it-works.png)

**Blink (Solana Action):** the TRUMP autopsy as a Blink: risk score in the icon, top findings, exit check, *Record autopsy on-chain (Memo)*, Jupiter swap buttons behind a HIGH-risk confirmation, and the historical analog below the buttons with *“Historical pattern, not a buy or sell signal.”*

![Token Autopsy Blink for TRUMP](docs/blink-trump.png)

**On-chain attestation (Memo):** a real autopsy recorded on Solana mainnet from a user's wallet via *Record autopsy on-chain*. The Memo program stores `TokenAutopsy v1 | TRUMP 6p6x…GiPN | risk 52/100 HIGH | analog MELANIA:59% | data: CoinGecko API | 2026-12-05T09:18Z`. [View the transaction on Solana Explorer](https://explorer.solana.com/tx/5WwcXsCVnfUsyWM5ALRiRVjRYEBVHbBd1xLv9KkPK9EmPATw7ixR2k2YhnhuY19iUxm3t23oA85aE3PiZz1c7h1G).

![Token Autopsy memo attestation on Solana Explorer](docs/memo-onchain.png)

**Swap from the Blink (Jupiter):** a real swap made from the TRUMP Blink above, after ticking the HIGH-risk confirmation. Jupiter routed 0.001 SOL into TRUMP (`RouteV2` / `SwapV2` on program `JUP6Lk…aV4`) and the wallet received **+0.076708 TRUMP**, with no platform fee added by Token Autopsy. Status *Success · Finalized*. [View the transaction on Solana Explorer](https://explorer.solana.com/tx/5XsFhQyyC57rP1CZtDL9oM2KN3WExskUznKJQpZ8EdteYEnhcbndVhEZFR8tjnPSuaYR7neCu7hE2KBkUK8kihug).

![Jupiter swap from the Token Autopsy Blink on Solana Explorer](docs/swap-onchain.png)

---

## Table of contents

- [Why](#why)
- [Features](#features)
- [How it works](#how-it-works)
  - [Risk score](#risk-score)
  - [Historical analog matching](#historical-analog-matching)
- [How the CoinGecko API is used](#how-the-coingecko-api-is-used)
- [How Solana is used](#how-solana-is-used)
- [HTTP API](#http-api)
- [Languages](#languages)
- [Project structure](#project-structure)
- [Getting started (local)](#getting-started-local)
- [Tests](#tests)
- [Environment variables](#environment-variables)
- [Deploying to Vercel (free tier)](#deploying-to-vercel-free-tier)
- [Limitations](#limitations)
- [Attribution & disclaimer](#attribution--disclaimer)
- [Built for the Long Tail Hackathon — Consumer Apps](#built-for-the-long-tail-hackathon--consumer-apps)

---

## Why

Most pre-swap checkers stop at a list of red flags (“mint authority: off”, “top 10: 62%”). Token Autopsy also answers *“what usually happens to tokens that look like this?”* It compares the token's feature profile with a library of real Solana cases (LIBRA, HAWK, MELANIA, TRUMP, BONK, WIF, POPCAT, …) and explains the closest matches, including what happened to them and where they trade today.

## Features

- **Instant demo on `/`:** the home page shows a real autopsy right away (TRUMP: HIGH risk, closest analog MELANIA) with a *Sample demo* badge, no extra click. A snapshot made by the real pipeline (`public/demo/*.json`, EN + ID) renders in under a second, then is replaced by live `/api/autopsy` data. A switch shows a survivor (BONK) for contrast, and the full report opens with one click. Pasting any mint or opening `/?address=<mint>` turns the demo off.
- **Visual “How it works”:** an architecture flow (mint → CoinGecko API + Solana RPC + Jupiter → risk score + analog → Blink / Memo), one card per data source listing the exact CoinGecko endpoints and RPC calls used, and a comparison with a typical pre-swap check.
- **Risk score 0–100** with plain-language findings, each tagged with its source (CoinGecko or Solana).
- **Historical analogs:** the 3 closest cases from a library of 26 real Solana tokens (each with sources) + 3 mechanism archetypes, with shared traits, key differences, launch venue, a size comparison, and where each case trades today.
- **Holder concentration:** top 10 / 11–20 / 21–40 / rest, top-10 holder list, developer holding, LP share, and wallet vs program accounts.
- **Recent sell pressure:** sell vs buy ratio for the last 1h and 6h, plus whether top holders or the developer wallet are selling, explained in plain language and counted in the risk score.
- **Exit check (Jupiter):** quotes buying $100 of the token and selling it straight back, e.g. *“Buy $100, sell it right back: you'd get $82”*. Warns when there is no sell route (possible honeypot).
- **Liquidity & market:** liquidity, market cap, liquidity/mcap ratio, 24h volume and price change, pool age, buys/sells, ATH and drawdown.
- **GT Score** with breakdown (pool, transaction, creation, info, holders) and honeypot flag.
- **On-chain mint checks:** mint/freeze authority and Token-2022 traps (permanent delegate, transfer hook, transfer fee, default-frozen accounts).
- **Solana Action / Blink**, with a built-in Blink viewer at `/blink`.
- **Swap via Jupiter inside the Blink**, shown right after the autopsy report. There are no fees, HIGH/CRITICAL risk requires a risk confirmation, and the button is hidden for honeypots or tokens Jupiter can't sell.
- **On-chain attestation:** record an autopsy with the Memo program, signed by your wallet, and see your past records.
- **Wallet connect** via Wallet Standard (Phantom, Solflare, Backpack, …) with mobile deep links.
- **Two languages:** English (default) and Indonesian.
- **Q&A section** and GitHub link on the website.
- **Light motion, CSS only** (on `/` and `/blink`): cards press to 0.98 for 120 ms, report cards fade and rise 8 px in order (40 ms apart), the risk number counts up with the gauge (600 ms), sell/buy bars fill when their card comes into view (400 ms). Everything is under 600 ms, ease-out, never loops, and is switched off with `prefers-reduced-motion: reduce`; the final values are in the page from the start.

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

1. The API fetches CoinGecko data and reads the mint account from Solana in parallel.
2. Both are combined into one feature set: concentration, liquidity ratio, authorities, age, holders, dev share, GT Score, launch venue and momentum.
3. The feature set drives the **risk score** and the **historical analog** match.
4. The result is written as a plain-language report (EN/ID). It is shown on the website, served as a Blink, and can be recorded on-chain.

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
| Pool younger than 24 h **and** price up > 300% in 24 h | score raised to at least 25 (**MEDIUM**) |
| The 3 closest historical analogs are all RUG / DUMP cases | score raised to at least 25 (**MEDIUM**) |
| Price down > 40% in 24 h **and** liquidity < $100K | score raised to at least 25 (**MEDIUM**) |
| Honeypot flag from CoinGecko, **or** Jupiter finds a buy route but no sell route (pump.fun bonding curve included) | score raised to at least 50 (**HIGH**), swap hidden |
| One non-LP program address holds > 50% of supply and its owner program is **not** a known locker/vesting program (`lib/lockers.js`) | +10, and the score is raised to at least 25 (**MEDIUM**) |
| ≥ 40% / ≥ 20% of supply in non-LP program accounts (locker, vesting, other pool) | +8 / +4 |
| −50% in 24h / +300% in 24h | +8 / +6 |
| 24h volume < $1k | +6 |
| Recent sell pressure: sell/buy ratio ≥ 3× in the last 1h / ≥ 1.5× in 1h / ≥ 2× in 6h / ≥ 1.5× in 6h (highest applies, +2 if both windows are elevated, max +12) | +10 / +5 / +6 / +3 |
| Developer wallet sold in the analyzed trades | +10 |
| Exit check: Jupiter finds a buy route but no sell route | +35 (+20 while still on the pump.fun bonding curve, where it may only be sellable on pump.fun itself) |
| Exit check: round-trip loss ≥ 50% / ≥ 20% / ≥ 8% / ≥ 3% | +25 / +15 / +7 / +2 |
| Exit check: not tradable on Jupiter (no buy route) | +5 |
| Exit check: round-trip loss < 3% | −2 |
| Top-10/20 holder(s) selling: ≥ 2 holders or ≥ $1k sold / one small seller | +8 / +4 |
| Mint authority revoked / pool older than 180 days / wide distribution | −3 each |
| GT Score ≥ 70 | −4 |

Risk levels: **0–24 LOW**, **25–49 MEDIUM**, **50–74 HIGH**, **75–100 CRITICAL**.

**Big program holder rule.** If a single non-LP program account (an off-curve address / PDA, or an account owned by a program) holds more than 50% of supply, the report checks the account's owner program against `lib/lockers.js`: Streamflow, Streamflow Aligned Unlocks, Jupiter Lock (also used by Meteora DBC), Bonfida token-vesting, Magna Airlock V1/V2 and the Solana Foundation Rewards program. Each id comes from the project's official docs or repository (linked in the file) and was confirmed executable on mainnet. A known locker adds a neutral note (“60% of supply locked in Jupiter Lock — still check the unlock schedule”). Anything else gets +10 and a minimum of MEDIUM, because whoever controls that program can move the tokens. When the PDA's controlling program can't be read on-chain (its account is owned by the System Program), the finding says so instead of naming a program.

**Unsellable tokens are at least HIGH.** A honeypot flag or a missing sell route adds its own finding (+40 / +35 / +20 on the pump.fun curve), but additive points can't guarantee a level: a token with a good GT Score and a long history could stay MEDIUM. So after scoring, an unsellable token is lifted to exactly 50 with a visible finding (*“Can't be sold: score at least HIGH”* / *“No sell route: score at least HIGH”*), and the Blink hides the swap. This also applies to tokens still on the pump.fun bonding curve, because the Blink's swap goes through Jupiter. For official issuers the GeckoTerminal sellability flag is listed in the issuer note instead (0 points, no swap block).

**Floors after analog matching.** Three patterns can't end in LOW: a pool younger than 24 hours whose price is up more than 300% in 24 hours, a token whose three closest analogs are all RUG / DUMP cases, and a token down more than 40% in 24 hours with under $100K of liquidity (QI at −51% with thin liquidity moves from LOW 11 to MEDIUM 25). Each adds a visible finding whose points lift the score to exactly 25, so the list of findings still explains the number. Example: P=NIS at 12 hours old and +3,900% in 24 h moves from LOW 20 to MEDIUM 25 when its score alone would be low. If the score still ends LOW while the #1 analog is a RUG / DUMP case, the summary opens with a ⚠️ caution line that names that case.

**Official issuers.** `lib/issuers.js` lists stablecoins from regulated issuers (USDC and EURC by Circle, USDT by Tether, PYUSD and USDG by Paxos), each mint taken from the issuer's own documentation. For these tokens the mint authority, freeze authority, permanent delegate and transfer hook are shown as one note, *“Controlled by the official issuer”*, with 0 points and no honeypot wording. The memecoin checks that don't apply to a fiat-backed stablecoin are skipped (holder concentration, program holders, liquidity / market cap, 24 h move, ATH drawdown, developer share, sell pressure, the +10 baseline and the floors above). The historical analog section is hidden too: memecoin and project case histories say nothing about a fiat-backed stablecoin. A non-zero transfer fee still counts. PYUSD moves from CRITICAL 100 to LOW 0.

**No sell route vs. recent sells.** When Jupiter finds a buy route but no sell route, CoinGecko trades for the main pool (`pools/{pool}/trades?token=<mint>`) are checked: if the token was sold there in the last 24h, the finding is *“Jupiter can't route a sell right now; recent sells exist in the pool”* (20 points, never called a honeypot) instead of *“No route to sell”* (35). The HIGH floor for unsellable tokens still applies to non-stablecoins, and the swap stays hidden.

**Stablecoins detected from CoinGecko data.** Beyond that fallback list, `lib/stablecoins.js` recognises a stablecoin with no hand-made list: the mint must be linked to a CoinGecko coin (`coingecko_coin_id` from the on-chain token info), that coin must be in a CoinGecko stablecoin category that names its peg (*USD Stablecoin*, *EUR Stablecoin*, *GBP Stablecoin*, *CHF Stablecoin*, *SGD Stablecoin*, … any fiat currency `/simple/price` can quote), its CoinGecko price in that currency must be within 2% of 1, and CoinGecko/GeckoTerminal must not flag it as a honeypot. A failed Jupiter exit check doesn't remove the exception: it is scored as its own finding, a 0-point note says the coin is hard to exit on Solana DEXs (holders usually redeem through the issuer or a centralized exchange), and a stablecoin with the exception is capped at HIGH. Such a token gets the same treatment as PYUSD: issuer controls and treasury concentration are a 0-point note, analogs are hidden, and real problems still count (exit cost, thin Solana liquidity or volume, transfer tax). If CoinGecko does not list the coin as *Fiat-backed* (or lists it as a *Synthetic Dollar*), a short note says its backing isn't cash in a bank. Off its peg by more than 2%, a stablecoin, listed or not, loses the exception and gets a depeg finding. A stablecoin whose CoinGecko categories don't name a peg currency (for example only *Stablecoins* + *Fiat-backed Stablecoin*) is scored normally, because the peg can't be verified. Listed issuers never get the backing note. A token that only borrows a stablecoin name or symbol has no such CoinGecko link and is scored normally. Examples (live, Dec 2026): USD1, USDS, USDe, USX and EURCV moved from CRITICAL to LOW; USDP is MEDIUM because its Solana pool holds $29 and an exit loses about half; FDUSD, when Jupiter can buy it but finds no route to sell it back, keeps the exception and scores 32 MEDIUM (fixture of 2026-12-06). For a stablecoin like that, the analog section shows one card instead of memecoin analogs: the closest other CoinGecko stablecoin with the same exit pattern (buy route, no sell route), from a dated snapshot of every CoinGecko stablecoin with a Solana mint run through the Jupiter round trip (`npm run stable-peers` regenerates `lib/stable-peers.js`; on 2026-12-06, 2 of 64 had this pattern: FDUSD and USD+). The card lists what the two share and how they differ (market cap, Solana liquidity and holders, backing, chains, buy route).

**Age.** Age is the earlier of the oldest top pool and the first point of CoinGecko's holders chart. The chart is bucketed weekly and starts in October 2024, so it is only used when it is more than 7 days older than the first pool; for older tokens the age is shown as a lower bound (e.g. “2.2 years+”).

### Historical analog matching

`lib/analogs.js` is a library of **26 real Solana tokens** plus **3 recurring-mechanism archetypes**. It follows two rules:

1. **Every narrative fact is sourced.** Each case carries `sources` (URL + exact quote) from official docs, Blockworks token-transparency filings, Bubblemaps, TRM Labs, Decrypt, Cointelegraph, The Block and similar. The EN/ID text only states facts found in those quotes. The web card has an expandable *Sources* list.
2. **Every number is measured.** Feature profiles are not typed by hand. `node scripts/build-analogs.mjs` fetches them from the CoinGecko API and Solana RPC and writes `lib/analog-profiles.js` with per-field provenance:
   - CoinGecko on-chain: top-10 % minus LP-labelled holders, holder count, developer %, GT Score, liquidity, liquidity / market cap, first-pool date;
   - CoinGecko `holders_chart`: holder count at the case's reference date (when inside the chart's range);
   - CoinGecko `coins/{id}/market_chart/range`: price change in the 24 h before the reference date and in the **30 days after** it;
   - CoinGecko `coins/markets` and `coins/{id}` categories: ATH drawdown and whether CoinGecko lists the token as a memecoin;
   - Solana RPC: mint/freeze authority, Token-2022 transfer fee and sell-blocking extensions.

   Each case has a reference moment `asOf`: the sourced event date (a rug, LP pull or unlock), or `snapshot` for survivors. **Age at that moment** comes from the sourced launch date, or from the source's own timing when it is given in minutes or hours (for example QUANT: the dev sold 8 minutes after launch).

| Category | Cases | Outcome |
|---|---|---|
| Project tokens with large vesting/treasury that survived | JUP, JTO, KMNO | survived |
| Unlock-heavy tokens | PYTH, W, TNSR, TRUMP (80% affiliated allocation, 3-year unlock) | faded after its peak |
| LP pull / one-sided liquidity extraction | LIBRA, MELANIA, NYC | collapsed |
| Insider / presale concentration | HAWK | collapsed |
| pump.fun fast rugs (dev dump minutes to a day after launch) | QUANT, JENNER, RKC | collapsed |
| pump.fun memecoins that survived | Fartcoin, GOAT, PNUT, MOODENG, FWOG, CHILLGUY | survived |
| Other memecoins that survived | BONK, WIF, POPCAT, BOME | survived |
| LP burned by mistake | SLERF | volatile |
| Token-2022 transfer tax | BERN | faded after its peak |
| Archetypes | Mint/freeze authority active · Bundled launch · Token-2022 sell-blocking controls (permanent delegate, default-frozen accounts, transfer hook) | collapsed |

“Survived” is a data rule, not a price call: still trading with ≥ $500K liquidity and ≥ 50K holders after ≥ 1 year in the CoinGecko snapshot. Most survivors are still more than 90% below their ATH, and every card shows that. The unlock cases are reported as measured: in the 30 days after the cliff PYTH fell, while W, TNSR and TRUMP rose, so the lesson is about the remaining unlock overhang rather than a guaranteed dump. No documented Solana honeypot with a verifiable mint was found, so honeypots are covered by the Token-2022 archetype (sourced from the Token-2022 docs and an arXiv study of Solana rug pulls). Archetype profiles are rule thresholds, not measurements.

The scanned token and every case are turned into a normalised vector with these features and weights:

| Feature | Weight |
|---|---|
| Top 10 concentration | 3 |
| Liquidity / market cap ratio (log) | 2 |
| Absolute liquidity (log) | 2 |
| Mint authority active | 2 |
| Freeze authority active | 2 |
| Age at the reference moment (log, up to 5 years) | 3 |
| Holder count (log) | 1.5 |
| Developer holding | 1.5 |
| Launch venue: bonding-curve launchpad vs direct DEX pool | 1.5 |
| Memecoin vs project token (CoinGecko categories; unknown = 0.5) | 1.5 |
| Token-2022 transfer tax (only when either side has one) | 2 |
| Token-2022 sell-blocking controls (only when either side has them) | 2 |
| GT Score | 1 |
| 24h momentum (log) | 0.7 |

Similarity is `1 − 1.5 × weighted Euclidean distance`, then multiplied by an **age penalty** and a **concentration penalty**. Age penalty: when the scanned token has already lived much longer than the case's age at its defining event, similarity drops hard, so a token that has survived for months is not matched with a rug that happened within hours. The gap is measured in log10 days: within 0.5 (about 3×) there is no effect; beyond that, similarity is multiplied down to ×0.3 (for example a 15-month-old token against a rug at 2 days old: ×0.3; a 30-day-old token against a 5-hour rug: ×0.59). A token younger than the case gets half the penalty. Holder concentration is the most decisive trait, so when the scanned token's top 10 (excl. LP) is much *higher* than the case's, the similarity drops sharply. A gap under 15 points has no effect; 20 points gives ×0.83, 30 gives ×0.67, 40 gives ×0.5, and ≥ 49 points gives ×0.35. A token that is *less* concentrated than the case is not penalised. The result is shown as a percentage. The top 3 matches are returned. Each match lists **shared traits** and **key differences** (for example “far less liquidity: $650 vs ~$10M” or a different launch venue), so users can see why it matched. If the scanned token is itself in the library, the report says so and excludes it from its own matches.

**Neutral wording.** Analogs are described as patterns, not signals. Outcomes use plain words (*survived*, *collapsed*, *faded after its peak*, *volatile* / *bertahan*, *runtuh*, *memudar setelah puncak*, *bergejolak*), never PUMPED / RUGGED. The summary sentence reads *“Closest historical pattern: TRUMP (2025-01, faded after its peak) — 59% similar. In common: …”*. When the top match differs by 20+ points of concentration, the summary states that difference instead of the case's reasons, which would contradict the token. Below 40% it says there is no close pattern. In the Blink, the analog is left out of the icon and description and shown **below the swap buttons** with the note *“Historical pattern, not a buy or sell signal.”* The live data behind each card (launch venue, size comparison, “where are they now”) comes from CoinGecko and is described in the next section.

---

## How the CoinGecko API is used

CoinGecko is the core data source. Every market, holder, pool and score number in a report comes from the CoinGecko API, mostly its GeckoTerminal on-chain endpoints. The server calls it with a Pro or Demo key (see [Environment variables](#environment-variables)), and the key never reaches the browser.

### Endpoints

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/tokens/{address}/info` | GT Score + breakdown, holder count & distribution (top 10 / 11–20 / 21–40 / rest), mint/freeze flags, developer holding, honeypot flag, socials |
| `GET /onchain/networks/solana/tokens/{address}?include=top_pools` | price, FDV, market cap, total reserve (liquidity), 24h volume, price change, transactions (buys/sells, buyers/sellers), pool creation dates, pool DEX ids |
| `GET /onchain/networks/solana/tokens/{address}/top_holders` | top holder list with labels (e.g. LP) |
| `GET /onchain/networks/solana/pools/{pool}/trades?token={address}` | the last 300 trades (past 24h) of the most liquid pool; `token=` makes buy/sell relative to the scanned token. Used for USD sell/buy volume and to see which wallets sold. |
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | live data for all analog tokens in a single call |
| `GET /coins/markets?ids=…` | ATH, ATH date, % from ATH and circulating supply, for the scanned token and every analog |
| `GET /onchain/networks/solana/tokens/{address}/holders_chart?days=max` | holder history: first-seen date for the token's age, and holder count at each analog's event date |
| `GET /coins/{id}` (categories only) | memecoin vs project token, used in analog matching |
| `GET /coins/{id}/market_chart/range` | build script only: market cap and price around each analog's event date (24 h before, 30 days after) |

### What each part of the report gets from CoinGecko

| Report section | CoinGecko data |
|---|---|
| **Risk score** | holder concentration, developer holding, holder count, liquidity, liquidity/mcap, pool age, 24h price change, buyers vs sellers, 24h volume, % from ATH, GT Score, honeypot flag |
| **Recent sell pressure** | For 1h and 6h: USD sold vs bought, from `pools/{pool}/trades`, used only when the 300 fetched trades cover at least 80% of the window **and** each side has at least $100 and 3 trades. Otherwise (or when that one pool shows ≥ 1.5× selling while all pools together have more buys than sells) the ratio falls back to the pool transaction counts (`transactions.h1` / `h6`, summed over the top pools). Ratios are capped at 10× (shown as ">10×"), so an empty side can't produce numbers like 1637×. Each count-based window carries a `fallbackReason` (`busy`: the last 300 trades don't cover the window; `thin`: a side under $100 or 3 trades; `disagree`: the main pool contradicts all pools) and a `sampleUsd` ({sold, bought, minutes}) from the trades already fetched. The card shows a shared reason once above both windows (otherwise under each window), and for `busy` adds a line tagged *sample* so the USD figure isn't read as a total. Sellers in those trades are matched against `top_holders` (labelled LPs and on-chain program accounts excluded) and the `developer_address` from `info`. |
| **Holder concentration** | distribution buckets from `info`; top holders and their LP labels from `top_holders`. Labelled LP pools are excluded from concentration. |
| **Liquidity & market** | `top_pools` reserves, market cap, FDV, volume, buys/sells; ATH and drawdown from `coins/markets` |
| **GT Score** | `gt_score` and `gt_score_details` (pool, transaction, creation, info, holders), `gt_verified` |
| **Launch venue** | DEX ids of the token's pools (`pump-fun`/`pumpswap` → pump.fun, `raydium-launchlab` → LetsBonk/LaunchLab, `meteora-dbc`/`bags-fm` → Meteora DBC launchpad, otherwise a direct DEX pool), combined with the mint suffix (`…pump`, `…bonk`) |
| **Analog “where are they now”** | current price, market cap and % from ATH of each case, via `tokens/multi` + `coins/markets` |
| **Analog scale note** | estimated peak market cap = ATH × circulating supply, for the case and for the scanned token (current market cap if no ATH exists). Example: *“Fartcoin peaked at a ~$2.48B market cap; this token's peak was ~$451K — about 5,499× smaller. The pattern matches; the size doesn't.”* Gaps of 10× or more are also listed under key differences. Case texts never hard-code a size. |

### Tiers, caching and attribution

- `COINGECKO_API_TIER=pro` uses `pro-api.coingecko.com` with `x-cg-pro-api-key`. `demo` uses `api.coingecko.com` with `x-cg-demo-api-key`.
- Responses are cached in memory per serverless instance: 60 s for token data, 2 min for token info, 5 min for top holders and 10 min for analog status and markets. Concurrent identical requests are deduplicated.
- “Data by CoinGecko API” appears in the site footer, in every Blink description and inside every on-chain memo.

### Exit check (Jupiter)

Each autopsy also asks Jupiter whether you could actually get out:

1. `GET https://api.jup.ag/swap/v2/build?inputMint=USDC&outputMint=<token>&amount=100000000&slippageBps=100&taker=<any wallet>` quotes buying **$100** of the token.
2. `GET …/build?inputMint=<token>&outputMint=USDC&amount=<tokens from step 1>` quotes selling exactly that amount straight back.
3. The difference is shown as *“Buy $100, sell it right back: you'd get $X (−Y%)”*. It includes price impact both ways and any Token-2022 transfer tax.

`/build` uses Metis routing and, according to the [Jupiter docs](https://developers.jup.ag/docs/api-reference/swap/build), charges no swap fees. It also never returns a signed transaction here: the `taker` is only needed to shape the quote. If step 1 works but step 2 returns *No routes found*, the report warns that the token may not be sellable. Keyless calls are limited to 0.5 requests per second, so calls are serialized about 2.1 s apart and results are cached for 60 s. Set `JUPITER_API_KEY` to raise the limit.

---

## How Solana is used

Solana is used to read on-chain truth that market data can't show, and to let users act on a result: share it as a Blink or record it on-chain with their own wallet.

### On-chain reads (Solana mainnet RPC)

| Method | Used for |
|---|---|
| `getAccountInfo` (jsonParsed) | mint authority, freeze authority, supply, decimals, token program (SPL Token vs Token-2022) and Token-2022 extensions: permanent delegate, transfer hook, transfer fee, default-frozen accounts |
| `getMultipleAccounts` | owners of the top-holder addresses. Combined with an ed25519 off-curve check, this separates regular wallets from PDAs and program-owned accounts (pools, vaults, lockers). |
| `getLatestBlockhash` | building the Memo attestation transaction |
| `getSignaturesForAddress` | reading back a wallet's previous autopsy memos (`/api/history`) |
| `sendTransaction` | relay for wallets that can only `signTransaction` (`/api/send`) |

The `getMultipleAccounts` classification is also used by the sell-pressure check, so pools and program accounts in the top-holder list are never reported as “selling holders”.

These reads feed the risk score directly. An active mint authority, freeze authority, permanent delegate, transfer hook, transfer fee or default-frozen state adds risk points, and non-LP program accounts holding ≥ 20% of supply are flagged.

### On-chain attestation (Memo program)

`POST /api/actions/autopsy` builds an unsigned **legacy transaction** with a single Memo instruction, signed by the user's wallet as fee payer. Example memo:

```
TokenAutopsy v1 | LIBRA Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU | risk 55/100 HIGH | analog TRUMP:56% | data: CoinGecko API | 2026-12-04T12:27Z
```

It costs only the network fee (~0.000005 SOL), with no token approvals or transfers. `/api/history` reads these memos back for the connected wallet.

The transaction is built without `@solana/web3.js` (see `lib/b58.js` and `lib/solana.js`). web3.js depends on `rpc-websockets`/`uuid`, which crashes Vercel's Node runtime with `ERR_REQUIRE_ESM`.

### Solana Action / Blink

- `actions.json` is served at the domain root and maps `/autopsy`, `/blink` and `/api/actions/**` to the Action endpoint.
- **GET** `/api/actions/autopsy?address=<mint>&lang=en|id` returns Action metadata. The risk score, summary and top findings appear inside the Blink, and the icon is a dynamic SVG score card (`/api/card`).
- **GET** `/api/actions/autopsy` without an address returns a parameterised Action where the user types a mint address.
- **POST** `/api/actions/autopsy?address=<mint>` with body `{ "account": "<wallet>" }` returns `{ type: "transaction", transaction, message, memo }`.
- Responses include the required CORS headers plus `X-Action-Version: 2.4` and `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`.

**Swap via Jupiter (after the report).** The autopsy Blink appends swap actions after *Record autopsy on-chain* and *Full report*: **Swap 0.05 / 0.1 / 0.5 SOL** plus a custom SOL amount. They POST to `/api/actions/swap`:

| Token state | Swap in the Blink |
|---|---|
| GT honeypot flag = yes, **or** the exit check finds no sell route | Hidden, with a short explanation in the Blink description |
| No Jupiter route at all | Hidden (“swap unavailable”) |
| Risk **HIGH** or **CRITICAL** | Shown with a warning; every swap action carries a required `checkbox` parameter (“I understand this token is HIGH risk …”). The endpoint returns 400 until it's ticked. |
| Otherwise | Shown |

The policy (`lib/swappolicy.js`) is enforced **server-side** on every POST, so a client can't skip the confirmation or swap a hidden token. The swap itself:

1. `GET https://api.jup.ag/swap/v2/build?inputMint=SOL&outputMint=<token>&amount=<lamports>&taker=<wallet>&slippageBps=200&maxBytes=…`. This uses Metis routing, with no `platformFeeBps` or `feeAccount`, so **no fees are added**.
2. The returned instructions and address lookup tables are compiled into an unsigned **v0 transaction** by `lib/txv0.js`, without web3.js. `maxBytes` keeps the route within the 1232-byte limit; if it still overflows, the budget is lowered and the call retried, as the Jupiter docs recommend.
3. The transaction is simulated with a 1.4M compute-unit limit, then rebuilt with `unitsConsumed × 1.2`. A failing simulation (for example not enough SOL) returns a clear error instead of a doomed transaction.
4. The response is a standard Action `{ type: "transaction", transaction, message }`. The user's wallet signs and sends it.

**Built-in Blink viewer (`/blink`).** The app hosts its own Blink renderer, so “Open as Blink” works without third-party viewers:

```
https://token-autopsy-beta.vercel.app/blink?address=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263
```

It follows the Solana Actions spec. It GETs the Action and renders the icon, title, description, buttons and parameter inputs (text, number, select, checkbox and radio; a parameter shared by several actions, like the risk confirmation, is rendered once), then runs the POST → wallet sign → send flow. For safety it only renders actions served by this origin (`/api/actions/*`). The page also shows a share link, the raw `solana-action:` URL for Blink-enabled wallets, and a “Share on X” button.

### Wallet support

- **Desktop:** any wallet that implements the [Wallet Standard](https://github.com/wallet-standard/wallet-standard) (Phantom, Solflare, Backpack, …) appears in the wallet picker. Older wallets that only inject `window.phantom.solana` / `window.solflare` / `window.solana` are supported as a fallback.
- **Mobile:** if no wallet is detected, the picker shows deep links that open the site inside the Phantom or Solflare in-app browser.
- Signing uses `solana:signAndSendTransaction` when the wallet offers it. Otherwise it uses `solana:signTransaction` and relays through `/api/send`.
- Scanning never needs a wallet. Only recording a result on-chain does, and the wallet needs a tiny amount of SOL for the fee.

---

## HTTP API

| Method | Path | Description |
|---|---|---|
| GET | `/api/autopsy?address=<mint>&lang=en\|id` | Full autopsy JSON (risk, summary, analogs, metrics, holders, GT Score, on-chain mint data) |
| GET / POST / OPTIONS | `/api/actions/autopsy` | Solana Action (see above) |
| POST / OPTIONS | `/api/actions/swap?address=<mint>&amount=<SOL>[&confirm=yes]&lang=en\|id` | Swap action: returns an unsigned, fee-free Jupiter swap transaction (v0). GET redirects to the autopsy Action. |
| GET | `/blink?address=<mint>&lang=en\|id` | Built-in Blink viewer for the Action |
| GET | `/api/card?s=<score>&k=<LOW\|MEDIUM\|HIGH\|CRITICAL>&sym=<symbol>[&a=<analog>&o=<outcome>]&lang=en\|id` | SVG share card. The Blink icon shows only the risk score; the optional analog line uses neutral words. |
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
  "summary": "📁 This token is in our case library: LIBRA (2025-02) — … Given its current state, the closest historical pattern is TRUMP (2025-01, faded after its peak) — 56% similar. …",
  "analogSummary": "Given its current state, the closest historical pattern is TRUMP …",
  "knownCase": { "symbol": "LIBRA", "outcome": "rug", "reason": "…" },
  "analogs": [{ "symbol": "TRUMP", "similarity": 56, "baseSimilarity": 56, "concentrationGap": null, "outcome": "bleed", "outcomeWord": "faded after its peak", "headline": "…", "traits": { "same": ["…"], "diff": ["…"] }, "now": { "priceUsd": 0.0282, "fromAth": -98.6 } }],
  "sellPressure": { "pool": { "name": "LIBRA / SOL" }, "tradesAnalyzed": 30, "coverageHours": 24, "h1": { "ratio": 0.5, "ratioBy": "count", "sells": 4, "buys": 8 }, "h6": { "…": "…" }, "topHolderSellers": [], "developerSold": null },
  "exit": { "status": "ok", "amountUsd": 100, "backUsd": 98.08, "lossPct": 1.92, "buyRoute": ["…"], "sellRoute": ["…"] },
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
  actions/swap.js       POST Solana Action: Jupiter swap (fee-free, risk-gated)
  card.js               SVG share / Blink icon
  history.js            GET  /api/history
  send.js               POST /api/send (signed-tx relay)
lib/
  coingecko.js          CoinGecko API client (Pro/Demo)
  sellpressure.js       1h/6h sell pressure + top holders / developer selling
  jupiter.js            Jupiter Swap API v2 /build client, $100 round-trip exit check, swap tx builder
  swappolicy.js         who sees the swap button / needs a risk confirmation
  txv0.js               v0 transaction compiler with address lookup tables (no deps)
  solana.js             RPC reads, holder classification, Memo tx builder
  b58.js                base58 + ed25519 on-curve check (no deps)
  autopsy.js            feature extraction, risk score, analog matching, narrative (EN/ID)
  analogs.js            historical case library: sources, EN/ID narrative, outcome basis
  analog-profiles.js    GENERATED feature profiles (CoinGecko API + Solana RPC) — do not edit
  lockers.js            known locker / vesting program ids with official sources
  issuers.js            official stablecoin issuers (USDC, EURC, USDT, PYUSD, USDG) with sources (fallback list)
  stablecoins.js        stablecoin detection from CoinGecko category + peg, exception rules, peer card
  stable-peers.js       GENERATED: Jupiter exit pattern of every CoinGecko stablecoin with a Solana mint
scripts/
  build-analogs.mjs     regenerates lib/analog-profiles.js from real data
  build-demo.mjs        regenerates the instant-demo snapshots in public/demo/
  build-fixtures.mjs    records offline test fixtures (raw CoinGecko / Solana RPC / Jupiter responses)
  video/                30 s teaser from the live site (Playwright + ffmpeg, not a project dependency):
                        node scripts/video/record.mjs && node scripts/video/render.mjs
test/
  score.test.mjs        risk-score consistency rules (node:test, offline)
  support/replay.mjs    fetch record/replay, frozen clock, in-process Blink call
  fixtures/             GENERATED API snapshots, one JSON per token — do not edit
  cache.js              in-memory TTL cache
  http.js               response helpers, Action CORS headers
public/
  index.html, app.js, style.css   frontend (i18n, instant demo, Q&A, Wallet Standard connect)
  demo/                 instant-demo snapshots (trump / bonk × en / id), generated
  motion.js             count-up, staggered entrance and bar reveal triggers (the motion itself is CSS)
  sp-layout.js          where the sell-pressure card notes go (shared with the tests)
  blink.html, blink.js            built-in Blink viewer (renders + executes the Action)
  actions.json                    Solana Actions rules
dev-server.mjs          local server that mimics Vercel routing
vercel.json             clean URLs, headers for actions.json, function limits
```

The backend has **no npm dependencies**. It uses only Node ≥ 18 built-ins (`fetch`, `BigInt`, `Buffer`). The frontend lazy-loads `@solana/web3.js` from a CDN, and only for legacy injected wallets.

## Getting started (local)

Requirements: Node.js 18+ and a CoinGecko API key.

```bash
git clone https://github.com/Haseo97/Token-Autopsy.git token-autopsy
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

## Tests

The risk score is guarded by offline tests built on Node's own test runner (`node:test`); there are no test dependencies.

```bash
npm test
```

**How it works.** Each file in `test/fixtures/` is a snapshot of one token: every raw API response the real pipeline needed (CoinGecko, Solana RPC, Jupiter), plus the snapshot date (`snapshotAt`). During the test, `fetch` is answered from the fixture and `Date.now()` is frozen at the snapshot time, so the actual code in `lib/` and the Blink handler run exactly as in production, with no network access and no API key. The set covers fixed tokens (CARDS, BB84, P=NIS, QI, STONK, BONK, JUP and the stablecoins PYUSD, USDC, USDT, EURC, USD1, USDS, USDP, FDUSD, USDe, USX, EURCV, VCHF, tGBP, XSGD, GYEN, BRZ) plus about 20 random tokens from CoinGecko's `trending_pools` and `new_pools`. `npm run fixtures -- --only USDS,USDe` re-records just those fixed tokens and keeps the rest.

The tests check general rules, not exact numbers:

| Rule | Checked on |
|---|---|
| Pool < 24 h old and price up > 300% in 24 h → at least MEDIUM | fixtures that match |
| Price down > 40% in 24 h and liquidity < $100K → at least MEDIUM | fixtures that match |
| Analog #1 is RUG / DUMP → never LOW without a ⚠️ caution (report and Blink, EN + ID) | fixtures that match |
| Stablecoins (listed or detected via CoinGecko category + peg) → issuer controls add 0 points, LOW unless a real problem, no “honeypot”, no sell pressure, no analogs | 16 stablecoin fixtures |
| Same stablecoins off their peg (> 2%) → no exception, depeg finding (EN + ID) | stablecoin fixtures with a peg, price varied in memory |
| Stablecoin with the exception and a failed exit check → keeps the exception, never CRITICAL (max HIGH), authorities 0 points, hard-exit note (EN + ID) | FDUSD, EURCV + every stablecoin with the exit varied in memory |
| No sell route but sells in the last 24h → softer label, fewer points, no “honeypot” | every fixture, varied in memory |
| Peg currency only from a CoinGecko “<CODE> Stablecoin” category; none → no exception; listed issuers get no backing note | VCHF, tGBP, XSGD, GYEN, BRZ, EURC, … |
| A token renamed “USDC” without a CoinGecko stablecoin link → same score as before | every non-stablecoin fixture |
| Honeypot or no sell route → at least HIGH and no swap in the Blink (official issuers: honeypot flag stays an issuer note, LOW) | fixtures that match + every fixture re-scored with the flag switched on in memory |
| Sell/buy ratio ≤ 10×, never from a zero side | every fixture with sell pressure |
| Program label matches the owner of the mint account | every fixture |
| Every finding exists in EN and ID | every fixture |

A rule with no matching fixture shows up as *skipped*, never as passed. The suite also fails if the code makes a request that isn't in the fixture.

**Refreshing the fixtures.** Fixtures are generated, never edited by hand. To record a new snapshot (this replaces all of them):

```bash
set -a && . ./.env.local && set +a     # needs COINGECKO_API_KEY; JUPITER_API_KEY and SOLANA_RPC_URL optional
npm run fixtures                       # = node scripts/build-fixtures.mjs [--random 20] [--seed 42]
npm test
```

API keys travel only in request headers and are never written; the builder refuses to save a file that looks like it contains a key.

## Environment variables

| Name | Required | Default | Description |
|---|---|---|---|
| `COINGECKO_API_KEY` | yes | — | Your CoinGecko API key. Keep it server-side only. |
| `COINGECKO_API_TIER` | no | `pro` | `pro` uses `pro-api.coingecko.com` + `x-cg-pro-api-key`; `demo` uses `api.coingecko.com` + `x-cg-demo-api-key`. |
| `JUPITER_API_KEY` | no | — | Jupiter Developer Platform key, sent as `x-api-key`. Optional; keyless works at 0.5 req/s. |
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

## Limitations

- **Analog profiles mix two moments.** Age, holders at the event and price reactions are measured at each case's reference date, but top-10 concentration, liquidity and authorities can only be read *now* (CoinGecko and RPC have no historical snapshot of those), so for old rugs they describe the token's state today. Regenerate with `node scripts/build-analogs.mjs`. Analogs describe a pattern, not a prediction.
- **CoinGecko plan.** `top_holders` may be unavailable on a Demo key. The app then skips the top-holder list and the wallet/program classification, and keeps working with the holder distribution from `info`.
- **Concentration.** Only holders that CoinGecko labels as LP are excluded from concentration. Other program accounts (lockers, vesting, unlabelled pools) still count but are flagged separately.
- **Launch venue detection** relies on the mint suffix and the pools CoinGecko currently lists. A token that launched on a launchpad without a vanity suffix and later migrated away (for example from Meteora DBC) may show up as a direct DEX pool.
- **Jupiter limits.** Keyless Jupiter calls are limited to 0.5 req/s. Under load, the exit check may show “unavailable”; set `JUPITER_API_KEY` to avoid this. Tokens still on the pump.fun bonding curve sometimes have no Jupiter sell route even when pump.fun itself can sell them. The report flags this separately and hides the swap.
- **Brand-new tokens** (minutes old) may have incomplete holder or GT data on CoinGecko. Missing values fall back to neutral defaults.
- **Caching** is per serverless instance and in-memory only. Add Redis/KV if you need shared caching.

## Attribution & disclaimer

- **Data by [CoinGecko API](https://www.coingecko.com/en/api)**, including the GeckoTerminal on-chain endpoints. The attribution is shown in the app footer, in every Blink description and in every on-chain memo.
- Built on **Solana**: mainnet RPC, the Memo program and Solana Actions/Blinks.
- **Not financial advice.** Token Autopsy shows risk signals and historical comparisons. It cannot guarantee that a token is safe or unsafe. Always do your own research.

---

## Built for the Long Tail Hackathon — Consumer Apps

Token Autopsy was built for the **Long Tail Hackathon**, in the **Consumer Apps** track. The goal is a pre-swap check for everyday Solana users that goes beyond a red-flag list. It explains risk in plain language, adds the historical context of similar tokens, and lets users act on the result with a Blink and an on-chain record, using CoinGecko API data and Solana.
