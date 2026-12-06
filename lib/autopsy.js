// Token Autopsy engine: CoinGecko (core market + GT data) + Solana RPC (on-chain truth) -> risk + analogs.
import * as CG from './coingecko.js';
import { readMint, classifyHolders } from './solana.js';
import { ANALOGS, OUTCOME_LABEL, OUTCOME_WORD, LAUNCH_LABEL, SNAPSHOT_AT } from './analogs.js';
import { mainPool, computeSellPressure, sellPressureFactors } from './sellpressure.js';
import { roundTrip, USDC } from './jupiter.js';
import { lockerFor } from './lockers.js';
import { issuerFor } from './issuers.js';
import { stableProfile, resolveStable, stablePeerCards, pegOf, rwaProfile } from './stablecoins.js';
import { cached } from './cache.js';

const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const usd = (v) => {
  if (v === null || v === undefined) return 'n/a';
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  if (a >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toPrecision(3)}`;
};
const pct = (v, d = 1) => (v === null ? 'n/a' : `${v.toFixed(d)}%`);
export const ageText = (d, lang = 'en') => {
  const id = lang === 'id';
  if (d === null) return id ? 'tidak diketahui' : 'unknown';
  if (d < 1) return `${Math.max(1, Math.round(d * 24))} ${id ? 'jam' : 'h'}`;
  if (d < 60) return `${Math.round(d)} ${id ? 'hari' : 'days'}`;
  if (d < 365) return `${(d / 30).toFixed(0)} ${id ? 'bulan' : 'months'}`;
  return `${(d / 365).toFixed(1)} ${id ? 'tahun' : 'years'}`;
};
export const LEVELS = {
  LOW: { id: 'RENDAH', en: 'LOW' }, MEDIUM: { id: 'SEDANG', en: 'MEDIUM' },
  HIGH: { id: 'TINGGI', en: 'HIGH' }, CRITICAL: { id: 'KRITIS', en: 'CRITICAL' },
};

// ------------------------------------------------------------------ data collection
export async function collect(address) {
  const [infoR, tokR, holdersR, mintR] = await Promise.allSettled([
    CG.tokenInfo(address),
    CG.tokenWithPools(address),
    CG.topHolders(address),
    readMint(address),
  ]);
  if (tokR.status === 'rejected' && infoR.status === 'rejected') {
    const e = tokR.reason;
    const err = new Error(e?.status === 404 ? 'Token not found on CoinGecko (GeckoTerminal) for the Solana network.' : (e?.message || 'Failed to fetch CoinGecko data'));
    err.status = e?.status === 404 ? 404 : 502;
    throw err;
  }
  const info = infoR.status === 'fulfilled' ? infoR.value?.data?.attributes || {} : {};
  const tok = tokR.status === 'fulfilled' ? tokR.value?.data?.attributes || {} : {};
  const pools = tokR.status === 'fulfilled' ? (tokR.value?.included || []).filter((x) => x.type === 'pool') : [];
  const holders = holdersR.status === 'fulfilled' ? holdersR.value?.data?.attributes?.holders || [] : [];
  const mint = mintR.status === 'fulfilled' ? mintR.value : { error: String(mintR.reason?.message || mintR.reason) };

  const pool = mainPool(pools);
  const issuer = issuerFor(address); // official stablecoin: no sell-pressure analysis (trades not fetched)
  const [marketR, classesR, tradesR, chartR, catR] = await Promise.allSettled([
    info.coingecko_coin_id ? CG.coinMarkets([info.coingecko_coin_id]) : null,
    holders.length ? classifyHolders(holders.slice(0, 20).map((h) => h.address)) : {},
    pool && !issuer ? CG.poolTrades(pool.attributes.address, address) : null,
    CG.holdersChart(address, 'max'),
    info.coingecko_coin_id ? CG.coinCategories(info.coingecko_coin_id) : null,
  ]);
  const categories = catR.status === 'fulfilled' ? catR.value : null;
  // stablecoin category on CoinGecko -> one extra call for the USD/EUR peg check (nothing for other tokens)
  const prices = info.coingecko_coin_id && categories?.some((c) => /stablecoin/i.test(c))
    ? await CG.simplePrice([info.coingecko_coin_id], pegOf(categories)?.toLowerCase()).catch(() => null) : null;
  const holdersHistory = chartR.status === 'fulfilled' ? chartR.value?.data?.attributes?.token_holders_list || [] : [];
  const market = marketR.status === 'fulfilled' ? marketR.value?.[0] || null : null;
  const classes = classesR.status === 'fulfilled' ? classesR.value || {} : {};
  const trades = tradesR.status === 'fulfilled' ? tradesR.value?.data || [] : [];
  let sellPressure = null;
  if (issuer) sellPressure = { skipped: 'official_stablecoin' };
  else if (pools.length) {
    sellPressure = computeSellPressure({ pools, trades, holders, classes, developer: info.developer_address || null });
    sellPressure.pool = pool ? { address: pool.attributes.address, name: pool.attributes.name, dex: pool.relationships?.dex?.data?.id || null } : null;
  }
  return { address, info, tok, pools, holders, mint, classes, market, sellPressure, holdersHistory, categories, prices, trades, tradesPool: pool && !issuer ? pool.attributes.name : null };
}

/**
 * Detect where the token launched, from its mint suffix and the DEX ids of its pools (CoinGecko).
 * Returns { venue, dexes } — venue ∈ pumpfun | launchlab | meteoradbc | dex | unknown.
 */
export function detectLaunch(address, pools) {
  const dexes = [...new Set(pools.map((p) => p.relationships?.dex?.data?.id).filter(Boolean))];
  // Only pools where this token is the BASE count as launch evidence (other tokens can launch paired against it,
  // e.g. a pump.fun pool "QIF / $WIF").
  const baseDexes = new Set(pools.filter((p) => p.relationships?.base_token?.data?.id === `solana_${address}`).map((p) => p.relationships?.dex?.data?.id));
  const has = (...ids) => ids.some((d) => baseDexes.has(d));
  let venue = 'unknown';
  // pump.fun launch evidence: vanity mint suffix or a pump.fun bonding-curve pool. A PumpSwap pool alone is not
  // evidence (anyone can open one for any token, e.g. WIF has one).
  if (/pump$/.test(address) || has('pump-fun')) venue = 'pumpfun';
  else if (/bonk$/.test(address) || has('raydium-launchlab', 'letsbonk', 'bonk-fun')) venue = 'launchlab';
  else if (has('meteora-dbc', 'bags-fm', 'believe')) venue = 'meteoradbc';
  else if (dexes.length) venue = 'dex';
  return { venue, dexes };
}

// ------------------------------------------------------------------ features
export function features({ address, info, tok, pools, holders, mint, classes, market, sellPressure, holdersHistory = [], categories = null, prices = null, trades = null, tradesPool = null }, now = Date.now()) {
  // Sells of this token in the main pool during the last 24h (CoinGecko pools/{pool}/trades?token=<mint>, kind is relative
  // to the token). null when trades weren't fetched (listed issuers) or the pool returned none.
  const sells24 = Array.isArray(trades) && trades.length
    ? trades.filter((x) => x.attributes?.kind === 'sell' && now - Date.parse(x.attributes.block_timestamp) <= 86_400_000) : null;
  const recentSells = sells24 ? { count: sells24.length, usd: sells24.reduce((a, x) => a + (Number(x.attributes.volume_in_usd) || 0), 0), pool: tradesPool } : null;
  const launch = detectLaunch(address, pools);
  const dist = info.holders?.distribution_percentage || {};
  const top10Raw = num(dist.top_10);
  const top10List = holders.slice(0, 10);
  const isLP = (h) => /\b(LP|pool|liquidity)\b/i.test(h.label || '');
  const sumPct = (arr) => arr.reduce((s, h) => s + (num(h.percentage) || 0), 0);
  // LP pools (labelled by CoinGecko) don't count as concentration.
  const lpPct = sumPct(top10List.filter(isLP));
  // Program-controlled (PDA / program-owned, detected on Solana) but NOT a labelled LP:
  // could be a locker, vesting, another pool… shown separately, still counted as concentration.
  const programPct = sumPct(top10List.filter((h) => !isLP(h) && classes[h.address]?.kind === 'program'));
  const walletPct = top10List.length && Object.keys(classes).length
    ? sumPct(top10List.filter((h) => !isLP(h) && classes[h.address]?.kind === 'wallet')) : null;
  const top10Wallets = top10List.length ? Math.max(0, (top10Raw ?? sumPct(top10List)) - lpPct) : null; // top10 excl. LP
  const top10 = top10Wallets ?? top10Raw;

  const liquidity = num(tok.total_reserve_in_usd);
  const mcap = num(tok.market_cap_usd) ?? num(tok.fdv_usd);
  const fdv = num(tok.fdv_usd);
  const liqToMcap = liquidity !== null && mcap ? liquidity / mcap : null;

  // Age: earliest of (top pools' creation, first CoinGecko holders-chart point). The holders chart only starts in
  // Oct 2024, so for older tokens it is a lower bound (flagged when the first point already has many holders).
  const created = pools.map((p) => Date.parse(p.attributes?.pool_created_at)).filter(Boolean);
  const firstChart = holdersHistory.find((x) => x[1] > 0);
  const chartTs = firstChart ? Date.parse(firstChart[0]) : null;
  // The holders chart is bucketed weekly (a 1-hour-old token's first point is the start of the week), so it only
  // counts when it is clearly older than the first pool.
  const firstPool = Math.min(...created);
  const chartOlder = chartTs && (!Number.isFinite(firstPool) || chartTs < firstPool - 7 * 86_400_000);
  const firstSeen = chartOlder ? chartTs : firstPool;
  const ageDays = Number.isFinite(firstSeen) ? Math.max(0, (now - firstSeen) / 86_400_000) : null;
  const ageLowerBound = !!(chartOlder && firstChart[1] > 500);

  // Biggest single non-LP program-owned holder (PDA / program account) and the program that owns it.
  const progHolders = top10List
    .filter((h) => !isLP(h) && classes[h.address]?.kind === 'program')
    .map((h) => ({ address: h.address, pct: num(h.percentage) || 0, owner: classes[h.address]?.owner || null, label: h.label || null }))
    .sort((a, b) => b.pct - a.pct);
  const bigProgram = progHolders[0] || null;

  const main = pools[0]?.attributes || {};
  const change24h = num(main.price_change_percentage?.h24);
  const change1h = num(main.price_change_percentage?.h1);
  let buys = 0, sells = 0, buyers = 0, sellers = 0;
  for (const p of pools) {
    const t = p.attributes?.transactions?.h24 || {};
    buys += t.buys || 0; sells += t.sells || 0; buyers += t.buyers || 0; sellers += t.sellers || 0;
  }

  const onchainOk = mint && mint.isMint;
  const mintActive = onchainOk ? !!mint.mintAuthority : info.mint_authority === 'yes' ? true : info.mint_authority === 'no' ? false : null;
  const freezeActive = onchainOk ? !!mint.freezeAuthority : info.freeze_authority === 'yes' ? true : info.freeze_authority === 'no' ? false : null;

  const F = {
    name: info.name || tok.name, symbol: info.symbol || tok.symbol, image: info.image_url || tok.image_url,
    priceUsd: num(tok.price_usd), mcap, fdv, liquidity, liqToMcap, volume24h: num(tok.volume_usd?.h24),
    top10, top10Raw, top10Wallets, programPct, walletPct, lpPct, dist,
    holdersCount: num(info.holders?.count), devPct: num(info.developer_holding_percentage),
    developer: info.developer_address || null,
    gtScore: num(info.gt_score), gtDetails: info.gt_score_details || null, gtVerified: !!info.gt_verified,
    honeypot: info.is_honeypot || 'unknown',
    mintActive, freezeActive, ageDays, change24h, change1h, buys, sells, buyers, sellers,
    poolsCount: pools.length,
    ageLowerBound, bigProgram, holdersHistory,
    issuerStatic: issuerFor(address),
    recentSells,
    stable: stableProfile(info.coingecko_coin_id || null, categories, prices),
    rwa: rwaProfile(info.coingecko_coin_id || null, categories),
    isMeme: categories ? (categories.some((c) => /meme/i.test(c)) ? 1 : 0) : null, // CoinGecko categories
    taxBps: mint?.isMint ? mint.transferFeeBps || 0 : 0,
    sellControl: mint?.isMint && (mint.permanentDelegate || mint.defaultFrozen || mint.transferHook) ? 1 : 0,
    sellPressure,
    launch: launch.venue, dexes: launch.dexes,
    coinId: info.coingecko_coin_id || null,
    ath: market?.ath ?? null, athDate: market?.ath_date ?? null, fromAth: market?.ath_change_percentage ?? null,
    peakMcap: market?.ath && market?.circulating_supply ? market.ath * market.circulating_supply : null,
    socials: { website: info.websites?.[0] || null, twitter: info.twitter_handle || null, telegram: info.telegram_handle || null },
  };
  resolveStable(F); // provisional (exit check not known yet); score() resolves again with it
  return F;
}

// ------------------------------------------------------------------ risk score
export function score(F, mint, lang) {
  const t = (id, en) => (lang === 'id' ? id : en);
  const age = (d) => ageText(d, lang);
  const factors = [];
  const add = (points, severity, title, human, source) => factors.push({ points, severity, title, human, source });

  // Stablecoin exception: listed official issuer (fallback) or detected via CoinGecko category + peg + exit check.
  resolveStable(F);
  const iss = F.issuer;
  // issuer-managed assets: stablecoins and tokenized commodities / stocks / ETFs share the same exception
  const stable = iss?.kind === 'stablecoin' || iss?.kind === 'tokenized';
  const money = (peg, v) => (v === null || v === undefined ? 'n/a' : peg === 'USD' ? `$${v.toFixed(4)}` : peg === 'EUR' ? `€${v.toFixed(4)}` : `${v.toFixed(4)} ${peg}`);
  const devTxt = (d) => `${d >= 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(2)}%`;
  // Off its peg (> 2 %): no exception; this is a real problem and counts.
  if (F.depeg) {
    const d = Math.abs(F.depeg.deviation);
    const pts = d >= 0.1 ? 30 : d >= 0.05 ? 20 : 12;
    add(pts, d >= 0.05 ? 'critical' : 'high',
      t(`Lepas dari peg: ${money(F.depeg.peg, F.depeg.price)} (${devTxt(F.depeg.deviation)})`, `Off its peg: ${money(F.depeg.peg, F.depeg.price)} (${devTxt(F.depeg.deviation)})`),
      t(`CoinGecko mencatat stablecoin ini di ${money(F.depeg.peg, F.depeg.price)}, lebih dari 2% dari 1 ${F.depeg.peg}. Karena lepas dari peg, kontrol penerbit dan konsentrasi holder dinilai seperti token biasa.`,
        `CoinGecko prices this stablecoin at ${money(F.depeg.peg, F.depeg.price)}, more than 2% away from 1 ${F.depeg.peg}. Because it is off its peg, issuer controls and holder concentration are scored like any other token.`),
      'coingecko');
  }
  if (iss) {
    const ctrl = [];
    if (F.mintActive === true) ctrl.push('mint authority');
    if (F.freezeActive === true) ctrl.push('freeze authority');
    if (mint?.isMint && mint.permanentDelegate) ctrl.push('permanent delegate');
    if (mint?.isMint && mint.transferHook) ctrl.push('transfer hook');
    if (mint?.isMint && mint.defaultFrozen) ctrl.push('default-frozen accounts');
    if (F.honeypot === 'yes') ctrl.push(t('pembatasan transfer yang ditandai GeckoTerminal', 'transfer restrictions flagged by GeckoTerminal'));
    const list = ctrl.join(', ');
    if (iss.kind === 'tokenized') {
      const cls = { commodity: ['komoditas', 'commodity'], stock: ['saham', 'stock'], etf: ['ETF', 'ETF'] }[iss.assetClass] || ['aset', 'asset'];
      const ctl = ctrl.length ? t(` Kontrol on-chain-nya (${list}) dan supply yang dipegang penerbit adalah cara kerja produk seperti ini, jadi tidak dihitung sebagai risiko.`, ` Its on-chain controls (${list}) and the supply held by the issuer are how this kind of product works, so they are not counted as risk.`) : '';
      add(0, 'low', t(`Aset ${cls[0]} tokenisasi: ${iss.issuer}`, `Tokenized ${cls[1]}: ${iss.issuer}`),
        t(`CoinGecko mencatat ${iss.symbol} di kategori “${iss.category}”: token ini mewakili ${cls[0]} yang dipegang penerbit, bukan memecoin.${ctl} Harganya mengikuti aset aslinya, dan nilainya bergantung pada penerbit serta proses penebusan. Sumber: ${iss.source}`,
          `CoinGecko lists ${iss.symbol} under “${iss.category}”: it represents a ${cls[1]} held by the issuer, not a memecoin.${ctl} Its price follows the underlying asset, and its value depends on the issuer and on redemption. Source: ${iss.source}`),
        'coingecko+solana');
    } else if (iss.auto) {
      // detected from CoinGecko data (category + peg), not from the hand-made issuer list
      const ctl = ctrl.length ? t(` Kontrol on-chain-nya (${list}) dan supply yang dipegang penerbit itu normal untuk stablecoin, jadi tidak dihitung sebagai risiko.`, ` Its on-chain controls (${list}) and the supply held by the issuer are normal for a stablecoin, so they are not counted as risk.`) : '';
      add(0, 'low', t(`Stablecoin yang dikendalikan penerbit: ${iss.issuer}`, `Issuer-controlled stablecoin: ${iss.issuer}`),
        t(`CoinGecko mencatat ${iss.symbol} sebagai stablecoin ${iss.peg}, dan harganya masih di peg (${money(iss.peg, iss.price)}, ${devTxt(iss.deviation)}).${ctl} Sumber: ${iss.source}`,
          `CoinGecko lists ${iss.symbol} as a ${iss.peg} stablecoin, and it trades on its peg (${money(iss.peg, iss.price)}, ${devTxt(iss.deviation)}).${ctl} Source: ${iss.source}`),
        'coingecko+solana');
    } else add(0, 'low', t(`Dikendalikan penerbit resmi: ${iss.issuer}`, `Controlled by the official issuer: ${iss.issuer}`),
      ctrl.length
        ? t(`${iss.symbol} adalah stablecoin resmi dari ${iss.issuer}. Kontrol on-chain (${list}) dipegang penerbit untuk kepatuhan regulasi, jadi tidak dihitung sebagai risiko. Sumber alamat mint: ${iss.source}`,
            `${iss.symbol} is an official stablecoin issued by ${iss.issuer}. Its on-chain controls (${list}) are held by the issuer for regulatory compliance, so they are not counted as risk. Mint address source: ${iss.source}`)
        : t(`${iss.symbol} adalah stablecoin resmi dari ${iss.issuer}. Sumber alamat mint: ${iss.source}`, `${iss.symbol} is an official stablecoin issued by ${iss.issuer}. Mint address source: ${iss.source}`),
      'solana');
    // Backing per CoinGecko categories: not cash in a bank -> one short note (0 points), different depeg risk.
    if (iss.backing === 'synthetic') add(0, 'low', t('Stablecoin sintetis', 'Synthetic stablecoin'),
      t(`CoinGecko mengelompokkan ${iss.symbol} sebagai dolar sintetis: jaminannya bukan uang tunai di bank, jadi risiko lepas peg-nya berbeda dari stablecoin yang dijamin fiat.`,
        `CoinGecko classifies ${iss.symbol} as a synthetic dollar: its backing isn't cash in a bank, so its depeg risk is different from a fiat-backed stablecoin.`), 'coingecko');
    else if (iss.backing === 'unclassified') add(0, 'low', t('Jaminan tidak tercatat sebagai fiat', 'Backing not listed as fiat'),
      t(`CoinGecko tidak mengelompokkan ${iss.symbol} sebagai stablecoin yang dijamin fiat, jadi jaminannya mungkin bukan uang tunai di bank dan risiko lepas peg-nya bisa berbeda.`,
        `CoinGecko doesn't list ${iss.symbol} as fiat-backed, so its backing may not be cash in a bank and its depeg risk can be different.`), 'coingecko');
    if (mint?.isMint && mint.transferFeeBps > 0) add(mint.transferFeeBps >= 500 ? 15 : 6, 'medium', t(`Pajak transfer ${(mint.transferFeeBps / 100).toFixed(2)}%`, `${(mint.transferFeeBps / 100).toFixed(2)}% transfer tax`), t('Setiap transfer dipotong biaya oleh kontrak token.', 'Every transfer is taxed by the token contract.'), 'solana');
  } else {
    // On-chain authority checks (Solana RPC)
    if (F.mintActive === true) add(22, 'high', t('Mint authority aktif', 'Mint authority is active'), t('Developer masih bisa mencetak token baru kapan saja — supply Anda bisa diencerkan lalu di-dump.', 'The developer can still mint new tokens at any time — your share can be diluted and dumped.'), 'solana');
    else if (F.mintActive === false) add(-3, 'good', t('Mint authority dicabut', 'Mint authority revoked'), t('Tidak ada yang bisa mencetak token baru. Supply tetap.', 'Nobody can mint new tokens. Supply is fixed.'), 'solana');
    if (F.freezeActive === true) add(18, 'high', t('Freeze authority aktif', 'Freeze authority is active'), t('Penerbit bisa membekukan wallet Anda sehingga token tidak bisa dijual (pola honeypot).', 'The issuer can freeze your wallet so you cannot sell (honeypot pattern).'), 'solana');
    if (mint?.isMint) {
      if (mint.permanentDelegate) add(30, 'critical', 'Permanent delegate (Token-2022)', t('Ada alamat yang bisa memindahkan/membakar token dari wallet MANA PUN tanpa izin Anda.', 'An address can move/burn tokens from ANY wallet without your permission.'), 'solana');
      if (mint.transferHook) add(10, 'medium', 'Transfer hook (Token-2022)', t('Setiap transfer menjalankan program pihak ketiga — bisa dipakai untuk memblokir penjualan.', 'Every transfer runs a third-party program — it can be used to block sells.'), 'solana');
      if (mint.transferFeeBps > 0) add(mint.transferFeeBps >= 500 ? 15 : 6, mint.transferFeeBps >= 500 ? 'high' : 'medium', t(`Pajak transfer ${(mint.transferFeeBps / 100).toFixed(2)}%`, `${(mint.transferFeeBps / 100).toFixed(2)}% transfer tax`), t('Setiap transfer/jual dipotong biaya oleh kontrak token.', 'Every transfer/sell is taxed by the token contract.'), 'solana');
      if (mint.defaultFrozen) add(20, 'high', t('Akun baru otomatis dibekukan', 'New accounts are frozen by default'), t('Token-2022 dengan default state "frozen" — pembeli bisa terkunci.', 'Token-2022 with default state "frozen" — buyers can get locked.'), 'solana');
    }
  }
  // Official issuers: GeckoTerminal's sellability flag reflects the issuer's compliance controls -> issuer note only.
  if (F.honeypot === 'yes' && !iss) add(40, 'critical', t('Terdeteksi honeypot', 'Honeypot detected'), t('CoinGecko/GeckoTerminal menandai token ini tidak bisa dijual.', 'CoinGecko/GeckoTerminal flags this token as unsellable.'), 'coingecko');

  // Holder concentration (not meaningful for an official stablecoin: supply sits with exchanges / the issuer's treasury)
  const c = stable ? null : F.top10;
  if (c !== null) {
    const lbl = F.lpPct > 0 ? t('Top 10 holder (di luar LP)', 'Top 10 holders (excl. LP)') : t('Top 10 holder', 'Top 10 holders');
    const hold = t(`${lbl} pegang ${pct(c)}`, `${lbl} own ${pct(c)}`);
    if (c >= 80) add(25, 'critical', hold, t('Segelintir wallet menguasai hampir seluruh supply. Satu aksi jual dari mereka bisa menghancurkan harga.', 'A handful of wallets control almost all supply. One sell from them can crush the price.'), 'coingecko+solana');
    else if (c >= 60) add(18, 'high', hold, t('Kepemilikan sangat terkonsentrasi — risiko dump besar.', 'Very concentrated ownership — big dump risk.'), 'coingecko+solana');
    else if (c >= 40) add(9, 'medium', hold, t('Konsentrasi cukup tinggi; pantau pergerakan whale.', 'Fairly concentrated; watch the whales.'), 'coingecko+solana');
    else if (c >= 25) add(3, 'low', hold, t('Distribusi wajar untuk token berkapitalisasi menengah.', 'Reasonable distribution for a mid-cap token.'), 'coingecko+solana');
    else if ((F.holdersCount ?? 0) >= 1000) add(-3, 'good', t(`${lbl} hanya ${pct(c)}`, `${lbl} own only ${pct(c)}`), t('Distribusi holder lebar — sulit dimanipulasi satu pihak.', 'Wide holder distribution — hard for one party to manipulate.'), 'coingecko+solana');
    else add(0, 'low', hold, t('Angka rendah, tapi jumlah holder masih sedikit — sebagian besar supply kemungkinan masih di bonding curve/LP.', 'Low number, but there are few holders — most supply is likely still in the bonding curve/LP.'), 'coingecko+solana');
  }
  // One program account holding > 50% that is NOT a known locker/vesting program -> at least MEDIUM risk.
  let floorMedium = false;
  const bp = stable ? null : F.bigProgram;
  if (bp && bp.pct > 50) {
    const locker = lockerFor(bp.owner);
    const knownOwner = bp.owner && bp.owner !== '11111111111111111111111111111111';
    const who = knownOwner ? `${bp.owner.slice(0, 4)}…${bp.owner.slice(-4)}` : null;
    if (locker) {
      add(0, 'low', t(`${pct(bp.pct)} supply dikunci di ${locker.name}`, `${pct(bp.pct)} of supply locked in ${locker.name}`),
        t(`Satu alamat memegang ${pct(bp.pct)} supply, dan alamat itu milik program locker/vesting yang dikenal (${locker.name}). Tetap cek jadwal unlock-nya.`,
          `One address holds ${pct(bp.pct)} of supply and it belongs to a known locker/vesting program (${locker.name}). Still check the unlock schedule.`), 'solana');
    } else {
      floorMedium = true;
      add(10, 'high', t(`Satu alamat program memegang ${pct(bp.pct)} supply`, `One program address holds ${pct(bp.pct)} of supply`),
        who
          ? t(`Lebih dari separuh supply ada di satu akun program (bukan LP), dimiliki program ${who} yang tidak dikenali sebagai locker atau vesting. Siapa pun yang mengendalikan program itu bisa memindahkan token tersebut.`,
              `More than half the supply sits in one program account (not an LP), owned by program ${who}, which isn't a known locker or vesting contract. Whoever controls that program can move those tokens.`)
          : t(`Lebih dari separuh supply ada di satu alamat turunan program (PDA, bukan LP). Program yang mengendalikannya tidak bisa diidentifikasi dari on-chain dan bukan locker/vesting yang dikenal, jadi tidak ada jaminan token itu terkunci.`,
              `More than half the supply sits in one program-derived address (PDA, not an LP). The program controlling it can't be identified on-chain and it isn't a known locker/vesting contract, so there's no guarantee those tokens are locked.`), 'solana');
    }
  }
  if (!stable && F.programPct >= 20) add(F.programPct >= 40 ? 8 : 4, 'medium', t(`${pct(F.programPct)} supply di alamat program (non-LP)`, `${pct(F.programPct)} of supply in program addresses (non-LP)`), t('Dicek on-chain: alamat ini PDA/milik program (bisa locker, vesting, atau pool lain). Pastikan jadwal unlock-nya jelas.', 'Checked on-chain: these are PDAs/program-owned (locker, vesting or another pool). Make sure the unlock schedule is clear.'), 'solana');
  if (!stable && F.devPct !== null && F.devPct >= 5) add(F.devPct >= 15 ? 14 : 7, F.devPct >= 15 ? 'high' : 'medium', t(`Developer pegang ${pct(F.devPct)}`, `Developer holds ${pct(F.devPct)}`), t('Wallet pembuat token masih memegang porsi besar.', 'The creator wallet still holds a large share.'), 'coingecko');
  if (!stable && F.holdersCount !== null) { // a stablecoin's holder count on one chain is distribution, not risk
    if (F.holdersCount < 200) add(12, 'high', t(`Hanya ${F.holdersCount} holder`, `Only ${F.holdersCount} holders`), t('Sangat sedikit pemegang — pasar mudah digerakkan.', 'Very few holders — the market is easy to move.'), 'coingecko');
    else if (F.holdersCount < 2000) add(5, 'medium', `${F.holdersCount.toLocaleString('en-US')} holders`, t('Basis holder masih kecil.', 'Holder base is still small.'), 'coingecko');
  }

  // Liquidity
  if (F.liquidity !== null) {
    if (F.liquidity < 10_000) add(18, 'high', t(`Likuiditas cuma ${usd(F.liquidity)}`, `Liquidity only ${usd(F.liquidity)}`), t('Jual sedikit saja sudah slippage besar; mudah ditarik/dimanipulasi.', 'Even a small sell causes huge slippage; easy to pull/manipulate.'), 'coingecko');
    else if (F.liquidity < 50_000) add(9, 'medium', t(`Likuiditas ${usd(F.liquidity)}`, `Liquidity ${usd(F.liquidity)}`), t('Likuiditas tipis untuk transaksi besar.', 'Thin liquidity for larger trades.'), 'coingecko');
  }
  if (!stable && F.liqToMcap !== null) {
    if (F.liqToMcap < 0.01) add(14, 'high', t(`Likuiditas hanya ${pct(F.liqToMcap * 100, 2)} dari market cap`, `Liquidity is only ${pct(F.liqToMcap * 100, 2)} of market cap`), t('Market cap “di atas kertas” jauh lebih besar dari uang yang benar-benar bisa keluar.', 'The “paper” market cap is far bigger than the money that can actually exit.'), 'coingecko');
    else if (F.liqToMcap < 0.03) add(6, 'medium', t(`Likuiditas ${pct(F.liqToMcap * 100, 2)} dari market cap`, `Liquidity is ${pct(F.liqToMcap * 100, 2)} of market cap`), t('Rasio likuiditas terhadap market cap rendah.', 'Low liquidity-to-market-cap ratio.'), 'coingecko');
  }

  // Age & momentum
  if (F.ageDays !== null) {
    // a young pool is a memecoin signal; for issuer-managed assets (stablecoins, tokenized assets) it isn't a risk by itself
    if (!stable && F.ageDays < 1) add(12, 'high', t(`Umur pool ${age(F.ageDays)}`, `Pool age ${age(F.ageDays)}`), t('Token sangat baru — mayoritas rug terjadi di 24 jam pertama.', 'Brand-new token — most rugs happen in the first 24 hours.'), 'coingecko');
    else if (!stable && F.ageDays < 7) add(6, 'medium', t(`Umur pool ${age(F.ageDays)}`, `Pool age ${age(F.ageDays)}`), t('Belum teruji waktu.', 'Not yet tested by time.'), 'coingecko');
    else if (F.ageDays > 180 && !(F.fromAth !== null && F.fromAth < -90)) add(-3, 'good', t(`Sudah ${age(F.ageDays)}`, `${age(F.ageDays)} old`), t('Sudah bertahan cukup lama di pasar.', 'Has survived in the market for a while.'), 'coingecko');
  }
  if (!stable && F.change24h !== null) {
    if (F.change24h > 300) add(6, 'medium', t(`Naik ${pct(F.change24h, 0)} dalam 24 jam`, `Up ${pct(F.change24h, 0)} in 24h`), t('Kenaikan parabolik — fase di mana insider biasanya mulai jual.', 'Parabolic move — the phase where insiders usually start selling.'), 'coingecko');
    if (F.change24h < -50) add(8, 'high', t(`Turun ${pct(F.change24h, 0)} dalam 24 jam`, `Down ${pct(F.change24h, 0)} in 24h`), t('Sedang ada aksi jual besar.', 'Heavy selling is underway.'), 'coingecko');
  }
  if (!stable && F.fromAth !== null && F.fromAth < -90) add(12, 'high', t(`Sudah jatuh ${pct(Math.abs(F.fromAth), 1)} dari ATH`, `Already down ${pct(Math.abs(F.fromAth), 1)} from ATH`), t(`ATH ${usd(F.ath)} pada ${String(F.athDate).slice(0, 10)}. Token yang anjlok >90% biasanya sudah di-dump oleh pemegang awal.`, `ATH ${usd(F.ath)} on ${String(F.athDate).slice(0, 10)}. Tokens down >90% have usually been dumped by early holders.`), 'coingecko');
  else if (!stable && F.fromAth !== null && F.fromAth < -75) add(5, 'medium', t(`Turun ${pct(Math.abs(F.fromAth), 0)} dari ATH`, `Down ${pct(Math.abs(F.fromAth), 0)} from ATH`), t('Masih jauh di bawah harga puncaknya.', 'Still far below its peak price.'), 'coingecko');
  if (F.volume24h !== null && F.liquidity && F.volume24h < 1000 && F.liquidity > 0) add(6, 'medium', t(`Volume 24j cuma ${usd(F.volume24h)}`, `24h volume only ${usd(F.volume24h)}`), t('Hampir tidak ada aktivitas perdagangan — token “sepi”/mati.', 'Almost no trading activity — the token looks dead.'), 'coingecko');
  // Exit check (Jupiter round trip: buy $100, sell straight back)
  const ex = F.exit;
  const onCurve = (F.dexes || []).includes('pump-fun'); // still on the pump.fun bonding curve
  if (ex?.status === 'no_sell_route' && onCurve) add(20, 'high', t('Tidak ada rute jual di Jupiter', 'No sell route on Jupiter'), t('Jupiter bisa membeli token ini, tapi tidak menemukan rute untuk menjualnya kembali. Token ini masih di bonding curve pump.fun — coba cek apakah bisa dijual langsung di pump.fun sebelum membeli. Kalau tidak, token ini mungkin tidak bisa dijual.', "Jupiter can buy this token but can't find any route to sell it back. It is still on the pump.fun bonding curve — check whether it can be sold on pump.fun itself before buying. If not, you may not be able to sell it."), 'jupiter');
  else if (ex?.status === 'no_sell_route' && F.recentSells?.count > 0) {
    // Jupiter has no sell route right now, but CoinGecko trades show real sells in the pool: not "unsellable".
    const rs = F.recentSells;
    add(20, 'high', t('Jupiter belum bisa merutekan penjualan; ada transaksi jual baru di pool', "Jupiter can't route a sell right now; recent sells exist in the pool"),
      t(`Jupiter bisa menemukan rute beli, tapi saat ini tidak menemukan rute untuk menjual kembali. Data trade CoinGecko menunjukkan ${rs.count} transaksi jual (${usd(rs.usd)}) dalam 24 jam terakhir${rs.pool ? ` di pool ${rs.pool}` : ''}, jadi token ini masih bisa dijual di sana, hanya tidak lewat Jupiter saat ini.`,
        `Jupiter can route a buy but can't find a route to sell it back right now. CoinGecko trades show ${rs.count} sell${rs.count === 1 ? '' : 's'} (${usd(rs.usd)}) in the last 24h${rs.pool ? ` in the ${rs.pool} pool` : ''}, so it can still be sold there, just not through Jupiter at the moment.`), 'jupiter+coingecko');
  }
  else if (ex?.status === 'no_sell_route' && stable) add(35, 'critical', t('Tidak ada rute untuk menjual', 'No route to sell'), t('Jupiter bisa menemukan rute beli, tapi tidak menemukan rute untuk menjual token ini kembali, dan CoinGecko tidak mencatat transaksi jual dalam 24 jam terakhir. Lewat DEX Solana, token ini mungkin tidak bisa dijual kembali.', "Jupiter can route a buy but can't find any route to sell this token back, and CoinGecko shows no sells in the last 24h. Through Solana DEXs you may not be able to sell it back."), 'jupiter');
  else if (ex?.status === 'no_sell_route') add(35, 'critical', t('Tidak ada rute untuk menjual', 'No route to sell'), t(`Jupiter bisa menemukan rute beli, tapi tidak menemukan rute untuk menjual token ini kembali. Token ini mungkin tidak bisa dijual (honeypot).`, `Jupiter can route a buy but can't find any route to sell this token back. You may not be able to sell it (honeypot risk).`), 'jupiter');
  else if (ex?.status === 'no_buy_route') add(5, 'medium', t('Tidak bisa diperdagangkan di Jupiter', 'Not tradable on Jupiter'), t('Jupiter tidak menemukan rute untuk membeli token ini, jadi cek bisa-keluar tidak bisa dilakukan.', "Jupiter found no route to buy this token, so the exit check couldn't run."), 'jupiter');
  else if (ex?.status === 'ok') {
    const back = usd(ex.backUsd);
    const delta = ex.lossPct >= 0 ? `−${ex.lossPct.toFixed(1)}%` : `+${(-ex.lossPct).toFixed(1)}%`;
    const line = t(`Beli $${ex.amountUsd}, dijual lagi dapat ${back} (${delta}).`, `Buy $${ex.amountUsd}, sell it right back: you'd get ${back} (${delta}).`);
    if (ex.lossPct >= 50) add(25, 'critical', t(`Keluar sangat mahal: hilang ${ex.lossPct.toFixed(0)}%`, `Very costly exit: lose ${ex.lossPct.toFixed(0)}%`), `${line} ${t('Likuiditas atau pajak token membuat sebagian besar uang hilang saat menjual.', 'Thin liquidity or a token tax eats most of your money when you sell.')}`, 'jupiter');
    else if (ex.lossPct >= 20) add(15, 'high', t(`Keluar mahal: hilang ${ex.lossPct.toFixed(0)}%`, `Costly exit: lose ${ex.lossPct.toFixed(0)}%`), `${line} ${t('Selisih ini terjadi bahkan tanpa harga bergerak.', 'You lose this much even if the price does not move at all.')}`, 'jupiter');
    else if (ex.lossPct >= 8) add(7, 'medium', t(`Biaya keluar ${ex.lossPct.toFixed(1)}%`, `Exit costs ${ex.lossPct.toFixed(1)}%`), line, 'jupiter');
    else if (ex.lossPct >= 3) add(2, 'low', t(`Biaya keluar ${ex.lossPct.toFixed(1)}%`, `Exit costs ${ex.lossPct.toFixed(1)}%`), line, 'jupiter');
    else add(-2, 'good', t('Bisa keluar dengan mudah', 'Easy to exit'), line, 'jupiter');
  }

  // Recent sell pressure (1h / 6h) + top holders / developer selling — replaces the old 24h seller-count check.
  if (!F.sellPressure?.skipped) for (const f of sellPressureFactors(F.sellPressure, lang, usd)) add(f.points, f.severity, f.title, f.human, f.source);

  // GT Score
  if (F.gtScore !== null) {
    const g = F.gtScore.toFixed(0);
    if (stable && F.gtScore < 50) { /* GT Score penalties reflect memecoin-style pool/holder signals: not used for stablecoins */ }
    else if (F.gtScore < 30) add(10, 'high', t(`GT Score rendah (${g})`, `Low GT Score (${g})`), t('Skor kualitas GeckoTerminal rendah (info, holder, pool, transaksi).', 'Low GeckoTerminal quality score (info, holders, pool, transactions).'), 'coingecko');
    else if (F.gtScore < 50) add(4, 'medium', `GT Score ${g}`, t('Skor kualitas GeckoTerminal di bawah rata-rata.', 'Below-average GeckoTerminal quality score.'), 'coingecko');
    else if (F.gtScore >= 70) add(-4, 'good', t(`GT Score bagus (${g})`, `Good GT Score (${g})`), t('Skor kualitas GeckoTerminal tinggi.', 'High GeckoTerminal quality score.'), 'coingecko');
  }

  // Stablecoin that is hard to leave on Solana DEXs: how holders actually exit (0-point note).
  if (stable && (ex?.status === 'no_sell_route' || ex?.status === 'no_buy_route' || (ex?.status === 'ok' && ex.lossPct >= 20))) {
    add(0, 'low', t('Sulit keluar lewat DEX Solana', 'Hard to exit on Solana DEXs'),
      t('Sulit keluar lewat DEX Solana. Pemegang biasanya menebus lewat penerbit atau exchange terpusat.', 'Hard to exit on Solana DEXs. Holders usually redeem through the issuer or a centralized exchange.'), 'jupiter');
  }
  const raw = factors.reduce((s, f) => s + f.points, 0);
  // +10 baseline: every memecoin carries risk (not applied to official stablecoins)
  let value = Math.round(clamp(raw + (stable ? 0 : 10), 0, 100));
  if (floorMedium && value < 25) value = 25; // single unknown program holder > 50% => never below MEDIUM
  // A stablecoin with the exception (on peg, no honeypot flag) is at most HIGH: exit problems alone can't make it CRITICAL.
  if (stable && value > 74) value = 74;
  const levelKey = value >= 75 ? 'CRITICAL' : value >= 50 ? 'HIGH' : value >= 25 ? 'MEDIUM' : 'LOW';
  factors.sort((a, b) => b.points - a.points);
  return { value, levelKey, level: LEVELS[levelKey][lang], factors };
}

