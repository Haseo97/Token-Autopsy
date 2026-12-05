// Recent sell pressure: pool transaction counts (h1/h6) + recent trades from CoinGecko,
// and whether any top holder (or the developer wallet) is among the sellers.
const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const H = 3_600_000;
export const MIN_SIDE_USD = 100;   // each side (buy and sell) needs at least this much USD volume for a USD ratio
export const MIN_SIDE_TRADES = 3;  // ... and at least this many trades
export const MAX_RATIO = 10;       // sell/buy ratios are capped, so one empty side can't produce 1637×

/** Pick the most liquid pool (CoinGecko returns top pools; sort by reserve to be safe). */
export function mainPool(pools) {
  return [...pools].sort((a, b) => (num(b.attributes?.reserve_in_usd) || 0) - (num(a.attributes?.reserve_in_usd) || 0))[0] || null;
}

function txCounts(pools, key) {
  const out = { buys: 0, sells: 0, buyers: 0, sellers: 0 };
  for (const p of pools) {
    const t = p.attributes?.transactions?.[key] || {};
    out.buys += t.buys || 0; out.sells += t.sells || 0; out.buyers += t.buyers || 0; out.sellers += t.sellers || 0;
  }
  return out;
}

/**
 * @param pools    CoinGecko top pools (included in tokens/{addr}?include=top_pools)
 * @param trades   CoinGecko pools/{pool}/trades?token=<mint> data (kind is relative to the scanned token)
 * @param holders  CoinGecko top_holders list
 * @param classes  on-chain classification { address: { kind: 'wallet'|'program' } }
 * @param developer developer wallet from CoinGecko token info
 */
