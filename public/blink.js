// Self-hosted Blink renderer for Token Autopsy's Solana Action.
// Renders the Action JSON (GET) and executes it (POST -> sign -> send) with the user's wallet,
// following the Solana Actions spec. Only actions served by this origin are rendered.

const I18N = {
  en: {
    connect: 'Connect Wallet', disconnect: 'Disconnect', pickWallet: 'Select a wallet',
    noWallet: 'No Solana wallet detected in this browser.', install: 'Install', openIn: 'Open this page in',
    mobileHint: 'On mobile? Open the site inside your wallet app browser:', connected: 'Wallet connected',
    rejected: 'Request was rejected in the wallet.', serverErr: 'Server error. Please try again in a moment.',
    noSol: 'Your wallet needs a little SOL (~0.000005) to pay the network fee.',
    preparing: 'Preparing transaction…', approve: 'Approve the transaction in your wallet…', done: '✅ Done:',
    badAction: 'This Blink link is invalid. Only Token Autopsy actions can be opened here.',
    loadFail: 'Could not load the action', required: 'Please fill in', share: 'Share this Blink',
    copy: 'Copy', copied: 'Copied', shareX: 'Share on X', back: '← Full report', home: '← Token Autopsy',
    shareNote: 'The first link opens this Blink in any browser. The second is the raw Solana Action URL for Blink-enabled wallets and apps.',
    tweet: 'Token Autopsy on Solana: risk score + historical analog. Data by @coingecko API',
  },
  id: {
    connect: 'Connect Wallet', disconnect: 'Putuskan', pickWallet: 'Pilih wallet',
    noWallet: 'Tidak ada wallet Solana terdeteksi di browser ini.', install: 'Install', openIn: 'Buka halaman ini di',
    mobileHint: 'Pakai HP? Buka situs ini dari browser di dalam aplikasi wallet:', connected: 'Wallet terhubung',
    rejected: 'Permintaan ditolak di wallet.', serverErr: 'Server error. Coba lagi sebentar.',
    noSol: 'Wallet Anda butuh sedikit SOL (~0.000005) untuk bayar biaya jaringan.',
    preparing: 'Menyiapkan transaksi…', approve: 'Setujui transaksi di wallet Anda…', done: '✅ Selesai:',
    badAction: 'Link Blink tidak valid. Hanya action Token Autopsy yang bisa dibuka di sini.',
    loadFail: 'Gagal memuat action', required: 'Mohon isi', share: 'Bagikan Blink ini',
    copy: 'Salin', copied: 'Tersalin', shareX: 'Bagikan ke X', back: '← Laporan lengkap', home: '← Token Autopsy',
    shareNote: 'Link pertama membuka Blink ini di browser mana pun. Link kedua adalah URL Solana Action mentah untuk wallet/aplikasi yang mendukung Blink.',
    tweet: 'Token Autopsy di Solana: skor risiko + analog historis. Data by @coingecko API',
  },
};
const params = new URLSearchParams(location.search);
let lang = params.get('lang') || localStorage.getItem('lang') || 'en';
if (!I18N[lang]) lang = 'en';
const T = (k) => I18N[lang][k] ?? I18N.en[k] ?? k;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
// Links and images from data: https only (or this site's own origin / a same-site path). Anything else (javascript:, data:, http: elsewhere) is dropped.
const safeUrl = (u) => {
  if (typeof u !== 'string' || !u) return '';
  if (/^\/(?!\/)/.test(u)) return u;
  try { const x = new URL(u); return x.protocol === 'https:' || x.origin === location.origin ? x.href : ''; } catch { return ''; }
};
const short = (a) => `${String(a).slice(0, 4)}…${String(a).slice(-4)}`;
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58encode(bytes) {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) + BigInt(b);
  let s = '';
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b === 0) s = '1' + s; else break; }
  return s;
}
const b64ToBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
async function safeJson(r) { const t = await r.text(); try { return JSON.parse(t); } catch { return { error: T('serverErr') }; } }
let toastTimer;
function toast(msg, bad = false) {
  const el = $('toast');
  el.textContent = msg;
  el.className = `toast${bad ? ' bad' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 5000);
}
const errMsg = (e) => {
  const m = String(e?.message || e || '');
  if (/reject|denied|cancel|declined/i.test(m) || e?.code === 4001) return T('rejected');
  if (/AccountNotFound|insufficient|prior credit/i.test(m)) return T('noSol');
  return m || T('serverErr');
};

// ============================================================ resolve the action URL (same-origin only)
function resolveActionUrl() {
  let raw = params.get('action');
  if (raw) {
    raw = decodeURIComponent(raw).replace(/^solana-action:/, '');
  } else {
    const u = new URL('/api/actions/autopsy', location.origin);
    if (params.get('address')) u.searchParams.set('address', params.get('address'));
    raw = u.href;
  }
  let u;
  try { u = new URL(raw, location.origin); } catch { return null; }
  if (u.origin !== location.origin || !u.pathname.startsWith('/api/actions/')) return null;
  u.searchParams.set('lang', lang);
  return u;
}

// ============================================================ render
let action = null;
let actionUrl = null;

async function load() {
  $('blinkLoading').classList.remove('hidden');
  $('blink').classList.add('hidden');
  $('blinkError').classList.add('hidden');
  actionUrl = resolveActionUrl();
  if (!actionUrl) return fail(T('badAction'));
  try {
    const r = await fetch(actionUrl, { headers: { accept: 'application/json' } });
    const j = await safeJson(r);
    if (!r.ok || j.type !== 'action') throw new Error(j.message || j.error || `${T('loadFail')} (${r.status})`);
    action = j;
    render();
  } catch (e) {
    fail(`${T('loadFail')}: ${e.message}`);
  } finally {
    $('blinkLoading').classList.add('hidden');
  }
}

function fail(msg) {
  $('blinkLoading').classList.add('hidden');
  $('blinkError').textContent = `❌ ${msg}`;
  $('blinkError').classList.remove('hidden');
}

function render() {
  $('blink').classList.remove('hidden');
  $('blinkHost').textContent = location.host;
  $('blinkIcon').src = safeUrl(action.icon) || '/api/card';
  // title with the risk number counting up from 0 (e.g. "🔴 TRUMP: risk 52/100 (HIGH)"); the text is complete at once
  const tm = String(action.title || '').match(/^(.*?)(\d+)(\/100.*)$/s);
  if (tm) {
    const num = document.createElement('span');
    num.className = 'num';
    $('blinkTitle').replaceChildren(document.createTextNode(tm[1]), num, document.createTextNode(tm[3]));
    $('blinkTitle').setAttribute('aria-label', action.title);
    Motion.countUp(num, Number(tm[2]), 600);
  } else $('blinkTitle').textContent = action.title;
  $('blinkDesc').textContent = action.description;
  $('blinkMsg').textContent = action.error?.message || '';

  const list = action.links?.actions?.length
    ? action.links.actions
    : [{ type: 'transaction', label: action.label, href: actionUrl.href }];
  // A parameter shared by several actions (e.g. the risk confirmation on every swap button) is rendered once.
  const seen = new Set();
  const paramHtml = (p) => {
    if (seen.has(p.name)) return '';
    seen.add(p.name);
    const name = esc(p.name);
    if (p.type === 'checkbox' || p.type === 'radio') {
      return (p.options || []).map((o) => `<label class="blink-check"><input type="${p.type}" class="blink-input" data-name="${name}" name="${name}" value="${esc(o.value)}" /> <span>${esc(o.label)}</span></label>`).join('');
    }
    if (p.type === 'select') {
      return `<select class="blink-input" data-name="${name}"><option value="">${esc(p.label || p.name)}</option>${(p.options || []).map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select>`;
    }
    const type = ['number', 'email', 'url', 'date', 'datetime-local'].includes(p.type) ? p.type : 'text';
    const extra = type === 'number' ? ` step="any"${p.min !== undefined ? ` min="${esc(p.min)}"` : ''}${p.max !== undefined ? ` max="${esc(p.max)}"` : ''}` : '';
    return `<input type="${type}" class="blink-input" data-name="${name}" placeholder="${esc(p.label || p.name)}${p.required ? ' *' : ''}" autocomplete="off" spellcheck="false"${extra} />`;
  };
  $('blinkActions').innerHTML = list.map((a, i) => {
    if (a.type === 'external-link') {
      const href = safeUrl(new URL(a.href, actionUrl).href);
      return href ? `<a class="btn ghost blink-btn" href="${esc(href)}" target="_blank" rel="noopener">${esc(a.label)} ↗</a>` : '';
    }
    const inputs = (a.parameters || []).map(paramHtml).join('');
    return `<div class="blink-act">${inputs}<button class="btn primary blink-btn" data-act="${i}" ${action.disabled ? 'disabled' : ''}>${esc(a.label)}</button></div>`;
  }).join('');
  // Historical analog: shown BELOW the action buttons, in neutral wording, so it isn't read as a buy signal.
  const an = action.analogNote;
  $('blinkAnalog').classList.toggle('hidden', !an);
  $('blinkAnalog').innerHTML = an
    ? `<div><span class="muted">${esc(an.label)}:</span> ${esc(an.text)}</div>${an.detail ? `<div class="muted small">${esc(an.detail)}</div>` : ''}<div class="muted small">${esc(an.disclaimer)}</div>`
    : '';
  $('blinkActions').onclick = (e) => {
    const b = e.target.closest('button[data-act]');
    if (b) execute(list[Number(b.dataset.act)], b);
  };
  renderShare();
  // sections appear in order: header, icon, title, text, buttons, analog note, share card (40 ms apart)
  Motion.enter(['.blink-src', '#blinkIcon', '#blinkTitle', '#blinkDesc', '#blinkActions', '#blinkAnalog', '#shareBox'].map((q) => document.querySelector(q)));
}

function renderShare() {
  const page = new URL('/blink', location.origin);
  const addr = actionUrl.searchParams.get('address');
  if (addr) page.searchParams.set('address', addr);
  page.searchParams.set('lang', lang);
  const raw = `solana-action:${actionUrl.href}`;
  $('shareBox').classList.remove('hidden');
  $('shareTitle').textContent = T('share');
  $('shareUrl').value = page.href;
  $('actionUrl').value = raw;
  $('shareCopy').textContent = T('copy');
  $('actionCopy').textContent = T('copy');
  $('shareCopy').onclick = () => copy(page.href, $('shareCopy'));
  $('actionCopy').onclick = () => copy(raw, $('actionCopy'));
  $('shareX').textContent = T('shareX');
  $('shareX').href = `https://x.com/intent/tweet?text=${encodeURIComponent(`${action.title}\n\n${T('tweet')}`)}&url=${encodeURIComponent(page.href)}`;
  $('backBtn').textContent = addr ? T('back') : T('home');
  $('backBtn').href = addr ? `/?address=${encodeURIComponent(addr)}&lang=${lang}` : `/?lang=${lang}`;
  $('shareNote').textContent = T('shareNote');
}

function copy(text, btn) {
  navigator.clipboard.writeText(text);
  btn.textContent = T('copied');
  setTimeout(() => (btn.textContent = T('copy')), 1500);
}

// ============================================================ execute (POST -> sign -> send)
async function execute(a, btn) {
  let href = a.href;
  for (const p of a.parameters || []) {
    const els = [...document.querySelectorAll(`.blink-input[data-name="${CSS.escape(p.name)}"]`)];
    const el = els[0];
    const v = (p.type === 'checkbox' || p.type === 'radio')
      ? els.filter((e) => e.checked).map((e) => e.value).join(',')
      : (el?.value.trim() || '');
    if (p.required && !v) { $('blinkMsg').textContent = `❌ ${T('required')}: ${p.label || p.name}`; el?.focus(); return; }
    href = href.split(`{${p.name}}`).join(encodeURIComponent(v));
  }
  const target = new URL(href, actionUrl);
  if (target.origin !== location.origin || !target.pathname.startsWith('/api/actions/')) { $('blinkMsg').textContent = `❌ ${T('badAction')}`; return; }

  btn.disabled = true;
  try {
    if (!session) { await openPicker(); if (!session) return; }
    $('blinkMsg').textContent = T('preparing');
    const r = await fetch(target, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account: session.address }) });
    const j = await safeJson(r);
    if (!r.ok) throw new Error(j.message || j.error || T('serverErr'));
    if (j.type === 'external-link' && safeUrl(j.externalLink)) { window.open(safeUrl(j.externalLink), '_blank', 'noopener'); return; }
    if (!j.transaction) throw new Error(j.message || T('serverErr'));
    $('blinkMsg').textContent = T('approve');
    const sig = await signAndSend(j.transaction);
    $('blinkMsg').innerHTML = `${T('done')} <a target="_blank" rel="noopener" href="https://solscan.io/tx/${encodeURIComponent(sig)}">${esc(short(String(sig)))}</a>${j.message ? ` — ${esc(j.message)}` : ''}`;
    // If the user filled a mint address in the generic Blink, switch to that token's Blink.
    const filled = target.searchParams.get('address');
    if (filled && !actionUrl.searchParams.get('address')) {
      const u = new URL(location.href); u.searchParams.set('address', filled); history.replaceState(null, '', u);
    }
  } catch (e) {
    $('blinkMsg').textContent = `❌ ${errMsg(e)}`;
  } finally {
    btn.disabled = false;
  }
}