/**
 * Floors applied after analog matching (the score alone can miss these patterns). Each adds a visible finding whose
 * points lift the score to exactly 25 (MEDIUM), so the factor list still explains the number.
 *  1. pool younger than 24h AND price up > 300% in 24h  -> at least MEDIUM
 *  2. the top 3 analogs are all RUG / DUMP cases         -> never LOW
 *  3. price down > 40% in 24h AND liquidity < $100K     -> at least MEDIUM
 * Not applied to official stablecoins.
 */
export function applyFloors(S, F, analogs, lang) {
  unsellableFloor(S, F, lang);
  if (F.issuer?.kind === 'stablecoin' || F.issuer?.kind === 'tokenized') return S;
  const t = (id, en) => (lang === 'id' ? id : en);
  const rules = [];
  if (F.ageDays !== null && F.ageDays < 1 && F.change24h !== null && F.change24h > 300) {
    rules.push({
      title: t('Token baru dengan kenaikan ekstrem', 'Brand-new token with an extreme pump'),
      human: t(`Pool berumur ${ageText(F.ageDays, 'id')} dan harga naik ${pct(F.change24h, 0)} dalam 24 jam. Kombinasi ini sering terjadi tepat sebelum insider menjual, jadi skor minimal SEDANG.`,
        `The pool is ${ageText(F.ageDays, 'en')} old and the price is up ${pct(F.change24h, 0)} in 24h. This combination often comes right before insiders sell, so the score is at least MEDIUM.`),
    });
  }
  if (F.change24h !== null && F.change24h < -40 && F.liquidity !== null && F.liquidity < 100_000) {
    rules.push({
      title: t('Harga anjlok dengan likuiditas tipis', 'Crashing price on thin liquidity'),
      human: t(`Harga turun ${pct(Math.abs(F.change24h), 0)} dalam 24 jam dan likuiditas hanya ${usd(F.liquidity)}. Dengan pool sekecil ini, penjualan berikutnya bisa menekan harga jauh lebih dalam, jadi skor minimal SEDANG.`,
        `The price is down ${pct(Math.abs(F.change24h), 0)} in 24h and liquidity is only ${usd(F.liquidity)}. In a pool this small, further selling can push the price much lower, so the score is at least MEDIUM.`),
    });
  }
  const top3 = analogs.slice(0, 3);
  if (top3.length === 3 && top3.every((a) => a.outcome === 'rug')) {
    const names = top3.map((a) => (a.archetype ? a.name : a.symbol)).join(', ');
    rules.push({
      title: t('Ketiga pola historis terdekat berakhir runtuh', 'All 3 closest historical patterns collapsed'),
      human: t(`Analog terdekat (${names}) semuanya kasus RUG/DUMP, jadi skor tidak boleh RENDAH.`, `The closest analogs (${names}) are all RUG / DUMP cases, so the score can't be LOW.`),
    });
  }
  return liftTo(S, 25, 'MEDIUM', 'medium', rules, lang);
}