export function computeSellPressure({ pools, trades, holders, classes, developer, now = Date.now() }) {
  const list = (trades || []).map((t) => t.attributes || t).map((a) => ({
    ts: Date.parse(a.block_timestamp), kind: a.kind, usd: num(a.volume_in_usd) || 0, from: a.tx_from_address,
  })).filter((t) => t.ts && (t.kind === 'buy' || t.kind === 'sell'));

  // The endpoint returns at most 300 trades from the last 24h. If it returned 300, older trades were cut off.
  const truncated = list.length >= 300;
  const oldest = list.length ? Math.min(...list.map((t) => t.ts)) : now;
  const coverageHours = truncated ? Math.max(0, (now - oldest) / H) : 24;

  const window = (hours) => {
    const from = now - hours * H;
    const w = list.filter((t) => t.ts >= from);
    const buyUsd = w.filter((t) => t.kind === 'buy').reduce((s, t) => s + t.usd, 0);
    const sellUsd = w.filter((t) => t.kind === 'sell').reduce((s, t) => s + t.usd, 0);
    const counts = txCounts(pools, hours === 1 ? 'h1' : 'h6');
    const coveredHours = Math.min(hours, coverageHours);
    const buyTrades = w.filter((t) => t.kind === 'buy').length;
    const sellTrades = w.length - buyTrades;
    const volumeRatio = buyUsd + sellUsd > 0 ? sellUsd / Math.max(buyUsd, 1) : null;
    const countRatio = counts.buys + counts.sells > 0 ? counts.sells / Math.max(counts.buys, 1) : null;
    // Use USD volume only when the 300 fetched trades cover (almost) the whole window AND both sides have real
    // volume and enough trades. A side near $0 (e.g. a pool whose quote asset has no USD price) or a handful of
    // trades makes the USD ratio meaningless (STONK once showed "$0.00 bought (1637.6×)"), so we fall back to the
    // pool's full transaction counts for that window.
    const volumeOk = coveredHours >= hours * 0.8
      && buyUsd >= MIN_SIDE_USD && sellUsd >= MIN_SIDE_USD
      && buyTrades >= MIN_SIDE_TRADES && sellTrades >= MIN_SIDE_TRADES;
    const countOk = counts.buys + counts.sells >= 10;
    // The USD trades come from ONE pool, the counts from ALL pools. If that one pool shows heavy selling while all
    // pools together have more buys than sells, the USD ratio isn't representative: use the counts instead.
    const disagree = volumeOk && countOk && volumeRatio >= 1.5 && countRatio !== null && countRatio < 1;
    const ratioBy = volumeOk && !disagree ? 'usd' : countOk ? 'count' : null;
    const rawRatio = ratioBy === 'usd' ? volumeRatio : ratioBy === 'count' ? countRatio : null;
    // Why the count ratio was used (only when ratioBy === 'count'); first matching reason wins:
    //   disagree: USD was usable but the main pool contradicts all pools combined
    //   busy:     the last 300 trades don't reach back far enough to cover this window
    //   thin:     a side has < MIN_SIDE_USD or < MIN_SIDE_TRADES trades
    const covered = coveredHours >= hours * 0.8;
    const fallbackReason = ratioBy !== 'count' ? null : disagree ? 'disagree' : !covered ? 'busy' : 'thin';
    return {
      hours, coveredHours: Math.round(coveredHours * 10) / 10, complete: coveredHours >= hours - 0.01,
      trades: w.length, buyTrades, sellTrades, buyUsd, sellUsd, volumeRatio,
      ...counts, countRatio,
      ratio: rawRatio === null ? null : Math.min(rawRatio, MAX_RATIO),
      ratioCapped: rawRatio !== null && rawRatio > MAX_RATIO,
      ratioBy,
      fallbackReason,
      // USD seen in the trades already fetched for this window (a sample, not the window total when 'busy')
      sampleUsd: { sold: sellUsd, bought: buyUsd, minutes: Math.round(coveredHours * 60) },
    };
  };
  const h1 = window(1);
  const h6 = window(6);

  // Top holders that sold (match trade signer with holder owner wallet). LP/program accounts can't "sell".
  const isLP = (h) => /\b(LP|pool|liquidity)\b/i.test(h.label || '');
  const watch = new Map();
  for (const h of (holders || []).slice(0, 20)) {
    if (isLP(h) || classes?.[h.address]?.kind === 'program') continue;
    watch.set(h.address, { rank: h.rank, pct: num(h.percentage), address: h.address, label: h.label || null });
  }
  const sellers = new Map();
  let devSoldUsd = 0;
  let devSells = 0;
  for (const t of list) {
    if (t.kind !== 'sell') continue;
    if (developer && t.from === developer) { devSoldUsd += t.usd; devSells += 1; }
    const h = watch.get(t.from);
    if (!h) continue;
    const s = sellers.get(t.from) || { ...h, soldUsd: 0, sells: 0, lastSell: 0 };
    s.soldUsd += t.usd; s.sells += 1; s.lastSell = Math.max(s.lastSell, t.ts);
    sellers.set(t.from, s);
  }
  const topHolderSellers = [...sellers.values()]
    .sort((a, b) => b.soldUsd - a.soldUsd)
    .map((s) => ({ ...s, lastSell: new Date(s.lastSell).toISOString() }));

  return {
    pool: null,
    tradesAnalyzed: list.length,
    coverageHours: Math.round(coverageHours * 10) / 10,
    h1, h6,
    topHolderSellers,
    holdersWatched: watch.size,
    developerSold: devSells ? { usd: devSoldUsd, sells: devSells } : null,
  };
}

/**
 * Risk factors (points + plain-language text, EN/ID) from computeSellPressure output.
 * Returns [] when there is too little activity to judge.
 */
