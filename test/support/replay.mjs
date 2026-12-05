// Record / replay for every outgoing HTTP call (CoinGecko, Solana RPC, Jupiter), so the scoring
// logic can be tested offline, without API keys, on frozen real-world snapshots.
//
// Fixtures are written ONLY by scripts/build-fixtures.mjs. Never edit them by hand: the tests are
// meaningful only because the inputs are untouched API responses.

const SECRET_PATTERNS = [/CG-[A-Za-z0-9]{10,}/, /jup_[0-9a-f]{20,}/i, /api[-_]?key=/i];

/** Stable request key without hosts or secrets: "coingecko GET /onchain/...", "solana-rpc getAccountInfo [...]", "jupiter GET /build?...". */
export function requestKey(url, init = {}) {
  const u = new URL(typeof url === 'string' ? url : url.url);
  const method = (init.method || 'GET').toUpperCase();
  if (/coingecko\.com$/.test(u.hostname)) {
    const path = u.pathname.replace(/^\/api\/v3/, '');
    return { kind: 'coingecko', key: `coingecko ${method} ${path}${u.search}` };
  }
  if (method === 'POST' && init.body) {
    try {
      const b = JSON.parse(init.body);
      if (b.jsonrpc) return { kind: 'solana-rpc', key: `solana-rpc ${b.method} ${JSON.stringify(b.params)}` };
    } catch { /* not JSON-RPC */ }
  }
  if (/jup\.ag$/.test(u.hostname)) return { kind: 'jupiter', key: `jupiter ${method} ${u.pathname}${u.search}` };
  return { kind: 'other', key: `${u.hostname} ${method} ${u.pathname}${u.search}` };
}

export function assertNoSecrets(text) {
  for (const p of SECRET_PATTERNS) if (p.test(text)) throw new Error(`Refusing to write a fixture: it matches the secret pattern ${p}`);
}

/** Wrap globalThis.fetch and collect every request/response. Returns { entries, restore }. */
export function startRecording() {
  const real = globalThis.fetch;
  const entries = new Map();
  globalThis.fetch = async (url, init = {}) => {
    const { kind, key } = requestKey(url, init);
    try {
      const res = await real(url, init);
      const text = await res.text();
      if (!entries.has(key)) {
        let body = text;
        try { body = JSON.parse(text); } catch { /* keep raw text */ }
        entries.set(key, { kind, key, status: res.status, body });
      }
      return new Response(text, { status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'application/json' } });
    } catch (e) {
      if (!entries.has(key)) entries.set(key, { kind, key, networkError: String(e.message || e) });
      throw e;
    }
  };
  return { entries, restore: () => { globalThis.fetch = real; } };
}

/** Serve fetch from a fixture. Unknown requests fail like a network error and are listed in `misses`. */
export function startReplay(fixture) {
  const real = globalThis.fetch;
  const byKey = new Map(fixture.requests.map((r) => [r.key, r]));
  const misses = [];
  globalThis.fetch = async (url, init = {}) => {
    const { key } = requestKey(url, init);
    const r = byKey.get(key);
    if (!r) { misses.push(key); throw new TypeError(`offline replay: no fixture response for ${key}`); }
    if (r.networkError) throw new TypeError(r.networkError);
    const text = typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
    return new Response(text, { status: r.status, headers: { 'content-type': 'application/json' } });
  };
  return { misses, restore: () => { globalThis.fetch = real; } };
}

/** Freeze Date.now() (age, 1h/6h trade windows, caches) at the snapshot moment. */
export function freezeNow(ms) {
  const real = Date.now;
  Date.now = () => ms;
  return () => { Date.now = real; };
}

/** Call the Blink (Solana Action) GET handler in-process and return its JSON body. */
export async function blinkGet(handler, address, lang) {
  const req = { method: 'GET', headers: { host: 'localhost:3000' }, query: { address, lang }, url: `/api/actions/autopsy?address=${address}&lang=${lang}` };
  let status = 0;
  let body = '';
  const res = {
    statusCode: 200, setHeader() {}, writeHead(s) { status = s; },
    end(b) { status = status || this.statusCode; body = b || ''; },
  };
  await handler(req, res);
  return { status, json: body ? JSON.parse(body) : null };
}