/** Lift S to `target` (one visible finding carries the points; others are 0-point notes). Never lowers a score. */
function liftTo(S, target, levelKey, severity, rules, lang) {
  if (!rules.length) return S;
  const lift = Math.max(0, target - S.value);
  rules.forEach((r, i) => S.factors.push({ points: i === 0 ? lift : 0, severity, title: r.title, human: r.human, source: r.source || 'coingecko+solana' }));
  if (lift > 0) {
    S.value = target;
    S.levelKey = levelKey;
    S.level = LEVELS[levelKey][lang];
  }
  S.factors.sort((a, b) => b.points - a.points);
  return S;
}

/**
 * HIGH floor: a token that can't be sold (CoinGecko honeypot flag, or Jupiter finds a buy route but no sell route,
 * including tokens still on the pump.fun bonding curve) is at least HIGH (50). Additive points alone can't guarantee
 * that: a token with a good GT Score and age could stay MEDIUM. Not applied to official issuers.
 */
function unsellableFloor(S, F, lang) {
  if (F.issuer || S.value >= 50) return S; // already HIGH: the unsellable finding itself explains it
  const t = (id, en) => (lang === 'id' ? id : en);
  const rules = [];
  if (F.honeypot === 'yes') {
    rules.push({ source: 'coingecko',
      title: t('Tidak bisa dijual: skor minimal TINGGI', "Can't be sold: score at least HIGH"),
      human: t('CoinGecko/GeckoTerminal menandai token ini tidak bisa dijual. Apa pun sinyal lainnya, token yang tidak bisa dijual selalu berisiko TINGGI.',
        'CoinGecko/GeckoTerminal flags this token as unsellable. Whatever the other signals say, a token you can\'t sell is always HIGH risk.') });
  }
  if (F.exit?.status === 'no_sell_route') {
    rules.push({ source: 'jupiter',
      title: t('Tidak ada rute jual: skor minimal TINGGI', 'No sell route: score at least HIGH'),
      human: t('Jupiter menemukan rute beli tetapi tidak menemukan rute jual, jadi token yang dibeli lewat Jupiter (termasuk swap di Blink ini) bisa tidak bisa dijual kembali. Karena itu skor minimal TINGGI.',
        'Jupiter finds a route to buy but none to sell, so tokens bought through Jupiter (including this Blink\'s swap) may not be sellable again. That makes the score at least HIGH.') });
  }
  return liftTo(S, 50, 'HIGH', 'high', rules, lang);
}

