// Security checks (offline): key exposure, XSS from token data, the server-side swap gate, the swap transaction guard,
// input validation, rate limit and security headers. Fixtures are only read; variations are made in memory.
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

// fake keys, set before any lib/ module reads them: they must never appear in a response
const FAKE_CG = 'fake-coingecko-key-for-security-test';
const FAKE_JUP = 'fake-jupiter-key-for-security-test';
process.env.COINGECKO_API_KEY = FAKE_CG;
process.env.JUPITER_API_KEY = FAKE_JUP;

const { startReplay, freezeNow } = await import('./support/replay.mjs');
const { autopsy } = await import('../lib/autopsy.js');
const { clearCache } = await import('../lib/cache.js');
const { assertSafeSwap, ataOf, WSOL_MINT, PROGRAMS } = await import('../lib/txguard.js');
const { swapInstructions } = await import('../lib/jupiter.js');
const { setComputeUnitLimitIx } = await import('../lib/txv0.js');
const { rateLimit, resetRateLimit, RATE_LIMIT_PER_MIN } = await import('../lib/ratelimit.js');
const { default: autopsyApi } = await import('../api/autopsy.js');
const { default: historyApi } = await import('../api/history.js');
const { default: swapAction } = await import('../api/actions/swap.js');
const { default: blinkAction } = await import('../api/actions/autopsy.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = path.join(ROOT, 'test', 'fixtures');
const fixture = (label) => {
  const f = fs.readdirSync(FX).find((x) => x.startsWith(`${label}-`));
  return JSON.parse(fs.readFileSync(path.join(FX, f), 'utf8'));
};
const WALLET = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const XSS = '<img src=x onerror=alert(1)>';

/** Call a (req, res) handler in-process. */
async function call(handler, { method = 'GET', query = {}, body, headers = {} } = {}) {
  const res = { statusCode: 200, headers: {}, body: '' };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.writeHead = (s, h = {}) => { res.statusCode = s; for (const [k, v] of Object.entries(h)) res.setHeader(k, v); };
  res.end = (b = '') => { res.body = String(b); };
  const req = { method, query, body, headers: { host: 'localhost:3000', ...headers }, url: '/' };
  await handler(req, res);
  let json = null;
  try { json = JSON.parse(res.body); } catch { /* not JSON */ }
  return { status: res.statusCode, headers: res.headers, json };
}

/** Run fn with fetch answered from a fixture (optionally patched in memory), frozen at the snapshot time. */
async function withFixture(fx, fn, patch = null) {
  clearCache();
  const unfreeze = freezeNow(fx.snapshotAtMs);
  const rp = startReplay(fx);
  const replay = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    const r = await replay(url, init);
    if (!patch) return r;
    const u = String(typeof url === 'string' ? url : url.url);
    const j = await r.json();
    const out = patch(u, j) ?? j;
    if (out instanceof Response) return out; // a patch may replace the whole response (e.g. a 401)
    return new Response(JSON.stringify(out), { status: r.status, headers: { 'content-type': 'application/json' } });
  };
  try { return await fn(() => calls); } finally { rp.restore(); unfreeze(); clearCache(); }
}

/** fetch that must not be called (proves validation happens before any upstream API). */
async function noFetch(fn) {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('network call during a request that should have been refused'); };
  try { await fn(); } finally { globalThis.fetch = real; }
  return calls;
}