// ============================================================ wallets (Wallet Standard + legacy injected fallback)
const CHAIN = 'solana:mainnet';
const wallets = new Map();
let session = null;

function registerStandard(...list) {
  for (const w of list) {
    const isSol = (w.chains || []).some((c) => String(c).startsWith('solana:'));
    if (!isSol || !w.features?.['standard:connect']) continue;
    wallets.set(w.name, { name: w.name, icon: w.icon, kind: 'standard', w });
  }
  return () => {};
}
window.addEventListener('wallet-standard:register-wallet', (e) => { try { e.detail({ register: registerStandard }); } catch {} });
try { window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: { register: registerStandard } })); } catch {}

function legacyWallets() {
  const out = [];
  const add = (name, p) => { if (p && !wallets.has(name)) out.push({ name, icon: null, kind: 'legacy', w: p }); };
  add('Phantom', window.phantom?.solana);
  add('Solflare', window.solflare);
  add('Backpack', window.backpack?.solana || window.backpack);
  if (!out.length && window.solana && !wallets.size) add('Solana wallet', window.solana);
  return out;
}

let pickerResolve = null;
function openPicker() {
  const list = [...wallets.values(), ...legacyWallets()];
  const here = encodeURIComponent(location.href);
  const ref = encodeURIComponent(location.origin);
  $('pickTitle').textContent = T('pickWallet');
  $('walletList').innerHTML = list.length
    ? list.map((x, i) => `<button class="wallet-item" data-i="${i}">${x.icon ? `<img src="${esc(x.icon)}" alt="">` : '<span class="wicon">👛</span>'}<span>${esc(x.name)}</span></button>`).join('')
    : `<p class="muted">${T('noWallet')}</p>
       <div class="wallet-install">
         <a class="btn ghost" target="_blank" rel="noopener" href="https://phantom.com/download">${T('install')} Phantom</a>
         <a class="btn ghost" target="_blank" rel="noopener" href="https://solflare.com/download">${T('install')} Solflare</a>
         <a class="btn ghost" target="_blank" rel="noopener" href="https://backpack.app/download">${T('install')} Backpack</a>
       </div>
       <p class="muted small">${T('mobileHint')}</p>
       <div class="wallet-install">
         <a class="btn ghost" href="https://phantom.app/ul/browse/${here}?ref=${ref}">${T('openIn')} Phantom</a>
         <a class="btn ghost" href="https://solflare.com/ul/v1/browse/${here}?ref=${ref}">${T('openIn')} Solflare</a>
       </div>`;
  $('walletList').onclick = async (e) => {
    const b = e.target.closest('.wallet-item');
    if (!b) return;
    $('walletModal').classList.add('hidden');
    try { await connectWith(list[Number(b.dataset.i)]); } catch (err) { toast(`❌ ${errMsg(err)}`, true); closePicker(); }
  };
  $('walletModal').classList.remove('hidden');
  return new Promise((resolve) => { pickerResolve = resolve; });
}
function closePicker() { $('walletModal').classList.add('hidden'); if (pickerResolve) { pickerResolve(session); pickerResolve = null; } }
$('modalClose').onclick = closePicker;
$('walletModal').onclick = (e) => { if (e.target.id === 'walletModal') closePicker(); };