// ------------------------------------------------------------------ historical analogs
const W = { conc: 3, liq: 2, liqAbs: 2, mint: 2, freeze: 2, age: 3, gt: 1, holders: 1.5, dev: 1.5, mom: 0.7, launchpad: 1.5, tax: 2, ctrl: 2, meme: 1.5 };
// 1 = launched on a bonding-curve launchpad (pump.fun, LaunchLab, Meteora DBC), 0 = direct DEX pool, 0.5 = unknown
const launchBit = (v) => (['pumpfun', 'launchlab', 'meteoradbc'].includes(v) ? 1 : v === 'dex' ? 0 : 0.5);
function vec(f) {
  const v = (x, d) => (x === null || x === undefined ? d : x);
  return {
    conc: clamp(v(f.top10, 50) / 100, 0, 1),
    liq: clamp(Math.log10(1 + v(f.liqToMcap, 0.03) * 1000) / 2, 0, 1),
    liqAbs: clamp(Math.log10(1 + v(f.liquidity ?? f.liqUsd, 50_000)) / 8, 0, 1),
    mint: f.mintActive ? 1 : 0,
    freeze: f.freezeActive ? 1 : 0,
    age: clamp(Math.log10(1 + v(f.ageDays, 7)) / Math.log10(1826), 0, 1), // log scale up to 5 years
    gt: clamp(v(f.gtScore, 50) / 100, 0, 1),
    holders: clamp(Math.log10(1 + v(f.holdersCount ?? f.holders, (f.ageDays ?? 7) < 2 ? 150 : 1000)) / 6, 0, 1),
    dev: clamp(v(f.devPct, 0) / 20, 0, 1),
    mom: clamp(Math.log10(1 + Math.max(0, v(f.change24h, 0)) / 100) / Math.log10(16), 0, 1),
    launchpad: launchBit(f.launch),
    tax: clamp(v(f.taxBps, 0) / 500, 0, 1), // Token-2022 transfer fee, 5% = max
    ctrl: f.sellControl ? 1 : 0, // permanent delegate / default-frozen / transfer hook
    meme: f.isMeme === null || f.isMeme === undefined ? 0.5 : f.isMeme, // unknown = 0.5
  };
}

