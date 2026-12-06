// Offline consistency tests for the risk score. Run: npm test
//
// Every fixture in test/fixtures/ is a frozen set of raw API responses (CoinGecko, Solana RPC, Jupiter)
// recorded by scripts/build-fixtures.mjs. The real scoring code runs on them with fetch replayed from the
// fixture and Date.now() frozen at the snapshot time — no network, no API key.
//
// The tests check general rules, never exact numbers, so they keep holding when fixtures are refreshed.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startReplay, freezeNow, blinkGet } from './support/replay.mjs';

// Offline: placeholders only so the clients don't refuse to run. Nothing leaves the process.
process.env.COINGECKO_API_KEY ||= 'offline-replay';
process.env.JUPITER_API_KEY ||= 'offline-replay'; // also shortens the Jupiter client's throttle to 300 ms

const { autopsy, collect, features, score, applyFloors } = await import('../lib/autopsy.js');
const { clearCache } = await import('../lib/cache.js');
const { swapPolicy } = await import('../lib/swappolicy.js');
const { MAX_RATIO } = await import('../lib/sellpressure.js');
const { stablePeerCards, pegOf, rwaProfile } = await import('../lib/stablecoins.js');
const PEERS = await import('../lib/stable-peers.js');
const { default: blinkHandler } = await import('../api/actions/autopsy.js');

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort() : [];
if (!files.length) throw new Error('No fixtures in test/fixtures. Build them with: node scripts/build-fixtures.mjs');

const LEVEL = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
const atLeast = (r, lvl) => LEVEL[r.risk.levelKey] >= LEVEL[lvl];
const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

// ------------------------------------------------------------------ run every fixture once (EN + ID + Blink)
const cases = [];
for (const file of files) {
  const fx = JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'));
  clearCache();
  const unfreeze = freezeNow(fx.snapshotAtMs);
  const rp = startReplay(fx);
  const c = { name: `${fx.label} (${fx.address.slice(0, 6)}…, ${fx.origin}, ${fx.snapshotAt.slice(0, 16)}Z)`, fx, misses: rp.misses };
  try {
    c.en = await autopsy(fx.address, 'en');
    c.id = await autopsy(fx.address, 'id');
    c.blinkEn = (await blinkGet(blinkHandler, fx.address, 'en')).json;
    c.blinkId = (await blinkGet(blinkHandler, fx.address, 'id')).json;
    // Counterfactual inputs for rule 5: the same features (from the cached replay) with one flag switched on.
    const F = features(await collect(fx.address));
    F.exit = c.en.exit;
    c.F = F; // kept for the in-memory stablecoin variants below (fixtures are never modified)
    const rescore = (G) => applyFloors(score(G, c.en.onchain, 'en'), G, c.en.analogs, 'en');
    c.cf = {
      honeypot: rescore({ ...F, honeypot: 'yes' }),
      no_sell_route: rescore({ ...F, exit: { ...(F.exit || { amountUsd: 100 }), status: 'no_sell_route' } }),
    };
  } catch (e) {
    c.error = e;
  } finally {
    rp.restore();
    unfreeze();
  }
  cases.push(c);
}
const ok = cases.filter((c) => !c.error);

/** One `it` per matching token; a visible skip when no fixture matches the rule's condition. */
function eachMatching(cond, fn, what) {
  const hits = ok.filter(cond);
  if (!hits.length) it(`no fixture matches (${what})`, { skip: 'condition not present in the current snapshot' }, () => {});
  for (const c of hits) it(c.name, () => fn(c));
}
const visibleText = (c) => [
  c.en.summary, c.id.summary,
  ...c.en.risk.factors.flatMap((f) => [f.title, f.human]), ...c.id.risk.factors.flatMap((f) => [f.title, f.human]),
  JSON.stringify(c.blinkEn), JSON.stringify(c.blinkId),
].join('\n');
const hasSwap = (blink) => (blink?.links?.actions || []).some((a) => /\/api\/actions\/swap/.test(a.href || ''));

// ------------------------------------------------------------------ fixtures replay faithfully
describe('fixtures replay offline', () => {
  for (const c of cases) {
    it(c.name, () => {
      assert.ifError(c.error);
      assert.deepEqual(c.misses, [], 'the code made requests that are not in the fixture (re-run scripts/build-fixtures.mjs)');
    });
  }
});