export function sellPressureFactors(sp, lang, usd) {
  if (!sp) return [];
  const t = (id, en) => (lang === 'id' ? id : en);
  const out = [];
  const x = (r, capped) => (capped ? `>${MAX_RATIO}×` : `${r.toFixed(1)}×`);
  const hrs = (h) => (lang === 'id' ? `${h} jam` : `${h}h`);
  const covNote = (w) => (w.complete ? '' : t(` (data transaksi hanya mencakup ${hrs(w.coveredHours)} terakhir)`, ` (trade data covers only the last ${hrs(w.coveredHours)})`));

  // Ratio per window: prefer USD volume from trades, fall back to transaction counts.
  const ratioOf = (w) => (w.ratioBy ? { r: w.ratio, by: w.ratioBy } : null);
  const r1 = ratioOf(sp.h1);
  const r6 = ratioOf(sp.h6);
  const pts1 = !r1 ? 0 : r1.r >= 3 ? 10 : r1.r >= 1.5 ? 5 : 0;
  const pts6 = !r6 ? 0 : r6.r >= 2 ? 6 : r6.r >= 1.5 ? 3 : 0;
  const pts = Math.min(12, Math.max(pts1, pts6) + (pts1 && pts6 ? 2 : 0));

  const describe = (w, r) => (r.by === 'usd'
    ? t(`${hrs(w.hours)} terakhir: ${usd(w.sellUsd)} dijual vs ${usd(w.buyUsd)} dibeli (${x(r.r, w.ratioCapped)})${covNote(w)}`,
      `last ${hrs(w.hours)}: ${usd(w.sellUsd)} sold vs ${usd(w.buyUsd)} bought (${x(r.r, w.ratioCapped)})${covNote(w)}`)
    : t(`${hrs(w.hours)} terakhir: ${w.sells} transaksi jual vs ${w.buys} beli (${x(r.r, w.ratioCapped)})`,
      `last ${hrs(w.hours)}: ${w.sells} sells vs ${w.buys} buys (${x(r.r, w.ratioCapped)})`));

  if (pts > 0) {
    const parts = [r1 && describe(sp.h1, r1), r6 && describe(sp.h6, r6)].filter(Boolean).join('; ');
    out.push({
      points: pts, severity: pts >= 10 ? 'high' : 'medium', source: 'coingecko',
      title: t(pts >= 10 ? 'Tekanan jual berat baru-baru ini' : 'Penjual lebih banyak dari pembeli belakangan ini',
        pts >= 10 ? 'Heavy selling right now' : 'More selling than buying lately'),
      human: t(`Lebih banyak uang yang keluar daripada masuk — ${parts}. Harga biasanya tertekan saat ini terjadi.`,
        `More money is leaving than coming in — ${parts}. Prices usually come under pressure when this happens.`),
    });
  } else if (r1 && r6 && r1.r < 0.67 && r6.r < 0.8 && sp.h1.buys + sp.h1.sells >= 30) {
    out.push({
      points: 0, severity: 'low', source: 'coingecko',
      title: t('Pembeli lebih dominan belakangan ini', 'Buyers have the upper hand lately'),
      human: t(`Tidak ada tekanan jual yang berarti — ${describe(sp.h1, r1)}.`, `No meaningful sell pressure — ${describe(sp.h1, r1)}.`),
    });
  }

  const hs = sp.topHolderSellers || [];
  if (hs.length) {
    const total = hs.reduce((s, h) => s + h.soldUsd, 0);
    const big = hs.length >= 2 || total >= 1000;
    const ranks = hs.slice(0, 4).map((h) => `#${h.rank}`).join(', ');
    out.push({
      points: big ? 8 : 4, severity: big ? 'high' : 'medium', source: 'coingecko+solana',
      title: t(`${hs.length} top holder ikut menjual`, `${hs.length} top holder${hs.length > 1 ? 's are' : ' is'} selling`),
      human: t(`Holder ${ranks} menjual total ${usd(total)} dalam ${hrs(sp.coverageHours)} terakhir. Kalau pemegang besar mulai keluar, biasanya itu tanda awal penurunan yang lebih besar.`,
        `Holder${hs.length > 1 ? 's' : ''} ${ranks} sold ${usd(total)} in the last ${hrs(sp.coverageHours)}. When big holders start leaving, a bigger drop often follows.`),
    });
  }
  if (sp.developerSold) {
    out.push({
      points: 10, severity: 'high', source: 'coingecko',
      title: t('Wallet developer sedang menjual', 'The developer wallet is selling'),
      human: t(`Wallet pembuat token menjual ${usd(sp.developerSold.usd)} (${sp.developerSold.sells} transaksi) dalam ${hrs(sp.coverageHours)} terakhir.`,
        `The token creator's wallet sold ${usd(sp.developerSold.usd)} (${sp.developerSold.sells} trade${sp.developerSold.sells > 1 ? 's' : ''}) in the last ${hrs(sp.coverageHours)}.`),
    });
  }
  return out;
}