function traits(F, A, lang) {
  const t = (id, en) => (lang === 'id' ? id : en);
  const a = A.f, same = [], diff = [];
  if (F.top10 !== null && F.top10 >= 70 && a.top10 >= 70) same.push(t(`top 10 menguasai >70% supply (di sini ${pct(F.top10, 0)}, ${A.symbol} ~${Math.round(a.top10)}%)`, `top 10 control >70% of supply (here ${pct(F.top10, 0)}, ${A.symbol} ~${Math.round(a.top10)}%)`));
  if (F.liquidity !== null && F.liquidity < 50_000 && a.liqUsd < 50_000) same.push(t(`likuiditas absolut kecil (${usd(F.liquidity)})`, `tiny absolute liquidity (${usd(F.liquidity)})`));
  if (F.top10 !== null && F.top10 < 45 && a.top10 < 45 && (F.holdersCount ?? 0) >= 1000) same.push(t(`distribusi holder lebar (top 10 ${pct(F.top10, 0)})`, `wide holder distribution (top 10 ${pct(F.top10, 0)})`));
  if (F.liqToMcap !== null && F.liqToMcap < 0.03 && a.liqToMcap < 0.03) same.push(t('likuiditas tipis dibanding market cap', 'thin liquidity vs market cap'));
  if (F.liqToMcap !== null && F.liqToMcap >= 0.05 && a.liqToMcap >= 0.05) same.push(t('rasio likuiditas sehat', 'healthy liquidity ratio'));
  if (F.mintActive && a.mintActive) same.push(t('mint authority masih aktif', 'mint authority still active'));
  if (F.freezeActive && a.freezeActive) same.push(t('freeze authority masih aktif', 'freeze authority still active'));
  if (F.ageDays !== null && F.ageDays < 3 && a.ageDays < 3) same.push(t('token masih berumur hitungan jam/hari', 'token is only hours/days old'));
  if (F.ageDays !== null && F.ageDays > 30 && a.ageDays > 30) same.push(t('sudah bertahan lebih dari sebulan', 'has survived more than a month'));
  if (F.holdersCount !== null && F.holdersCount < 1000 && a.holders < 1000) same.push(t('jumlah holder masih sangat sedikit', 'very few holders'));
  if (F.change24h !== null && F.change24h > 200 && a.change24h > 200) same.push(t('harga naik parabolik dalam 24 jam', 'parabolic price move in 24h'));
  if (F.devPct !== null && F.devPct >= 5 && a.devPct >= 5) same.push(t('developer masih pegang porsi besar', 'developer still holds a big share'));

  const L = (v) => LAUNCH_LABEL[v]?.[lang] || v;
  if (A.launch !== 'any' && F.launch !== 'unknown') {
    if (A.launch === F.launch) same.push(t(`launch lewat ${L(F.launch)}`, `launched via ${L(F.launch)}`));
    else diff.push(t(`cara launch berbeda (${A.symbol}: ${L(A.launch)}; token ini: ${L(F.launch)})`, `different launch venue (${A.symbol}: ${L(A.launch)}; this token: ${L(F.launch)})`));
  }
  if (F.top10 !== null && F.top10 - a.top10 >= CONC_GAP) diff.unshift(t(`konsentrasi holder jauh lebih tinggi (top 10: ${pct(F.top10, 0)} vs ~${Math.round(a.top10)}% di ${A.symbol})`, `much higher holder concentration (top 10: ${pct(F.top10, 0)} vs ~${Math.round(a.top10)}% for ${A.symbol})`));
  else if (F.top10 !== null && a.top10 - F.top10 > 30) diff.push(t(`konsentrasi holder jauh lebih rendah (top 10: ${pct(F.top10, 0)} vs ~${Math.round(a.top10)}%)`, `much lower holder concentration (top 10: ${pct(F.top10, 0)} vs ~${Math.round(a.top10)}%)`));
  if (F.mintActive === false && a.mintActive) diff.push(t('mint authority di sini sudah dicabut', 'mint authority here is revoked'));
  if (F.bigProgram && F.bigProgram.pct > 50 && !lockerFor(F.bigProgram.owner) && ['vesting_project', 'unlock_eroded'].includes(A.category)) {
    diff.unshift(t(`holder terbesar di sini (${pct(F.bigProgram.pct, 1)}) adalah alamat program yang tidak dikenali sebagai locker/vesting, sedangkan vesting ${A.symbol} terdokumentasi publik`,
      `the largest holder here (${pct(F.bigProgram.pct, 1)}) is a program address not recognised as a locker/vesting contract, while ${A.symbol}'s vesting is publicly documented`));
  }
  if (F.isMeme === 1 && a.isMeme === 0) diff.push(t(`${A.symbol} adalah token proyek (bukan memecoin) menurut kategori CoinGecko`, `${A.symbol} is a project token (not a memecoin) per CoinGecko categories`));
  else if (F.isMeme === 0 && a.isMeme === 1) diff.push(t(`${A.symbol} adalah memecoin, token ini bukan (kategori CoinGecko)`, `${A.symbol} is a memecoin; this token isn't (CoinGecko categories)`));
  if (F.taxBps > 0 && a.taxBps > 0) same.push(t('ada pajak transfer Token-2022', 'Token-2022 transfer tax'));
  if (F.sellControl && a.sellControl) same.push(t('kontrak token bisa memindahkan/membekukan token pembeli', "the token contract can move/freeze buyers' tokens"));
  if (F.ageDays !== null && a.ageDays !== null && F.ageDays > 30 && a.ageDays < 3) diff.unshift(t(`token ini sudah berumur ${ageText(F.ageDays, 'id')}, kasus itu terjadi saat token baru berumur ${ageText(a.ageDays, 'id')}`, `this token is ${ageText(F.ageDays, 'en')} old; that case played out when the token was ${ageText(a.ageDays, 'en')} old`));
  else if (F.ageDays !== null && a.ageDays !== null && F.ageDays < 3 && a.ageDays > 180) diff.push(t(`token ini baru berumur ${ageText(F.ageDays, 'id')}; profil kasus itu diukur setelah ${ageText(a.ageDays, 'id')}`, `this token is only ${ageText(F.ageDays, 'en')} old; that case's profile was measured after ${ageText(a.ageDays, 'en')}`));
  if (F.liquidity !== null && a.liqUsd && F.liquidity < a.liqUsd / 100) diff.push(t(`likuiditas jauh lebih kecil (${usd(F.liquidity)} vs ~${usd(a.liqUsd)})`, `far less liquidity (${usd(F.liquidity)} vs ~${usd(a.liqUsd)})`));
  return { same, diff };
}