// ------------------------------------------------------------------ 1. young pump floor
describe('pool < 24 h old and price up > 300% in 24 h → at least MEDIUM', () => {
  eachMatching((c) => c.en.metrics.ageDays !== null && c.en.metrics.ageDays < 1 && c.en.metrics.change24h > 300,
    (c) => assert.ok(atLeast(c.en, 'MEDIUM'), `got ${c.en.risk.value} ${c.en.risk.levelKey} (age ${c.en.metrics.ageText}, ${c.en.metrics.change24h.toFixed(0)}% 24h)`),
    'young + >300%');
});

// ------------------------------------------------------------------ 2. crash floor
describe('price down > 40% in 24 h and liquidity < $100K → at least MEDIUM', () => {
  eachMatching((c) => c.en.metrics.change24h !== null && c.en.metrics.change24h < -40 && c.en.metrics.liquidityUsd !== null && c.en.metrics.liquidityUsd < 100_000,
    (c) => assert.ok(atLeast(c.en, 'MEDIUM'), `got ${c.en.risk.value} ${c.en.risk.levelKey} (${c.en.metrics.change24h.toFixed(0)}% 24h, liquidity $${Math.round(c.en.metrics.liquidityUsd)})`),
    '-40% + thin liquidity');
});

// ------------------------------------------------------------------ 3. RUG/DUMP analog #1
describe('analog #1 is RUG / DUMP → never LOW without a caution', () => {
  eachMatching((c) => c.en.analogs[0]?.outcome === 'rug',
    (c) => {
      if (c.en.risk.levelKey !== 'LOW') return;
      for (const [lang, r, b] of [['en', c.en, c.blinkEn], ['id', c.id, c.blinkId]]) {
        assert.match(r.summary, /⚠️/, `${lang}: LOW with RUG/DUMP analog ${r.analogs[0].symbol || r.analogs[0].name} but no caution in the summary`);
        assert.match(b.description, /⚠️/, `${lang}: caution missing from the Blink description`);
      }
    },
    'RUG/DUMP top analog');
});

// ------------------------------------------------------------------ 4. official issuers
describe('stablecoins (listed issuers + detected via CoinGecko) → issuer controls never add points; LOW unless a real problem; at most HIGH; no "honeypot", no sell pressure, no historical analogs', () => {
  // real problems that still count for a stablecoin: exit check, liquidity / volume on Solana, transfer tax, depeg
  const REAL = /exit|route|Jupiter|Liquidity only|Liquidity \$|volume|transfer tax|Off its peg/i;
  eachMatching((c) => c.en.issuer,
    (c) => {
      const pos = c.en.risk.factors.filter((f) => f.points > 0);
      for (const f of pos) assert.match(f.title, REAL, `non-real-problem finding adds points: ${f.title}`);
      if (!pos.length) assert.equal(c.en.risk.levelKey, 'LOW', `no real problem but ${c.en.risk.value} ${c.en.risk.levelKey}`);
      assert.doesNotMatch(visibleText(c), /honeypot/i);
      assert.ok(!c.en.sellPressure || c.en.sellPressure.skipped, 'sell pressure was computed');
      // no historical analogs; the only card allowed is the same-exit-pattern peer when Jupiter can't sell it back
      if (c.en.exit?.status === 'no_sell_route') assert.ok(c.en.analogs.length <= 1 && c.en.analogs.every((a) => a.peer), 'historical analogs are shown');
      else assert.equal(c.en.analogs.length, 0, 'analogs are shown');
      assert.notEqual(c.en.risk.levelKey, 'CRITICAL', `stablecoin with the exception is CRITICAL (${c.en.risk.value})`);
    },
    'official issuer');
});