// ------------------------------------------------------------------ 1. keys
describe('1. API keys stay on the server', () => {
  it('public/ never reads process.env or contains a key-like string', () => {
    for (const f of fs.readdirSync(path.join(ROOT, 'public'), { recursive: true })) {
      const p = path.join(ROOT, 'public', f);
      if (!fs.statSync(p).isFile() || !/\.(js|html|json|css)$/.test(p)) continue;
      const s = fs.readFileSync(p, 'utf8');
      assert.doesNotMatch(s, /process\.env|COINGECKO_API_KEY|JUPITER_API_KEY|x-cg-(pro|demo)-api-key|CG-[A-Za-z0-9]{10,}|jup_[0-9a-f]{20,}/, f);
    }
  });
  it('keys are read only in lib/ (server code)', () => {
    for (const dir of ['api', 'public']) {
      for (const f of fs.readdirSync(path.join(ROOT, dir), { recursive: true })) {
        const p = path.join(ROOT, dir, f);
        if (fs.statSync(p).isFile() && p.endsWith('.js')) assert.doesNotMatch(fs.readFileSync(p, 'utf8'), /COINGECKO_API_KEY|JUPITER_API_KEY/, `${dir}/${f}`);
      }
    }
  });
  it('responses (report, Blink, errors) never contain the keys', async () => {
    const fx = fixture('CARDS');
    const bodies = await withFixture(fx, async () => [
      await call(autopsyApi, { query: { address: fx.address, lang: 'en' } }),
      await call(blinkAction, { query: { address: fx.address, lang: 'en' } }),
    ]);
    // upstream failure: every request misses the replay -> error path
    bodies.push(await withFixture({ ...fx, requests: [] }, () => call(autopsyApi, { query: { address: fx.address } })));
    for (const b of bodies) {
      const s = JSON.stringify(b);
      assert.ok(!s.includes(FAKE_CG) && !s.includes(FAKE_JUP), 'a key appears in a response');
    }
    assert.equal(bodies[0].status, 200);
    assert.notEqual(bodies[2].status, 200);
  });
});

// ------------------------------------------------------------------ 2. XSS
/** Minimal DOM: every element records what is written to it; anything else is a harmless stub. */
const ORIGIN = 'http://localhost:3000';
function fakeDom(origin = ORIGIN, search = '') {
  const els = new Map();
  const writes = [];
  const make = (id) => {
    const base = {
      id, innerHTML: '', textContent: '', value: '', src: '', href: '', dataset: {}, style: {}, children: [],
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      setAttribute(k, v) { writes.push({ id, prop: `@${k}`, value: String(v) }); },
      replaceChildren(...nodes) { const t = nodes.map((n) => n.textContent ?? n.nodeValue ?? '').join(''); writes.push({ id, prop: 'textContent', value: t }); base.textContent = t; },
      getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }),
      addEventListener() {}, removeEventListener() {}, focus() {}, appendChild() {}, append() {}, remove() {},
      querySelector: () => make(`${id}>*`), querySelectorAll: () => [], closest: () => null,
    };
    base.parentElement = { classList: base.classList, style: {} };
    return new Proxy(base, {
      get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : () => {}),
      set: (t, k, v) => { t[k] = v; if (['innerHTML', 'textContent', 'src', 'href', 'value'].includes(k)) writes.push({ id, prop: k, value: String(v) }); return true; },
    });
  };
  const get = (id) => { if (!els.has(id)) els.set(id, make(id)); return els.get(id); };
  const document = {
    getElementById: get, querySelector: (q) => get(`q:${q}`), querySelectorAll: () => [],
    createElement: (tag) => make(`new:${tag}`), createTextNode: (t) => ({ nodeValue: String(t), textContent: String(t) }),
    addEventListener() {}, body: make('body'), documentElement: make('html'), head: make('head'), title: '',
  };
  const loc = new URL(`${origin}/${search}`);
  const ctx = {
    document, location: { href: loc.href, origin: loc.origin, host: loc.host, search: loc.search, pathname: loc.pathname },
    navigator: { userAgent: 'node', clipboard: { writeText() {} }, language: 'en' },
    history: { replaceState() {}, pushState() {} },
    localStorage: { getItem: () => null, setItem() {} }, sessionStorage: { getItem: () => null, setItem() {} },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    fetch: () => new Promise(() => {}), // pending: nothing loads during the test
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0,
    IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} },
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o?.detail; } },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, open() {},
    URL, URLSearchParams, console, CSS: { escape: (s) => s }, performance: { now: () => 0 },
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  return { ctx, writes, get };
}
const load = (env, file) => vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', file), 'utf8'), env.ctx, { filename: file });