/** One line of measured data for a real case (from lib/analog-profiles.js — CoinGecko API + Solana RPC). */
function dataNote(A, lang) {
  const p = A.profile;
  if (!p) return null;
  const id = lang === 'id';
  const bits = [];
  if (A.f.ageDays !== null) bits.push(id ? `umur saat ${A.asOf === 'snapshot' ? 'snapshot' : 'kejadian'}: ${ageText(A.f.ageDays, 'id')}` : `age at ${A.asOf === 'snapshot' ? 'snapshot' : 'the event'}: ${ageText(A.f.ageDays, 'en')}`);
  if (A.f.top10 !== null) bits.push(`top 10 ${id ? '(di luar LP)' : '(excl. LP)'}: ${Math.round(A.f.top10)}%`);
  if (A.f.holders !== null) bits.push(`${Math.round(A.f.holders).toLocaleString('en-US')} holders`);
  if (A.f.liqUsd !== null) bits.push(`${id ? 'likuiditas' : 'liquidity'} ${usd(A.f.liqUsd)}`);
  if (A.f.taxBps) bits.push(`${id ? 'pajak transfer sekarang' : 'current transfer tax'} ${(A.f.taxBps / 100).toFixed(2)}%`);
  const m = p.market || {};
  if (m.change30dAfterEvent !== null && m.change30dAfterEvent !== undefined) bits.push(id ? `harga 30 hari setelah kejadian: ${m.change30dAfterEvent >= 0 ? '+' : ''}${m.change30dAfterEvent.toFixed(0)}%` : `price 30 days after the event: ${m.change30dAfterEvent >= 0 ? '+' : ''}${m.change30dAfterEvent.toFixed(0)}%`);
  if (m.fromAthPct !== null && m.fromAthPct !== undefined) bits.push(id ? `${Math.abs(m.fromAthPct).toFixed(0)}% di bawah ATH` : `${Math.abs(m.fromAthPct).toFixed(0)}% below ATH`);
  return `${id ? 'Data' : 'Data'} (CoinGecko API + Solana RPC, snapshot ${String(SNAPSHOT_AT).slice(0, 10)}): ${bits.join(' · ')}.`;
}