// ------------------------------------------------------------------ 5. honeypot / no sell route
const unsellable = (r) => r.gt?.honeypot === 'yes' || r.exit?.status === 'no_sell_route';
describe('honeypot or no sell route → at least HIGH and swap hidden (stablecoins with the exception: swap hidden, level from rule f)', () => {
  eachMatching((c) => unsellable(c.en),
    (c) => {
      if (!c.en.issuer) assert.ok(atLeast(c.en, 'HIGH'), `got ${c.en.risk.value} ${c.en.risk.levelKey} (honeypot=${c.en.gt?.honeypot}, exit=${c.en.exit?.status})`);
      assert.equal(swapPolicy(c.en).allowed, false);
      assert.ok(!hasSwap(c.blinkEn) && !hasSwap(c.blinkId), 'the Blink still offers a swap');
    },
    'honeypot / no sell route in snapshot');
});
// The snapshot rarely contains a real honeypot, so the same rule is also checked on every fixture with the
// condition switched on (the fixture itself is untouched; only the in-memory result is varied).
describe('counterfactual: same tokens flagged as honeypot / without a sell route → at least HIGH and swap hidden', () => {
  for (const c of ok) {
    it(c.name, () => {
      for (const variant of ['honeypot', 'no_sell_route']) {
        const r = structuredClone(c.en);
        if (variant === 'honeypot') r.gt = { ...r.gt, honeypot: 'yes' };
        else r.exit = { ...(r.exit || {}), status: 'no_sell_route' };
        // official issuers: the honeypot flag is an issuer note (rule 4), so it doesn't hide the swap
        if (variant === 'honeypot' && c.en.issuer && !c.en.issuer.auto) assert.equal(swapPolicy(r).allowed, true, 'issuer: swap hidden by the honeypot flag');
        else assert.equal(swapPolicy(r).allowed, false, `${variant}: swap allowed`);
      }
      if (c.en.issuer) {
        // stablecoins with the exception: a failed exit check is its own finding and keeps the exception (rule f)
        const N = c.cf.no_sell_route;
        assert.notEqual(N.levelKey, 'CRITICAL', `stablecoin + no sell route: ${N.value} CRITICAL`);
        assert.doesNotMatch(N.factors.map((f) => `${f.title} ${f.human}`).join(' '), /honeypot/i);
      }
      if (c.en.issuer && !c.en.issuer.auto) {
        // listed official issuers: the honeypot flag becomes an issuer note, never a score or the word "honeypot" (rule 4)
        const S = c.cf.honeypot;
        assert.equal(S.levelKey, 'LOW', `issuer + honeypot flag: ${S.value} ${S.levelKey}`);
        assert.doesNotMatch(S.factors.map((f) => `${f.title} ${f.human}`).join(' '), /honeypot/i);
        return;
      }
      for (const [variant, S] of Object.entries(c.cf)) {
        if (variant === 'no_sell_route' && c.en.issuer) continue; // auto-detected stablecoin: checked above
        assert.ok(LEVEL[S.levelKey] >= LEVEL.HIGH, `${variant}: score ${S.value} ${S.levelKey} (should be at least HIGH)`);
      }
    });
  }
});

// ------------------------------------------------------------------ 6. sell-pressure ratio sanity
describe('sell-pressure ratio ≤ 10× and never divided by zero', () => {
  eachMatching((c) => c.en.sellPressure && !c.en.sellPressure.skipped,
    (c) => {
      for (const h of ['h1', 'h6']) {
        const w = c.en.sellPressure[h];
        if (!w || w.ratio === null) continue;
        assert.ok(Number.isFinite(w.ratio) && w.ratio >= 0 && w.ratio <= MAX_RATIO, `${h}: ratio ${w.ratio}`);
        if (w.ratioBy === 'usd') assert.ok(w.buyUsd > 0 && w.sellUsd > 0, `${h}: USD ratio with a $0 side (${w.sellUsd} / ${w.buyUsd})`);
        if (w.ratioBy === 'count') assert.ok(w.buys > 0, `${h}: count ratio with 0 buys (${w.sells} sells / ${w.buys} buys)`);
      }
      for (const f of [...c.en.risk.factors, ...c.id.risk.factors]) {
        for (const m of f.human.matchAll(/(?<![>\d.])(\d+(?:\.\d+)?)×/g)) assert.ok(Number(m[1]) <= MAX_RATIO, `finding shows ${m[0]}: "${f.title}"`);
      }
    },
    'sell pressure computed');
});