async function connectWith(x) {
  if (x.kind === 'standard') {
    const res = await x.w.features['standard:connect'].connect();
    const account = (res?.accounts || x.w.accounts || [])[0];
    if (!account) throw new Error('No account returned by wallet');
    session = { name: x.name, kind: 'standard', address: account.address, account, w: x.w };
  } else {
    const r = await x.w.connect();
    const pk = r?.publicKey || x.w.publicKey;
    if (!pk) throw new Error('No public key returned by wallet');
    session = { name: x.name, kind: 'legacy', address: pk.toString(), w: x.w };
  }
  if (pickerResolve) { pickerResolve(session); pickerResolve = null; }
  updateWalletBtn();
  toast(`🟢 ${T('connected')}: ${short(session.address)}`);
  return session;
}
async function disconnect() {
  try {
    if (session?.kind === 'standard') await session.w.features['standard:disconnect']?.disconnect();
    else await session?.w?.disconnect?.();
  } catch {}
  session = null;
  updateWalletBtn();
}
function updateWalletBtn() {
  $('connectBtn').textContent = session ? `🟢 ${short(session.address)} · ${T('disconnect')}` : T('connect');
}
$('connectBtn').onclick = () => (session ? disconnect() : openPicker());

let web3Loading;
function loadWeb3() {
  if (window.solanaWeb3) return Promise.resolve(window.solanaWeb3);
  web3Loading ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/@solana/web3.js@1.98.0/lib/index.iife.min.js';
    s.onload = () => ok(window.solanaWeb3);
    s.onerror = () => no(new Error('Failed to load @solana/web3.js'));
    document.head.appendChild(s);
  });
  return web3Loading;
}
async function signAndSend(txB64) {
  const bytes = b64ToBytes(txB64);
  if (session.kind === 'standard') {
    const f = session.w.features;
    if (f['solana:signAndSendTransaction']) {
      const [out] = await f['solana:signAndSendTransaction'].signAndSendTransaction({ account: session.account, chain: CHAIN, transaction: bytes });
      return b58encode(out.signature);
    }
    if (f['solana:signTransaction']) {
      const [out] = await f['solana:signTransaction'].signTransaction({ account: session.account, chain: CHAIN, transaction: bytes });
      return relay(out.signedTransaction);
    }
    throw new Error('Wallet does not support signing Solana transactions');
  }
  const web3 = await loadWeb3();
  const tx = web3.VersionedTransaction.deserialize(bytes);
  if (session.w.signAndSendTransaction) {
    const out = await session.w.signAndSendTransaction(tx);
    return typeof out === 'string' ? out : out?.signature;
  }
  const signed = await session.w.signTransaction(tx);
  return relay(signed.serialize());
}
async function relay(signedBytes) {
  let bin = '';
  for (const b of signedBytes) bin += String.fromCharCode(b);
  const r = await fetch('/api/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ transaction: btoa(bin) }) });
  const j = await safeJson(r);
  if (!r.ok) throw new Error(j.code === 'no_sol' ? T('noSol') : j.error || T('serverErr'));
  return j.signature;
}

// ============================================================ language + boot
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('.lang button').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
  updateWalletBtn();
}
document.querySelectorAll('.lang button').forEach((b) => {
  b.onclick = () => {
    if (b.dataset.lang === lang) return;
    lang = b.dataset.lang;
    localStorage.setItem('lang', lang);
    const u = new URL(location.href); u.searchParams.set('lang', lang); history.replaceState(null, '', u);
    applyLang();
    load();
  };
});
applyLang();
load();