const localize = (A, lang) => {
  const tx = (lang === 'en' && A.en) || {};
  return {
    id: A.id, symbol: A.symbol, address: A.address, date: lang === 'en' && A.archetype ? 'recurring pattern' : A.date,
    outcome: A.outcome, archetype: !!A.archetype, launch: A.launch, launchLabel: LAUNCH_LABEL[A.launch]?.[lang] || null,
    name: tx.name || A.name, headline: tx.headline || A.headline, why: (lang === 'en' ? A.whyEn : A.why) || null, reason: tx.reason || A.reason, lesson: tx.lesson || A.lesson,
    sources: A.sources || [], dataNote: dataNote(A, lang), category: A.category || null,
  };
};

// Holder concentration is the most decisive trait: if the scanned token is much MORE concentrated than a case,
// that case's outcome tells little about it. Gap in percentage points (top 10 excl. LP).
const CONC_GAP = 20;
/**
 * Age gate. Each case has a reference age (its age when the defining event happened, e.g. a rug a few hours after
 * launch, or its age at the data snapshot for survivors). A token that has already lived much longer than that
 * can't be "about to" repeat it, so similarity drops hard. Younger-than-case gets half the penalty.
 * diff is in decades of days: 1 = 10× older.
 */
export function agePenalty(tokenAgeDays, caseAgeDays) {
  if (tokenAgeDays === null || tokenAgeDays === undefined || caseAgeDays === null || caseAgeDays === undefined) return 1;
  const diff = Math.log10(1 + tokenAgeDays) - Math.log10(1 + caseAgeDays);
  const over = Math.max(0, Math.abs(diff) - 0.5);
  const strength = diff > 0 ? 0.45 : 0.22;
  return Math.max(0.3, 1 - over * strength / 0.5 * 0.5);
}

export function concentrationPenalty(tokenTop10, analogTop10) {
  if (tokenTop10 === null || tokenTop10 === undefined) return 1;
  const gap = tokenTop10 - analogTop10;
  if (gap < 15) return 1;
  return Math.max(0.35, 1 - (gap - 10) / 60); // 20pp → ×0.83, 30pp → ×0.67, 40pp → ×0.5, ≥49pp → ×0.35
}

export function matchAnalogs(F, k = 3, exclude = null, lang = 'en') {
  const q = vec(F);
  // Token-2022 tax / sell-control dims only count when either side has them; otherwise they'd be a free match on
  // almost every pair and inflate similarity.
  const OPTIONAL = ['tax', 'ctrl'];
  return ANALOGS.filter((A) => A.address !== exclude).map((A) => {
    // 'any'-venue archetypes take the scanned token's venue, so launch venue never counts against them
    const p = vec({ ...A.f, holdersCount: A.f.holders, mintActive: !!A.f.mintActive, freezeActive: !!A.f.freezeActive, launch: A.launch === 'any' ? F.launch : A.launch });
    const keys = Object.keys(W).filter((key) => !OPTIONAL.includes(key) || q[key] || p[key]);
    const wsum = keys.reduce((s, key) => s + W[key], 0);
    const d = Math.sqrt(keys.reduce((s, key) => s + W[key] * (q[key] - p[key]) ** 2, 0) / wsum);
    const base = clamp(1 - d * 1.5, 0, 1);
    const penalty = concentrationPenalty(F.top10, A.f.top10) * agePenalty(F.ageDays, A.f.ageDays);
    const similarity = Math.round(base * penalty * 100);
    const gap = F.top10 !== null && F.top10 !== undefined ? F.top10 - A.f.top10 : null;
    return {
      ...localize(A, lang), similarity, baseSimilarity: Math.round(base * 100),
      concentrationGap: gap !== null && gap >= CONC_GAP ? gap : null,
      outcomeWord: OUTCOME_WORD[A.outcome][lang],
      outcomeLabel: OUTCOME_LABEL[A.outcome][lang], traits: traits(F, A, lang),
    };
  })
    .sort((x, y) => y.similarity - x.similarity)
    .slice(0, k);
}

/** Live "where are they now" for analogs (CoinGecko coins/markets ATH drawdown). */
export async function analogStatus() {
  return cached('analog-status', 600_000, async () => {
    const addrs = ANALOGS.filter((a) => a.address).map((a) => a.address);
    const multi = await CG.tokensMulti(addrs);
    const byAddr = {};
    for (const t of multi?.data || []) {
      const at = t.attributes;
      byAddr[at.address] = { priceUsd: num(at.price_usd), mcap: num(at.market_cap_usd) ?? num(at.fdv_usd), coinId: at.coingecko_coin_id };
    }
    const ids = Object.values(byAddr).map((x) => x.coinId).filter(Boolean);
    const markets = ids.length ? await CG.coinMarkets(ids) : [];
    for (const m of markets || []) {
      const e = Object.values(byAddr).find((x) => x.coinId === m.id);
      if (e) Object.assign(e, {
        ath: m.ath, athDate: m.ath_date, fromAth: m.ath_change_percentage, mcap: m.market_cap || e.mcap,
        // estimated peak market cap = ATH price × current circulating supply
        peakMcap: m.ath && m.circulating_supply ? m.ath * m.circulating_supply : null,
      });
    }
    return byAddr;
  });
}

// ------------------------------------------------------------------ scale comparison
/** Compare the analog's (live, CoinGecko-derived) peak market cap with the scanned token. */
function scaleNote(a, F, lang) {
  const analogPeak = a.now?.peakMcap;
  const tokenRef = F.peakMcap || F.mcap;
  if (!analogPeak || !tokenRef) return null;
  const usedPeak = !!F.peakMcap;
  const ratio = analogPeak / tokenRef;
  const x = (r) => (r >= 100 ? Math.round(r).toLocaleString('en-US') : r.toFixed(r >= 10 ? 0 : 1));
  const id = lang === 'id';
  const head = id
    ? `Skala (estimasi ATH × circulating supply, CoinGecko): ${a.symbol} pernah mencapai market cap puncak ~${usd(analogPeak)}; token ini ${usedPeak ? 'puncaknya' : 'saat ini'} ~${usd(tokenRef)}`
    : `Scale (est. ATH × circulating supply, CoinGecko): ${a.symbol} peaked at a ~${usd(analogPeak)} market cap; this token's ${usedPeak ? 'peak was' : 'market cap is'} ~${usd(tokenRef)}`;
  let tail;
  if (ratio >= 2) tail = id ? ` — sekitar ${x(ratio)}× lebih kecil. Polanya mirip, ukurannya tidak.` : ` — about ${x(ratio)}× smaller. The pattern matches; the size doesn't.`;
  else if (ratio <= 0.5) tail = id ? ` — sekitar ${x(1 / ratio)}× lebih besar.` : ` — about ${x(1 / ratio)}× larger.`;
  else tail = id ? ' — skalanya sebanding.' : ' — a comparable scale.';
  return { text: head + tail, ratio, analogPeak, tokenRef, tokenRefKind: usedPeak ? 'peak' : 'current' };
}