// ------------------------------------------------------------------ 7. program label
describe('program label matches the owner of the mint account', () => {
  eachMatching((c) => c.en.onchain?.isMint,
    (c) => {
      const acc = c.fx.requests.find((q) => q.key.startsWith(`solana-rpc getAccountInfo ["${c.fx.address}"`));
      const owner = acc?.body?.result?.value?.owner;
      assert.ok(owner, 'mint account not in the fixture');
      const expected = owner === TOKEN_2022 ? 'Token-2022' : owner === TOKEN_PROGRAM ? 'SPL Token' : owner;
      assert.equal(c.en.onchain.program, expected);
    },
    'mint readable');
});

// ------------------------------------------------------------------ 8. EN + ID
describe('every finding is available in EN and ID', () => {
  for (const c of ok) {
    it(c.name, () => {
      const en = c.en.risk.factors;
      const id = c.id.risk.factors;
      assert.equal(id.length, en.length, 'EN and ID have a different number of findings');
      en.forEach((f, i) => {
        const g = id[i];
        assert.equal(g.points, f.points, `finding #${i + 1} has different points in EN/ID`);
        for (const [k, v] of [['EN title', f.title], ['EN text', f.human], ['ID title', g.title], ['ID text', g.human]]) {
          assert.ok(typeof v === 'string' && v.trim().length > 0, `${k} of finding #${i + 1} is empty`);
        }
        // Identical EN/ID text means one language is missing (names and numbers alone are fine).
        const words = (s) => (s.match(/[A-Za-z]{4,}/g) || []).length;
        if (words(f.human) >= 4) assert.notEqual(g.human, f.human, `finding "${f.title}" has no Indonesian text`);
      });
      assert.notEqual(c.id.summary, c.en.summary, 'the summary is not translated');
    });
  }
});

// ------------------------------------------------------------------ floors are applied consistently
describe('floors never lower a score', () => {
  for (const c of ok) {
    it(c.name, () => {
      const sum = (re) => c.en.risk.factors.filter((f) => re.test(f.title)).reduce((s, f) => s + f.points, 0);
      const medium = sum(/extreme pump|collapsed|Crashing price/);
      const high = sum(/score at least HIGH/);
      assert.ok(medium >= 0 && high >= 0, 'a floor has negative points');
      if (high > 0) assert.equal(c.en.risk.value, 50, 'the HIGH floor lifted the score to something other than 50');
      else if (medium > 0) assert.equal(c.en.risk.value, 25, 'a MEDIUM floor lifted the score to something other than 25');
    });
  }
});


// ------------------------------------------------------------------ sell-pressure card: fallback reasons and notes
await import('../public/sp-layout.js'); // defines globalThis.spNoteLayout (same file the browser loads)
const REASONS = ['busy', 'thin', 'disagree'];

describe('sell pressure: fallbackReason is busy / thin / disagree whenever counts are used', () => {
  eachMatching((c) => c.en.sellPressure && !c.en.sellPressure.skipped,
    (c) => {
      for (const h of ['h1', 'h6']) {
        const w = c.en.sellPressure[h];
        if (w.ratioBy === 'count') assert.ok(REASONS.includes(w.fallbackReason), `${h}: fallbackReason ${w.fallbackReason}`);
        else assert.equal(w.fallbackReason, null, `${h}: fallbackReason set while ratioBy=${w.ratioBy}`);
        const s = w.sampleUsd;
        assert.ok(s && Number.isFinite(s.sold) && Number.isFinite(s.bought) && Number.isInteger(s.minutes) && s.minutes >= 0, `${h}: bad sampleUsd ${JSON.stringify(s)}`);
      }
    },
    'sell pressure computed');
});

/** Every note in one card, as the text that would be shown (reason texts are distinct per reason, checked below). */
function cardNotes(sp) {
  const L = globalThis.spNoteLayout(sp);
  const items = [...L.top, ...L.h1, ...L.h6];
  return { L, keys: items.map((it) => (it.kind === 'reason' ? `reason:${it.reason}` : `sample:${it.trades}:${it.minutes}:${it.sold}:${it.bought}`)) };
}
function assertCardNotes(sp) {
  const { L, keys } = cardNotes(sp);
  assert.equal(new Set(keys).size, keys.length, `a note appears twice: ${keys.join(' | ')}`);
  for (const h of ['h1', 'h6']) {
    const w = sp[h];
    if (w?.ratioBy !== 'count') continue;
    const shown = [...L.top, ...L[h]].some((it) => it.kind === 'reason' && it.reason === w.fallbackReason);
    assert.ok(shown, `${h}: reason ${w.fallbackReason} is not shown`);
    if (w.fallbackReason === 'busy') assert.ok([...L.top, ...L[h]].some((it) => it.kind === 'sample'), `${h}: busy without a sample line`);
  }
}