function assertNoMarkupFrom(writes, payload) {
  for (const w of writes.filter((x) => x.prop === 'innerHTML')) {
    assert.ok(!w.value.includes(payload), `raw payload inserted as HTML into #${w.id}`);
    assert.doesNotMatch(w.value, /(href|src)\s*=\s*"\s*(javascript|data|vbscript):/i, `unsafe URL in #${w.id}`);
  }
  for (const w of writes.filter((x) => x.prop === 'src' || x.prop === 'href')) {
    if (w.value.startsWith(`${ORIGIN}/`)) continue; // this site itself (http on localhost)
    assert.doesNotMatch(w.value, /^\s*(javascript|data|vbscript|http):/i, `unsafe URL set on #${w.id}.${w.prop}: ${w.value}`);
  }
}

describe('2. XSS: a token named <img src=x onerror=alert(1)> is shown as plain text', () => {
  let report; let blink;
  before(async () => {
    const fx = fixture('CARDS');
    // inject the payload into the upstream API data (in memory), so it flows through the real pipeline
    const patch = (u, j) => {
      if (/\/onchain\/networks\/solana\/tokens\/[^/?]+(\/info|\?include=top_pools)/.test(u) && j?.data?.attributes) {
        Object.assign(j.data.attributes, { name: XSS, symbol: XSS, image_url: 'javascript:alert(1)' });
      }
      if (/\/top_holders/.test(u) && j?.data?.attributes?.holders?.[0]) j.data.attributes.holders[0].label = XSS;
      return j;
    };
    [report, blink] = await withFixture(fx, async () => [
      (await call(autopsyApi, { query: { address: fx.address, lang: 'en' } })).json,
      (await call(blinkAction, { query: { address: fx.address, lang: 'en' } })).json,
    ], patch);
  });

  it('the payload reaches the report and the Blink (so the test is meaningful)', () => {
    assert.equal(report.token.symbol, XSS);
    assert.ok(blink.title.includes(XSS));
  });

  it('public/app.js render(): payload only as text, no unsafe URLs', () => {
    const env = fakeDom();
    load(env, 'motion.js'); load(env, 'sp-layout.js'); load(env, 'app.js');
    const r = structuredClone(report);
    r.token.image = 'javascript:alert(1)';
    if (r.analogs[0]) {
      r.analogs[0].symbol = XSS; r.analogs[0].headline = XSS; r.analogs[0].traits.same.push(XSS);
      r.analogs[0].sources = [{ url: 'javascript:alert(1)', quote: XSS }, { url: 'https://example.com/a', quote: XSS }];
    }
    r.knownCase = { outcomeLabel: { tone: 'rug', id: XSS }, date: XSS, reason: XSS };
    r.gt.details = { [XSS]: 50 };
    r.risk.factors.push({ points: 0, severity: 'low', title: XSS, human: XSS, source: 'coingecko' });
    if (r.holders.top[0]) r.holders.top[0].label = XSS;
    if (r.sellPressure && !r.sellPressure.skipped) r.sellPressure.pool = { name: XSS };
    env.ctx.__r = r;
    vm.runInContext('render(__r)', env.ctx);
    assertNoMarkupFrom(env.writes, XSS);
    const name = env.writes.filter((w) => w.id === 'tName' && w.prop === 'textContent').pop();
    assert.ok(name.value.includes(XSS), 'token name not shown as text');
    const img = env.writes.filter((w) => w.id === 'tImg' && w.prop === 'src').pop();
    assert.equal(img.value, '/api/card', 'non-https token image was used');
    assert.ok(env.writes.some((w) => w.prop === 'innerHTML' && w.value.includes('&lt;img src=x onerror=alert(1)&gt;')), 'escaped payload not rendered');
  });

  it('public/blink.js render(): payload only as text, no unsafe icon or link', () => {
    const env = fakeDom('http://localhost:3000', `blink?address=${fixture('CARDS').address}`);
    load(env, 'motion.js'); load(env, 'blink.js');
    const a = structuredClone(blink);
    a.icon = 'javascript:alert(1)';
    a.links.actions.push({ type: 'external-link', label: XSS, href: 'javascript:alert(1)' });
    a.links.actions.push({ type: 'transaction', label: XSS, href: '/api/actions/autopsy', parameters: [{ type: 'checkbox', name: 'confirm', options: [{ label: XSS, value: XSS }] }] });
    a.analogNote = { label: XSS, text: XSS, detail: XSS, disclaimer: XSS };
    env.ctx.__a = a;
    vm.runInContext('actionUrl = new URL("/api/actions/autopsy", location.origin); action = __a; render();', env.ctx);
    assertNoMarkupFrom(env.writes, XSS);
    const icon = env.writes.filter((w) => w.id === 'blinkIcon' && w.prop === 'src').pop();
    assert.equal(icon.value, '/api/card');
    const html = env.writes.filter((w) => w.id === 'blinkActions' && w.prop === 'innerHTML').pop().value;
    assert.ok(html.includes(`href="${ORIGIN}/?address=`), 'same-origin "Full report" link was dropped');
    // the real icon (same origin, http on localhost) is kept; an http icon from elsewhere is not
    for (const [src, want] of [[blink.icon, blink.icon], ['http://evil.example/x.svg', '/api/card']]) {
      env.ctx.__a = { ...structuredClone(blink), icon: src };
      vm.runInContext('action = __a; render();', env.ctx);
      assert.equal(env.writes.filter((w) => w.id === 'blinkIcon' && w.prop === 'src').pop().value, want, src);
    }
    const title = env.writes.filter((w) => w.id === 'blinkTitle' && w.prop === 'textContent').pop();
    assert.ok(title.value.includes(XSS), 'title not shown as text');
  });
});

// ------------------------------------------------------------------ 3. swap gate (server side)
const swapReq = (address, q = {}) => ({ method: 'POST', query: { address, lang: 'en', ...q }, body: { account: WALLET } });

describe('3a. /api/actions/swap re-checks the risk gate on the server', () => {
  it('refuses amounts outside the offered range before any API call', async () => {
    const fx = fixture('CARDS');
    for (const amount of ['0', '0.0005', '50.01', '51', '-1', 'abc', '1e3', 'Infinity', '0x10', '']) {
      let r;
      const calls = await noFetch(async () => { r = await call(swapAction, swapReq(fx.address, { amount })); });
      assert.equal(r.status, 400, `amount ${amount}: ${r.status}`);
      assert.match(r.json.message, /Amount must be between/);
      assert.equal(calls, 0, `amount ${amount}: upstream called`);
    }
  });

  it('refuses a HIGH/CRITICAL token without the risk confirmation', async () => {
    for (const label of ['BB84', 'JUP']) {
      const fx = fixture(label);
      for (const confirm of [undefined, '', 'no', '{confirm}']) {
        const r = await withFixture(fx, () => call(swapAction, swapReq(fx.address, { amount: '0.05', ...(confirm !== undefined ? { confirm } : {}) })));
        assert.equal(r.status, 400, `${label} confirm=${confirm}`);
        assert.match(r.json.message, /Tick the risk confirmation/);
      }
      // with the confirmation the gate lets it through (the swap itself then fails offline: no Jupiter response recorded)
      const ok = await withFixture(fx, () => call(swapAction, swapReq(fx.address, { amount: '0.05', confirm: 'yes' })));
      assert.doesNotMatch(ok.json.message || '', /Tick the risk confirmation/);
    }
  });

  it('refuses tokens with no sell route (403), even with the confirmation', async () => {
    for (const label of ['DALY', 'GOLD', 'FDUSD']) {
      const fx = fixture(label);
      const r = await withFixture(fx, () => call(swapAction, swapReq(fx.address, { amount: '0.05', confirm: 'yes' })));
      assert.equal(r.status, 403, label);
      assert.match(r.json.message, /no route to sell/i);
    }
  });

  it('refuses honeypots (CoinGecko flag set in memory) with 403', async () => {
    const fx = fixture('CARDS');
    const hp = (u, j) => { if (/\/tokens\/[^/]+\/info/.test(u) && j?.data?.attributes) j.data.attributes.is_honeypot = 'yes'; return j; };
    const r = await withFixture(fx, () => call(swapAction, swapReq(fx.address, { amount: '0.05', confirm: 'yes' })), hp);
    assert.equal(r.status, 403);
    assert.match(r.json.message, /honeypot/i);
  });

  it('a tokenized stock / commodity with a honeypot flag loses its exception and is refused (403)', async () => {
    for (const label of ['PAXG', 'NVDAx']) {
      const fx = fixture(label);
      const hp = (u, j) => { if (/\/tokens\/[^/]+\/info/.test(u) && j?.data?.attributes) j.data.attributes.is_honeypot = 'yes'; return j; };
      const r = await withFixture(fx, () => call(swapAction, swapReq(fx.address, { amount: '0.05', confirm: 'yes' })), hp);
      assert.equal(r.status, 403, label);
      assert.match(r.json.message, /honeypot/i);
    }
  });

  it('refuses tokens Jupiter cannot route at all (403)', async () => {
    const fx = fixture('BRZ');
    const r = await withFixture(fx, () => call(swapAction, swapReq(fx.address, { amount: '0.05', confirm: 'yes' })));
    assert.equal(r.status, 403);
  });

  it('refuses an invalid wallet account', async () => {
    const fx = fixture('CARDS');
    const r = await withFixture(fx, () => call(swapAction, { method: 'POST', query: { address: fx.address, amount: '0.05' }, body: { account: 'not-a-wallet' } }));
    assert.equal(r.status, 400);
  });
});

describe('3b. swap transaction guard: no fee, only the expected programs', () => {
  const build = JSON.parse(fs.readFileSync(path.join(ROOT, 'test', 'data', 'jupiter-build-sol-trump.json'), 'utf8'));
  const payer = WALLET; // the taker of the recorded /build response
  const ixs = (b) => [setComputeUnitLimitIx(1), ...swapInstructions(b)];
  const variant = (fn) => { const b = structuredClone(build); fn(b); return b; };
  const ix = (programId, data, accounts = []) => ({ programId, accounts: accounts.map((pubkey) => ({ pubkey, isSigner: false, isWritable: true })), data: Buffer.from(data).toString('base64') });
  const transferData = (lamports) => { const d = Buffer.alloc(12); d.writeUInt32LE(2, 0); d.writeBigUInt64LE(BigInt(lamports), 4); return d; };
  const OTHER = 'DRpbCBMxVnDK7maPM5tGv6MvB3v1sRMC86PZ8okm21hy';

  it('a real Jupiter /build response (SOL -> TRUMP) passes', () => {
    assert.equal(ataOf(payer, WSOL_MINT), build.setupInstructions.find((i) => i.programId === PROGRAMS.system).accounts[1].pubkey, 'wSOL ATA derivation');
    assert.doesNotThrow(() => assertSafeSwap({ payer, build, instructions: ixs(build) }));
  });

  const cases = {
    'a platform fee reported by Jupiter': (b) => { b.platformFee = { amount: '1000', feeBps: 50 }; },
    'a fee account': (b) => { b.feeAccount = OTHER; },
    'a program outside the allow-list': (b) => { b.otherInstructions = [ix('Stake11111111111111111111111111111111111111', [0])]; },
    'a SOL transfer to someone else (e.g. a tip)': (b) => { b.tipInstruction = ix(PROGRAMS.system, transferData(1_000_000), [payer, OTHER]); },
    'a SOL transfer from the user to another account in setup': (b) => { b.setupInstructions.push(ix(PROGRAMS.system, transferData(5), [payer, OTHER])); },
    'a direct token transfer': (b) => { b.otherInstructions = [ix(PROGRAMS.token, [3, 1, 0, 0, 0, 0, 0, 0, 0], [OTHER, OTHER, payer])]; },
    'an ATA created for another wallet': (b) => { b.setupInstructions.push(ix(PROGRAMS.ata, [1], [payer, OTHER, OTHER, WSOL_MINT, PROGRAMS.system, PROGRAMS.token])); },
    'closing an account with rent sent elsewhere': (b) => { b.cleanupInstruction = ix(PROGRAMS.token, [9], [OTHER, OTHER, payer]); },
    'no Jupiter swap instruction': (b) => { b.swapInstruction = ix(PROGRAMS.memo, [104, 105]); },
  };
  for (const [name, fn] of Object.entries(cases)) {
    it(`refuses ${name}`, () => {
      const b = variant(fn);
      assert.throws(() => assertSafeSwap({ payer, build: b, instructions: ixs(b) }), (e) => e.code === 'unsafe_tx');
    });
  }
  it('the /build request never asks for a fee', () => {
    const src = fs.readFileSync(path.join(ROOT, 'lib', 'jupiter.js'), 'utf8');
    assert.doesNotMatch(src, /q\.set\(\s*['"](feeAccount|platformFeeBps|feeBps)/);
  });
});

// ------------------------------------------------------------------ 4. input validation + rate limit
describe('4. endpoint abuse', () => {
  const bad = ['', 'abc', 'x'.repeat(45), '0OIl0OIl0OIl0OIl0OIl0OIl0OIl0OIl', '<script>', 'CARDSccUMFKoPRZxt5vt3ksUbxEFEcnZ3H2pd3dKxYjp!', '1111111111111111111111111111111'];
  it('invalid mints get 400 without calling CoinGecko, on every endpoint', async () => {
    for (const address of [...bad, ['a', 'b']]) {
      for (const [h, req] of [
        [autopsyApi, { query: { address } }],
        [blinkAction, { query: { address: address || 'x' } }],
        [blinkAction, { method: 'POST', query: { address: address || 'x' }, body: { account: WALLET } }],
        [swapAction, swapReq(address, { amount: '0.05' })],
        [historyApi, { query: { wallet: address } }],
      ]) {
        let r;
        const calls = await noFetch(async () => { r = await call(h, req); });
        assert.equal(r.status, 400, `${JSON.stringify(address)}: ${r.status}`);
        assert.equal(calls, 0, `${JSON.stringify(address)}: upstream called`);
      }
    }
  });

  it('/api/autopsy is cacheable at the edge (s-maxage + stale-while-revalidate)', async () => {
    const fx = fixture('PYUSD');
    const r = await withFixture(fx, () => call(autopsyApi, { query: { address: fx.address } }));
    assert.equal(r.status, 200);
    assert.match(r.headers['cache-control'], /s-maxage=\d+/);
    assert.match(r.headers['cache-control'], /stale-while-revalidate=\d+/);
  });

  it(`rate limit: ${RATE_LIMIT_PER_MIN} requests per minute per IP, then 429 with Retry-After and an EN/ID message`, async () => {
    resetRateLimit();
    const req = (ip) => ({ headers: { 'x-forwarded-for': `${ip}, 10.0.0.1` } });
    for (let i = 0; i < RATE_LIMIT_PER_MIN; i++) assert.equal(rateLimit(req('1.2.3.4'), 'en', { now: 1000 }), null);
    const en = rateLimit(req('1.2.3.4'), 'en', { now: 1000 });
    const id = rateLimit(req('1.2.3.4'), 'id', { now: 1000 });
    assert.equal(en.status, 429);
    assert.match(en.message, /Too many requests/);
    assert.match(id.message, /Terlalu banyak permintaan/);
    assert.equal(rateLimit(req('5.6.7.8'), 'en', { now: 1000 }), null, 'another IP is limited too');
    assert.equal(rateLimit(req('1.2.3.4'), 'en', { now: 61_001 }), null, 'window does not reset');
    // through the handler: a valid mint from a limited IP is refused before any API call
    resetRateLimit();
    const headers = { 'x-forwarded-for': '9.9.9.9' };
    for (let i = 0; i < RATE_LIMIT_PER_MIN; i++) rateLimit({ headers });
    let r;
    const calls = await noFetch(async () => { r = await call(autopsyApi, { query: { address: fixture('CARDS').address, lang: 'id' }, headers }); });
    assert.equal(r.status, 429);
    assert.ok(Number(r.headers['retry-after']) > 0);
    assert.match(r.json.error, /Terlalu banyak permintaan/);
    assert.equal(calls, 0);
    resetRateLimit();
  });
});

// ------------------------------------------------------------------ 5. headers
describe('5. security headers (vercel.json)', () => {
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const headersFor = (p) => Object.fromEntries(v.headers.filter((r) => new RegExp(`^${r.source}$`).test(p)).flatMap((r) => r.headers.map((h) => [h.key, h.value])));
  it('web pages and the JSON API get nosniff, strict-origin-when-cross-origin and DENY', () => {
    for (const p of ['/', '/blink', '/index.html', '/app.js', '/api/autopsy', '/api/card']) {
      const h = headersFor(p);
      assert.equal(h['X-Content-Type-Options'], 'nosniff', p);
      assert.equal(h['Referrer-Policy'], 'strict-origin-when-cross-origin', p);
      assert.equal(h['X-Frame-Options'], 'DENY', p);
    }
  });
  it('Solana Actions endpoints and actions.json do not get them (Blink clients need CORS / embedding)', () => {
    for (const p of ['/api/actions/autopsy', '/api/actions/swap', '/actions.json']) {
      const h = headersFor(p);
      assert.equal(h['X-Frame-Options'], undefined, p);
      assert.equal(h['X-Content-Type-Options'], undefined, p);
    }
    assert.equal(headersFor('/actions.json')['Access-Control-Allow-Origin'], '*');
  });
});

// ------------------------------------------------------------------ sell-pressure note follows the detected asset class
describe('UI: the sell-pressure note matches the asset detected from CoinGecko (commodity / stock / stablecoin)', () => {
  const cases = [
    ['PAXG', 'en', /PAXG tracks a commodity \(CoinGecko: “Tokenized Gold”\)/],
    ['XAUt0', 'id', /XAUt0 mengikuti komoditas \(CoinGecko: “Tokenized Gold”\)/],
    ['NVDAx', 'en', /NVDAx tracks a stock \(CoinGecko: “Tokenized Stocks”\)/],
    ['TSLAon', 'id', /TSLAon mengikuti saham/],
    ['PYUSD', 'en', /official stablecoin/],
  ];
  for (const [label, lang, want] of cases) {
    it(`${label} (${lang})`, async () => {
      const fx = fixture(label);
      const r = (await withFixture(fx, () => call(autopsyApi, { query: { address: fx.address, lang } }))).json;
      const env = fakeDom(ORIGIN, `?lang=${lang}`);
      load(env, 'motion.js'); load(env, 'sp-layout.js'); load(env, 'app.js');
      env.ctx.__r = r;
      vm.runInContext(`lang = ${JSON.stringify(lang)}; render(__r)`, env.ctx);
      const sp = env.writes.filter((w) => w.id === 'spBox' && w.prop === 'innerHTML').pop().value;
      assert.match(sp, want);
      if (label !== 'PYUSD') assert.doesNotMatch(sp, /stablecoin/i, 'stablecoin text on a tokenized asset');
    });
  }
});

// ------------------------------------------------------------------ Demo key: holder endpoints refused (401/403)
describe('Demo key: top_holders and holders_chart refused → report still renders, holder split shows "unavailable", score unchanged by the UI', () => {
  const HOLDER_EP = /\/(top_holders|holders_chart)/;
  for (const status of [401, 403]) {
    const demo = (u) => (HOLDER_EP.test(u)
      ? new Response(JSON.stringify({ status: { error_code: 10005, error_message: 'You may need an Analyst plan or above.' } }), { status, headers: { 'content-type': 'application/json' } })
      : undefined);
    for (const label of ['Bonk', 'LIBRA']) for (const lang of ['en', 'id']) {
      it(`${label} (${lang}, ${status})`, async () => {
        const fx = fixture(label);
        const res = await withFixture(fx, () => call(autopsyApi, { query: { address: fx.address, lang } }), demo);
        assert.equal(res.status, 200, 'report failed');
        const r = res.json;
        assert.ok(Number.isInteger(r.risk.value) && r.risk.value >= 0 && r.risk.value <= 100, 'no score');
        assert.ok(r.exit && r.exit.status, 'no exit check');
        assert.ok(r.metrics && 'liquidityUsd' in r.metrics, 'no liquidity');
        assert.ok(r.analogs.length > 0, 'no analogs');
        assert.equal(r.holders.top.length, 0, 'mock did not apply');

        const env = fakeDom(ORIGIN, `?lang=${lang}`);
        load(env, 'motion.js'); load(env, 'sp-layout.js'); load(env, 'app.js');
        env.ctx.__r = r;
        vm.runInContext(`lang = ${JSON.stringify(lang)}; render(__r)`, env.ctx);
        const html = (id) => env.writes.filter((w) => w.id === id && w.prop === 'innerHTML').pop()?.value || '';
        const stats = html('holderStats');
        const unavail = lang === 'id' ? 'tidak tersedia' : 'unavailable';
        const row = (key) => (stats.match(new RegExp(`${key}<b>(.*?)</b>`)) || [])[1] || '';
        const L = lang === 'id'
          ? ['Top 10 di luar LP', 'Top 10: wallet biasa \\(cek on-chain\\)', 'Top 10: PDA/program non-LP', 'LP pool \\(label CoinGecko\\)']
          : ['Top 10 excl\\. LP', 'Top 10: regular wallets \\(on-chain\\)', 'Top 10: PDA/program non-LP', 'LP pool \\(CoinGecko label\\)'];
        for (const k of L) {
          const v = row(k);
          assert.ok(v.includes(unavail), `${k}: "${v}" is not "${unavail}"`);
          assert.doesNotMatch(v, /\d+(\.\d+)?%/, `${k}: shows a number (${v})`);
        }
        assert.match(html('spBox'), new RegExp(lang === 'id' ? 'Data top holder tidak tersedia' : 'Top holder data unavailable'));
        assert.doesNotMatch(html('spBox'), lang === 'id' ? /Tidak ada top holder yang menjual/ : /No top holder sold/);
      });
    }
  }
  it('with the holder list present the split stays numeric (no "unavailable")', async () => {
    for (const label of ['Bonk', 'LIBRA']) {
      const fx = fixture(label);
      const r = (await withFixture(fx, () => call(autopsyApi, { query: { address: fx.address, lang: 'en' } }))).json;
      assert.ok(r.holders.top.length > 0);
      const env = fakeDom(ORIGIN, '?lang=en');
      load(env, 'motion.js'); load(env, 'sp-layout.js'); load(env, 'app.js');
      env.ctx.__r = r;
      vm.runInContext('lang = "en"; render(__r)', env.ctx);
      const stats = env.writes.filter((w) => w.id === 'holderStats' && w.prop === 'innerHTML').pop().value;
      assert.doesNotMatch(stats, /unavailable/, label);
      assert.match(stats, /LP pool \(CoinGecko label\)<b>\d+\.\d%<\/b>/, label);
    }
  });
});

// ------------------------------------------------------------------ score count-up stays inside 0..target
describe('Motion.countUp: the number shown during the animation stays within 0..target (and 0..100 for scores)', () => {
  // A tiny clock + rAF queue. rAF timestamps may be earlier than performance.now() at start (real browsers pass the
  // frame's start time), which is what made the gauge flash "-5/100" when going from TRUMP 57 to Fartcoin 26.
  function run(sequence, opts = {}) {
    let clock = 1000;
    const rafs = [], timers = [];
    const el = { textContent: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
    const seen = [];
    const ctx = {
      matchMedia: () => ({ matches: false }), document: { hidden: false, addEventListener() {} },
      performance: { now: () => clock },
      requestAnimationFrame: (cb) => { rafs.push(cb); return rafs.length; }, cancelAnimationFrame: () => {},
      setTimeout: (fn, ms) => { timers.push({ fn, at: clock + ms }); return timers.length; }, clearTimeout: () => {},
    };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', 'motion.js'), 'utf8'), ctx);
    const record = () => seen.push(el.textContent);
    for (const target of sequence) {
      ctx.Motion.countUp(el, target, 600);
      record();
      // frames: first one stamped 40 ms *before* the start, then every 16 ms up to the end
      const frames = [-40, -20, 0, ...Array.from({ length: 40 }, (_, i) => 16 * (i + 1))];
      const start = clock;
      for (const dt of frames) {
        const cb = rafs.shift();
        if (!cb) break;
        clock = start + Math.max(0, dt);
        cb(start + dt);
        record();
        if (opts.switchEarly && dt >= 96) break; // user switches token mid-animation
      }
      rafs.length = 0;
    }
    return { seen, el };
  }
  it('TRUMP 57 → Fartcoin 26 → POPCAT → LIBRA: never below 0, never above the target, ends on the target', () => {
    for (const switchEarly of [false, true]) {
      const seq = [57, 26, 34, 51, 0, 100, 1];
      const { seen, el } = run(seq, { switchEarly });
      for (const v of seen) {
        const n = Number(v);
        assert.ok(Number.isInteger(n) && n >= 0 && n <= 100, `shown "${v}" (switchEarly=${switchEarly})`);
      }
      assert.ok(!seen.some((v) => v.startsWith('-')), 'negative number shown');
      if (!switchEarly) assert.equal(el.textContent, '1');
    }
  });
  it('each frame stays within 0..target for every score 0–100', () => {
    for (let target = 0; target <= 100; target++) {
      const { seen } = run([target]);
      assert.ok(seen.every((v) => Number(v) >= 0 && Number(v) <= target), `target ${target}: ${seen.join(',')}`);
      assert.equal(seen.at(-1), String(target));
    }
  });
});