// ------------------------------------------------------------------ narrative
export function narrative(F, S, analogs, known, lang) {
  const t = (id, en) => (lang === 'id' ? id : en);
  const sym = F.symbol || t('Token ini', 'This token');
  const lc = (s) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
  const bad = S.factors.filter((f) => f.points > 0).slice(0, 3).map((f) => lc(f.title));
  const good = S.factors.filter((f) => f.points < 0).slice(0, 2).map((f) => lc(f.title));
  const top = analogs[0];
  const parts = [t(`${sym} mendapat skor risiko ${S.value}/100 (${S.level}).`, `${sym} scores ${S.value}/100 risk (${S.level}).`)];
  if (known) parts.unshift(t(`📁 Token ini ada di pustaka kasus kami: ${known.symbol} (${known.date}) — ${lc(known.headline)}.`, `📁 This token is in our case library: ${known.symbol} (${known.date}) — ${lc(known.headline)}.`));
  if (S.levelKey === 'LOW' && top && top.outcome === 'rug') {
    const nm = top.archetype ? top.name : top.symbol;
    parts.push(t(`⚠️ Perhatian: skornya RENDAH, tetapi pola historis terdekat (${nm}, kemiripan ${top.similarity}%) berakhir RUG / DUMP. Periksa temuan di bawah sebelum bertransaksi.`,
      `⚠️ Caution: the score is LOW, but the closest historical pattern (${nm}, ${top.similarity}% similar) ended in a RUG / DUMP. Check the findings below before trading.`));
  }
  if (bad.length) parts.push(t(`Penyebab utama: ${bad.join('; ')}.`, `Main drivers: ${bad.join('; ')}.`));
  if (good.length) parts.push(t(`Sisi positif: ${good.join('; ')}.`, `On the bright side: ${good.join('; ')}.`));
  const core = parts.join(' ');
  const analogText = analogSentence(top, known, lang);
  return { text: analogText ? `${core} ${analogText}` : core, core, analog: analogText };
}

/** Neutral analog sentence: "Closest historical pattern: X (date, survived) — N% similar." + shared traits, or the main difference. */
export function analogSentence(top, known, lang) {
  if (!top) return '';
  const t = (id, en) => (lang === 'id' ? id : en);
  if (top.peer) {
    return t(`Pola exit yang sama dengan ${top.symbol}: dari ${top.peer.scanned} stablecoin Solana yang dicek pada ${top.date}, hanya ${top.peer.matching} yang bisa dibeli tapi tidak bisa dijual kembali lewat Jupiter.`,
      `Same exit pattern as ${top.symbol}: of ${top.peer.scanned} Solana stablecoins checked on ${top.date}, only ${top.peer.matching} could be bought but not sold back through Jupiter.`);
  }
  const name = top.archetype ? t(`pola “${top.name}”`, `the “${top.name}” pattern`) : `${top.symbol} (${top.date}, ${top.outcomeWord})`;
  const lead = known ? t('Dengan kondisi saat ini, pola historis terdekat', 'Given its current state, the closest historical pattern is') : t('Pola historis terdekat', 'Closest historical pattern:');
  // A decisive mismatch: state the difference instead of that case's reasons, which would contradict this token.
  const mainDiff = top.concentrationGap !== null && top.concentrationGap !== undefined
    ? t(`Perbedaan utama: ${top.traits.diff[0]}, jadi hasil kasus itu kurang relevan untuk token ini.`, `Main difference: ${top.traits.diff[0]}, so that case's outcome says little about this token.`)
    : '';
  if (top.similarity < 40) {
    return `${t(`Tidak ada pola historis yang benar-benar mirip; yang terdekat ${name}, kemiripan ${top.similarity}%.`,
      `No close historical pattern; the nearest is ${name} at ${top.similarity}% similarity.`)}${mainDiff ? ` ${mainDiff}` : ''}`;
  }
  const head = t(`${lead}: ${name} — kemiripan ${top.similarity}%.`, `${lead} ${name} — ${top.similarity}% similar.`);
  if (mainDiff) return `${head} ${mainDiff}`;
  const same = top.traits.same.slice(0, 2);
  return same.length ? `${head} ${t(`Kesamaan: ${same.join('; ')}.`, `In common: ${same.join('; ')}.`)}` : head;
}


// ------------------------------------------------------------------ main
export async function autopsy(address, lang = 'en') {
  lang = lang === 'id' ? 'id' : 'en';
  return cached(`autopsy:${lang}:${address}`, 60_000, async () => {
    const exitP = address === USDC ? Promise.resolve(null) : roundTrip(address, 100).catch((e) => ({ status: 'unavailable', error: e.message, amountUsd: 100 }));
    const raw = await collect(address);
    const F = features(raw);
    F.exit = await exitP;
    const S = score(F, raw.mint, lang);
    const knownRaw = ANALOGS.find((A) => A.address === address) || null;
    const known = knownRaw ? localize(knownRaw, lang) : null;
    // Official stablecoins: memecoin / project case histories aren't comparable, so no analogs are shown.
    // Stablecoins: no historical analogs; only one same-exit-pattern peer card when Jupiter can't sell it back;
    // memecoin/project analogs are never used for a CoinGecko stablecoin.
    const analogs = F.issuer?.kind === 'tokenized' ? [] // memecoin / project analogs say nothing about a tokenized stock or commodity
      : F.issuer?.kind === 'stablecoin' || F.stable ? stablePeerCards(F, address, lang) : matchAnalogs(F, 3, address, lang);
    applyFloors(S, F, analogs, lang);
    let status = {};
    try { status = await analogStatus(); } catch {}
    for (const a of analogs) {
      if (a.peer) continue; // stablecoin peer card: its own dated snapshot data, no ATH/scale comparison
      a.now = a.address ? status[a.address] || null : null;
      a.scale = scaleNote(a, F, lang);
      if (a.scale?.ratio >= 10) a.traits.diff.push(lang === 'id'
        ? `skala jauh lebih kecil (puncak ${a.symbol} ~${usd(a.scale.analogPeak)} vs token ini ~${usd(a.scale.tokenRef)})`
        : `much smaller scale (${a.symbol} peaked ~${usd(a.scale.analogPeak)} vs ~${usd(a.scale.tokenRef)} here)`);
    }

    const classes = raw.classes;
    return {
      address,
      lang,
      generatedAt: new Date().toISOString(),
      token: { name: F.name, symbol: F.symbol, image: F.image, socials: F.socials },
      launch: { venue: F.launch, label: LAUNCH_LABEL[F.launch]?.[lang] || F.launch, dexes: F.dexes },
      risk: S,
      ...(() => { const n = narrative(F, S, analogs, known, lang); return { summary: n.text, summaryCore: n.core, analogSummary: n.analog }; })(),
      knownCase: known ? { ...known, outcomeLabel: OUTCOME_LABEL[known.outcome][lang] } : null,
      analogs,
      analogLibrary: { cases: ANALOGS.filter((A) => !A.archetype).length, archetypes: ANALOGS.filter((A) => A.archetype).length, features: Object.keys(W).length },
      metrics: {
        priceUsd: F.priceUsd, marketCapUsd: F.mcap, fdvUsd: F.fdv, liquidityUsd: F.liquidity, liqToMcap: F.liqToMcap,
        volume24hUsd: F.volume24h, change1h: F.change1h, change24h: F.change24h, ageDays: F.ageDays, ageText: `${ageText(F.ageDays, lang)}${F.ageLowerBound ? '+' : ''}`, ageLowerBound: F.ageLowerBound,
        tx24h: { buys: F.buys, sells: F.sells, buyers: F.buyers, sellers: F.sellers }, pools: F.poolsCount,
      },
      sellPressure: F.sellPressure,
      exit: F.exit,
      ath: { usd: F.ath, date: F.athDate, fromAthPct: F.fromAth, coinId: F.coinId, peakMcapUsd: F.peakMcap },
      gt: { score: F.gtScore, details: F.gtDetails, verified: F.gtVerified, honeypot: F.honeypot },
      holders: {
        count: F.holdersCount, distribution: F.dist, top10: F.top10Raw, top10ExLP: F.top10Wallets, lpPct: F.lpPct, programPct: F.programPct, walletPct: F.walletPct,
        devPct: F.devPct, developer: F.developer,
        top: raw.holders.slice(0, 10).map((h) => ({
          rank: h.rank, address: h.address, label: h.label, pct: num(h.percentage), valueUsd: num(h.value),
          kind: classes[h.address]?.kind || 'unknown', pda: classes[h.address]?.pda || false,
        })),
      },
      onchain: raw.mint,
      issuer: F.issuer,
      sources: {
        coingecko: 'Data by CoinGecko API (GeckoTerminal on-chain endpoints)',
        solana: 'Solana mainnet RPC: getAccountInfo (mint), getMultipleAccounts (holder classification)',
        jupiter: 'Jupiter Swap API v2 /build quotes (exit check)',
      },
    };
  });
}

/** Short memo line for on-chain attestation (Solana Memo program). Always English. */
export function memoFor(r) {
  const a = r.analogs[0];
  return `TokenAutopsy v1 | ${r.token.symbol || '?'} ${r.address} | risk ${r.risk.value}/100 ${r.risk.levelKey} | analog ${a ? (a.peer ? `peer:${a.symbol}` : `${a.archetype ? a.id : a.symbol}:${a.similarity}%`) : '-'} | data: CoinGecko API | ${r.generatedAt.slice(0, 16)}Z`;
}