describe('sell-pressure card: no note is shown twice (real fixtures)', () => {
  eachMatching((c) => c.en.sellPressure && !c.en.sellPressure.skipped, (c) => assertCardNotes(c.en.sellPressure), 'sell pressure computed');
});

describe('sell-pressure card: no note is shown twice (every reason combination)', () => {
  const win = (ratioBy, fallbackReason, minutes) => ({ ratioBy, fallbackReason, sampleUsd: { sold: 1200, bought: 800, minutes } });
  const combos = [
    ['usd', null], ['busy', 'busy'], ['thin', 'thin'], ['disagree', 'disagree'],
    ['thin', 'busy'], ['busy', 'thin'], ['usd', 'busy'], ['disagree', 'thin'], ['thin', 'usd'], ['usd', 'disagree'],
  ];
  for (const [a, b] of combos) {
    it(`1h ${a} / 6h ${b ?? 'none'}`, () => {
      const mk = (r, m) => (r === 'usd' ? win('usd', null, m) : r ? win('count', r, m) : { ratioBy: null, fallbackReason: null, sampleUsd: { sold: 0, bought: 0, minutes: 0 } });
      const sp = { tradesAnalyzed: 300, h1: mk(a, 25), h6: mk(b, 25) };
      assertCardNotes(sp);
      const L = globalThis.spNoteLayout(sp);
      if (a !== 'usd' && a === b) assert.equal(L.h1.length + L.h6.length, 0, 'a shared reason must only appear above the windows');
    });
  }
});

describe('sell-pressure card texts exist in EN and ID, one distinct text per reason', () => {
  const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'app.js'), 'utf8');
  const blocks = [...src.matchAll(/spWhy: \{([^}]*)\}/g)].map((m) => m[1]);
  it('two language blocks (EN, ID)', () => assert.equal(blocks.length, 2));
  for (const [i, b] of blocks.entries()) {
    it(i === 0 ? 'EN' : 'ID', () => {
      const texts = REASONS.map((r) => (b.match(new RegExp(r + ": (['\"])(.+?)\\1")) || [])[2]);
      texts.forEach((t, k) => assert.ok(t && t.trim(), `missing text for ${REASONS[k]}`));
      assert.equal(new Set(texts).size, 3, 'two reasons share the same text');
    });
  }
  it('EN and ID differ', () => assert.notEqual(blocks[0], blocks[1]));
});

// ------------------------------------------------------------------ stablecoins detected from CoinGecko data
const REALP = /exit|route|Jupiter|Liquidity only|Liquidity \$|volume|transfer tax|Off its peg/i;
const variant = (c, patch, lang = 'en') => {
  const G = { ...c.F, ...patch };
  const S = applyFloors(score(G, c.en.onchain, lang), G, [], lang);
  return { G, S };
};

describe('a) stablecoin in a CoinGecko stablecoin category, on its peg, no honeypot flag → exception (even if the exit check fails): LOW unless a real problem, no historical analogs', () => {
  eachMatching((c) => c.F?.stable?.peg && c.F.stable.onPeg,
    (c) => {
      if (c.en.gt?.honeypot === 'yes') { assert.equal(c.en.issuer, null, 'honeypot flag but the exception was applied'); return; }
      assert.ok(c.en.issuer, 'stablecoin on peg did not get the exception');
      assert.ok(c.en.analogs.every((a) => a.peer), 'historical analogs shown');
      if (!c.en.risk.factors.some((x) => x.points > 0)) assert.equal(c.en.risk.levelKey, 'LOW');
      for (const x of c.en.risk.factors.filter((y) => y.points > 0)) assert.match(x.title, REALP);
      if (c.en.issuer.backing !== 'fiat') assert.ok(c.en.risk.factors.some((x) => /Synthetic stablecoin|Backing not listed as fiat/.test(x.title)), 'missing backing note');
    },
    'stablecoin on peg');
});

describe('b) the same stablecoins off their peg (> 2 %) → no exception, depeg finding, scored normally', () => {
  eachMatching((c) => c.F?.stable?.peg,
    (c) => {
      for (const price of [0.95, 1.06]) {
        const { G, S } = variant(c, { stable: { ...c.F.stable, price, deviation: price - 1, onPeg: false } });
        assert.equal(G.issuer, null, `exception applied at ${price}`);
        const dp = S.factors.find((x) => /Off its peg/.test(x.title));
        assert.ok(dp && dp.points > 0, 'no depeg finding');
        if (G.mintActive === true) assert.ok(S.factors.some((x) => x.title === 'Mint authority is active' && x.points > 0), 'mint authority not scored');
        const id = variant(c, { stable: { ...c.F.stable, price, deviation: price - 1, onPeg: false } }, 'id').S;
        assert.ok(id.factors.some((x) => /Lepas dari peg/.test(x.title)), 'depeg finding missing in ID');
      }
    },
    'stablecoin with a peg');
});

describe('c) a fake "USDC" whose mint is not linked to a CoinGecko stablecoin → scored like any token', () => {
  eachMatching((c) => !c.F?.stable && !c.F?.issuerStatic && !c.F?.rwa,
    (c) => {
      const base = variant(c, {}).S;
      const { G, S } = variant(c, { symbol: 'USDC', name: 'USD Coin' });
      assert.equal(G.issuer, null, 'a stablecoin name/symbol alone gave the exception');
      assert.equal(S.value, base.value, 'renaming to USDC changed the score');
    },
    'non-stablecoin fixture');
});

// ------------------------------------------------------------------ stablecoin that Jupiter can buy but not sell back
describe('d) stablecoin whose exit check fails (no sell route) → exactly one same-exit-pattern peer card, never memecoin analogs', () => {
  eachMatching((c) => c.F?.stable && c.en.exit?.status === 'no_sell_route',
    (c) => {
      for (const r of [c.en, c.id]) {
        assert.equal(r.analogs.length, 1, `${r.analogs.length} cards`);
        const a = r.analogs[0];
        assert.ok(a.peer, 'card is not a stablecoin peer');
        assert.notEqual(a.address, c.fx.address, 'compared with itself');
        assert.ok(a.traits.same.length >= 2 && a.traits.diff.length >= 1, 'missing similarities/differences');
        assert.ok(a.sources.length && a.sources.every((x) => /^https:\/\//.test(x.url)), 'sources');
        assert.ok(a.peer.matching >= 2 && a.peer.matching <= a.peer.scanned);
      }
      assert.match(c.en.analogs[0].headline, /buy but not sell back/);
      assert.match(c.id.analogs[0].headline, /dibeli tapi tidak bisa dijual/);
      assert.ok(c.en.risk.levelKey !== 'LOW', 'no sell route but LOW');
    },
    'stablecoin without a sell route');

  eachMatching((c) => c.F?.stable,
    (c) => {
      // the same stablecoin with a working exit or an off-peg price: never a peer card
      const ok = { ...c.F, exit: { ...(c.F.exit || {}), status: 'ok' } };
      assert.equal(stablePeerCards(ok, c.fx.address, 'en').length, 0, 'peer card without the no-sell-route pattern');
      const { STABLE_PEERS } = PEERS;
      for (const p of STABLE_PEERS.peers) assert.equal(p.buyRoute?.length > 0, true, `${p.symbol}: peer without a buy route`);
    },
    'stablecoin fixture');
});

// ------------------------------------------------------------------ peg currency from CoinGecko categories
describe('e) peg currency comes only from CoinGecko "<CODE> Stablecoin" categories', () => {
  it('reads any fiat code CoinGecko can price, USD/EUR first, nothing without a category', () => {
    assert.equal(pegOf(['Stablecoins', 'GBP Stablecoin', 'Fiat-backed Stablecoin']), 'GBP');
    assert.equal(pegOf(['Stablecoins', 'USD Stablecoin', 'Yield-Bearing Stablecoin']), 'USD');
    assert.equal(pegOf(['Stablecoins', 'EUR Stablecoin']), 'EUR');
    assert.equal(pegOf(['Stablecoins', 'Fiat-backed Stablecoin']), null, 'no peg category -> not checked');
    assert.equal(pegOf(['Stablecoins', 'Bridged Stablecoin', 'Algorithmic Stablecoin']), null);
    assert.equal(pegOf(['Stablecoins', 'GBP Stablecoin', 'CHF Stablecoin']), null, 'two non-USD pegs -> ambiguous');
  });
  eachMatching((c) => c.F?.stable && !c.F.stable.peg && !c.F.issuerStatic,
    (c) => assert.equal(c.en.issuer, null, 'stablecoin without a peg category got the exception'),
    'stablecoin without a peg category');
  eachMatching((c) => c.F?.stable?.peg && !['USD', 'EUR'].includes(c.F.stable.peg),
    (c) => {
      assert.equal(typeof c.F.stable.price, 'number', `no ${c.F.stable.peg} price from /simple/price`);
      if (c.F.stable.onPeg) assert.match(c.en.risk.factors.find((x) => /Issuer-controlled stablecoin/.test(x.title))?.human || '', new RegExp(` ${c.F.stable.peg}\\b`));
      else assert.ok(c.en.risk.factors.some((x) => /Off its peg/.test(x.title)), 'off peg without a depeg finding');
    },
    'non-USD/EUR stablecoin');
  eachMatching((c) => c.en.issuer && !c.en.issuer.auto,
    (c) => assert.ok(!c.en.risk.factors.some((x) => /Synthetic stablecoin|Backing not listed as fiat/.test(x.title)), 'listed issuer got a backing note'),
    'listed issuer');
});

// ------------------------------------------------------------------ failed exit check on a stablecoin with the exception
const AUTH = /^(Mint authority|Freeze authority|Permanent delegate|Transfer hook)|^(Mint|Freeze) authority/i;
const failedExitChecks = (r, lang) => {
  assert.notEqual(r.risk.levelKey, 'CRITICAL', `${r.risk.value} CRITICAL`);
  assert.ok(r.risk.value <= 74, `score ${r.risk.value} above HIGH`);
  for (const x of r.risk.factors.filter((y) => AUTH.test(y.title))) assert.equal(x.points, 0, `${x.title} adds ${x.points}`);
  const note = r.risk.factors.find((x) => x.points === 0 && (lang === 'id' ? /Sulit keluar lewat DEX Solana/ : /Hard to exit on Solana DEXs/).test(x.title));
  assert.ok(note, 'missing the hard-exit note');
  assert.match(note.human, lang === 'id' ? /menebus lewat penerbit atau exchange terpusat/ : /redeem through the issuer or a centralized exchange/);
  assert.doesNotMatch(r.risk.factors.map((x) => `${x.title} ${x.human}`).join(' '), /honeypot/i);
};
describe('f) stablecoin with the exception whose exit check fails → keeps the exception, not CRITICAL, authorities 0 points, at most HIGH, hard-exit note (EN + ID)', () => {
  eachMatching((c) => c.en.issuer && ['no_sell_route', 'no_buy_route'].includes(c.en.exit?.status),
    (c) => { assert.ok(c.en.issuer); failedExitChecks(c.en, 'en'); failedExitChecks(c.id, 'id'); },
    'stablecoin with a failed exit check');
  eachMatching((c) => c.F?.stable && c.en.issuer,
    (c) => {
      for (const recentSells of [null, { count: 0, usd: 0, pool: null }, { count: 4, usd: 900, pool: 'X / USDC' }]) {
        for (const lang of ['en', 'id']) {
          const G = { ...c.F, recentSells, exit: { ...(c.F.exit || { amountUsd: 100 }), status: 'no_sell_route' } };
          const S = applyFloors(score(G, c.en.onchain, lang), G, [], lang);
          assert.ok(G.issuer, 'exception removed by a failed exit check');
          failedExitChecks({ risk: S }, lang);
        }
      }
    },
    'stablecoin with the exception (exit varied in memory)');
});

describe('g) no Jupiter sell route but CoinGecko trades show sells in 24h → softer label, fewer points, never "honeypot"', () => {
  eachMatching((c) => c.F,
    (c) => {
      const ex = { ...(c.F.exit || { amountUsd: 100 }), status: 'no_sell_route' };
      const none = score({ ...c.F, exit: ex, recentSells: { count: 0, usd: 0, pool: null } }, c.en.onchain, 'en');
      const some = score({ ...c.F, exit: ex, recentSells: { count: 3, usd: 250, pool: 'X / USDC' } }, c.en.onchain, 'en');
      const someId = score({ ...c.F, exit: ex, recentSells: { count: 3, usd: 250, pool: 'X / USDC' } }, c.en.onchain, 'id');
      const a = none.factors.find((x) => x.title === 'No route to sell');
      const b = some.factors.find((x) => x.title === "Jupiter can't route a sell right now; recent sells exist in the pool");
      if (!a) return; // pump.fun bonding-curve wording is its own rule
      assert.ok(b, 'missing the recent-sells label');
      assert.ok(b.points < a.points, `recent sells ${b.points} >= no sells ${a.points}`);
      assert.doesNotMatch(`${b.title} ${b.human}`, /honeypot/i);
      assert.ok(!some.factors.some((x) => /No route to sell/.test(x.title)), 'both labels shown');
      assert.ok(someId.factors.some((x) => /Jupiter belum bisa merutekan penjualan/.test(x.title)), 'ID label missing');
    },
    'fixture');
});

// ------------------------------------------------------------------ tokenized commodities / stocks / ETFs
describe('h) tokenized commodity / stock / ETF (CoinGecko "Tokenized ..." category) → issuer controls 0 points, no memecoin analogs, never CRITICAL', () => {
  it('rwaProfile reads only CoinGecko tokenized-asset categories', () => {
    assert.equal(rwaProfile('pax-gold', ['Tokenized Gold', 'Tokenized Commodities'])?.assetClass, 'commodity');
    assert.equal(rwaProfile('nvidia-xstock', ['Tokenized Stocks', 'xStocks Ecosystem'])?.assetClass, 'stock');
    assert.equal(rwaProfile('sp500-xstock', ['Tokenized Exchange-Traded Funds (ETFs)'])?.assetClass, 'etf');
    assert.equal(rwaProfile('wrapped-btc', ['Tokenized BTC', 'Wrapped-Tokens']), null);
    assert.equal(rwaProfile('x', ['Stock market-themed', 'Meme']), null, 'a stock-themed memecoin is not a tokenized stock');
    assert.equal(rwaProfile(null, ['Tokenized Stocks']), null, 'no CoinGecko link');
  });
  eachMatching((c) => c.F?.rwa && !c.F.stable,
    (c) => {
      assert.equal(c.en.issuer?.kind, 'tokenized', 'tokenized asset without the exception');
      assert.equal(c.en.analogs.length, 0, 'memecoin / project analogs shown');
      assert.equal(c.en.sellPressure?.skipped, 'tokenized_asset');
      assert.notEqual(c.en.risk.levelKey, 'CRITICAL');
      for (const x of c.en.risk.factors.filter((y) => y.points > 0)) assert.match(x.title, REALP, `non-real-problem finding adds points: ${x.title}`);
      for (const x of c.en.risk.factors.filter((y) => /^(Mint|Freeze) authority|Permanent delegate|Top 10 holders/.test(y.title))) assert.equal(x.points, 0, x.title);
      assert.ok(c.en.risk.factors.some((x) => /^Tokenized (commodity|stock|ETF): /.test(x.title)), 'EN note missing');
      assert.ok(c.id.risk.factors.some((x) => /^Aset (komoditas|saham|ETF) tokenisasi: /.test(x.title)), 'ID note missing');
      // a CoinGecko honeypot flag removes the exception: scored like any token, at least HIGH
      const G = { ...c.F, honeypot: 'yes' };
      const S = applyFloors(score(G, c.en.onchain, 'en'), G, [], 'en');
      assert.equal(G.issuer, null, 'exception kept despite a honeypot flag');
      assert.ok(LEVEL[S.levelKey] >= LEVEL.HIGH, `honeypot: ${S.value} ${S.levelKey}`);
    },
    'tokenized asset');
  eachMatching((c) => !c.F?.rwa && !c.F?.stable && !c.F?.issuerStatic,
    (c) => {
      const base = variant(c, {}).S;
      const { G, S } = variant(c, { symbol: 'NVDAx', name: 'NVIDIA xStock' });
      assert.equal(G.issuer, null, 'a tokenized-stock name alone gave the exception');
      assert.equal(S.value, base.value, 'renaming to NVDAx changed the score');
    },
    'non-tokenized fixture');
});

