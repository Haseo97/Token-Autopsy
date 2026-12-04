// ============================================================ i18n
const I18N = {
  en: {
    connect: 'Connect Wallet', disconnect: 'Disconnect', heroTitle: 'Dissect any Solana token in 3 seconds.',
    heroSub: 'Paste a mint address → get a <b>risk score</b>, <b>“this looks like token X that pumped/rugged because of Y”</b>, holder concentration, liquidity & GT Score — in plain language.',
    placeholder: 'Paste a Solana token mint address…', analyze: 'Autopsy',
    loading: 'Fetching CoinGecko data & reading the mint account on Solana…',
    attest: '⛓️ Record autopsy on-chain', blink: '⚡ Open as Blink', copy: '🔗 Copy link', copied: '✅ Copied',
    gaugeNote: 'Risk score (higher = more dangerous)', analogTitle: '🧬 Historical analog — “this token looks like…”',
    findings: '⚠️ Findings', holderTitle: '👥 Holder concentration', marketTitle: '💧 Liquidity & market', onchainTitle: '⛓️ On-chain (Solana RPC)',
    programNote: 'Tag <span class="tag prog">program</span> = off-curve/PDA or program-owned address (AMM pool, vault, locker), checked directly on Solana RPC and separated from regular wallets. Only labelled LPs are excluded from concentration.',
    historyTitle: '📜 Your on-chain autopsies', howTitle: 'How it works',
    howList: '<li><b>CoinGecko API (core):</b> GeckoTerminal on-chain endpoints — token info & GT Score, holder distribution & top holders, pools/liquidity/volume, plus price & drawdown from ATH for every analog token.</li><li><b>Solana on-chain:</b> reads the mint account directly (mint/freeze authority, Token-2022 extensions like permanent delegate, transfer hook & transfer fee) + classifies top holders (wallet vs PDA/program).</li><li><b>Historical analog:</b> token features (concentration, liquidity ratio, authorities, age, GT Score, holders, momentum) are matched against a library of real cases (LIBRA, HAWK, MELANIA, TRUMP, BONK, WIF, …) using weighted distance.</li><li><b>Solana Action / Blink:</b> every result can be shared as a Blink and recorded permanently on Solana via the Memo program (an attestation signed by your wallet).</li>',
    disclaimer: 'Not financial advice. Analog profiles are approximate early-stage conditions based on public reporting.',
    similarity: 'similarity', same: 'In common:', diff: 'Differences:', now: 'Now', fromAth: 'from ATH', chart: 'chart', archetypeNow: 'Composite pattern from many real cases.',
    totalHolders: 'Total holders', top10All: 'Top 10 (all addresses)', top10ExLP: 'Top 10 excl. LP', top10Wallet: 'Top 10: regular wallets (on-chain)', top10Prog: 'Top 10: PDA/program non-LP', devHold: 'Developer holding', lpPool: 'LP pool (CoinGecko label)', noHolders: 'Top holder list not available.', rest: 'Rest',
    price: 'Price', mcap: 'Market cap', liq: 'Liquidity (all pools)', liqMcap: 'Liquidity / mcap', vol: '24h volume', chg: '24h price', age: 'Oldest pool age', bs: 'Buys / sells 24h', ath: 'ATH (CoinGecko)', fromAthL: 'From ATH',
    honeypot: 'Honeypot', verified: '✅ GT verified', program: 'Program', slot: 'Slot read', mintAuth: 'Mint authority', freezeAuth: 'Freeze authority', exts: 'Extensions', supply: 'Supply', cantRead: 'Could not read the mint account',
    preparing: 'Preparing Memo transaction…', approve: 'Approve the transaction in your wallet…', recorded: '✅ Recorded on-chain:', noHistory: 'No on-chain autopsies from this wallet yet.',
    pickWallet: 'Select a wallet', noWallet: 'No Solana wallet detected in this browser.', install: 'Install', openIn: 'Open this page in', mobileHint: 'On mobile? Open the site inside your wallet app browser:',
    connected: 'Wallet connected', rejected: 'Request was rejected in the wallet.', serverErr: 'Server error. Please try again in a moment.', invalid: 'Invalid Solana mint address.', notFound: 'Token not found on CoinGecko (GeckoTerminal) for Solana.',
    srcSolana: 'Solana RPC', srcCG: 'CoinGecko', srcBoth: 'CoinGecko + Solana', known: 'Documented case',
    noSol: 'Your wallet needs a little SOL (~0.000005) to pay the network fee.',
    launchLine: 'Launch', thisToken: 'this token', launchVenue: 'Launch venue',
  },
  id: {
    connect: 'Connect Wallet', disconnect: 'Putuskan', heroTitle: 'Bedah token Solana dalam 3 detik.',
    heroSub: 'Tempel mint address → dapat <b>skor risiko</b>, <b>“ini mirip token X yang dulu pump/rug karena Y”</b>, konsentrasi holder, likuiditas & GT Score — dalam bahasa manusia.',
    placeholder: 'Paste mint address token Solana…', analyze: 'Autopsi',
    loading: 'Mengambil data CoinGecko & membaca mint account di Solana…',
    attest: '⛓️ Simpan autopsi on-chain', blink: '⚡ Buka sebagai Blink', copy: '🔗 Salin link', copied: '✅ Tersalin',
    gaugeNote: 'Skor risiko (makin tinggi makin bahaya)', analogTitle: '🧬 Analog historis — “token ini mirip…”',
    findings: '⚠️ Temuan', holderTitle: '👥 Konsentrasi holder', marketTitle: '💧 Likuiditas & pasar', onchainTitle: '⛓️ On-chain (Solana RPC)',
    programNote: 'Tag <span class="tag prog">program</span> = alamat off-curve/PDA atau dimiliki program (pool AMM, vault, locker), dicek langsung ke Solana RPC dan dipisahkan dari wallet biasa. Hanya LP berlabel yang dikeluarkan dari hitungan konsentrasi.',
    historyTitle: '📜 Autopsi on-chain milik wallet Anda', howTitle: 'Cara kerja',
    howList: '<li><b>CoinGecko API (core):</b> GeckoTerminal on-chain endpoints — token info & GT Score, distribusi holder & top holders, pools/likuiditas/volume, serta harga & drawdown dari ATH untuk token analog.</li><li><b>Solana on-chain:</b> baca mint account langsung (mint/freeze authority, Token-2022 extension seperti permanent delegate, transfer hook & transfer fee) + klasifikasi top holder (wallet vs PDA/program).</li><li><b>Historical analog:</b> fitur token (konsentrasi, rasio likuiditas, authority, umur, GT Score, holder, momentum) dicocokkan dengan pustaka kasus nyata (LIBRA, HAWK, MELANIA, TRUMP, BONK, WIF, …) memakai jarak berbobot.</li><li><b>Solana Action / Blink:</b> tiap hasil bisa dibagikan sebagai Blink dan dicatat permanen ke Solana lewat Memo program (attestation dari wallet Anda).</li>',
    disclaimer: 'Bukan nasihat keuangan. Profil analog adalah perkiraan kondisi awal berdasarkan laporan publik.',
    similarity: 'kemiripan', same: 'Kesamaan:', diff: 'Perbedaan:', now: 'Sekarang', fromAth: 'dari ATH', chart: 'chart', archetypeNow: 'Pola gabungan dari banyak kasus nyata.',
    totalHolders: 'Total holder', top10All: 'Top 10 (semua alamat)', top10ExLP: 'Top 10 di luar LP', top10Wallet: 'Top 10: wallet biasa (cek on-chain)', top10Prog: 'Top 10: PDA/program non-LP', devHold: 'Developer holding', lpPool: 'LP pool (label CoinGecko)', noHolders: 'Daftar top holder tidak tersedia.', rest: 'Sisanya',
    price: 'Harga', mcap: 'Market cap', liq: 'Likuiditas (total pool)', liqMcap: 'Likuiditas / mcap', vol: 'Volume 24j', chg: 'Harga 24j', age: 'Umur pool tertua', bs: 'Beli / jual 24j', ath: 'ATH (CoinGecko)', fromAthL: 'Dari ATH',
    honeypot: 'Honeypot', verified: '✅ GT verified', program: 'Program', slot: 'Slot dibaca', mintAuth: 'Mint authority', freezeAuth: 'Freeze authority', exts: 'Extensions', supply: 'Supply', cantRead: 'Tidak bisa membaca mint account',
    preparing: 'Menyiapkan transaksi Memo…', approve: 'Setujui transaksi di wallet Anda…', recorded: '✅ Tercatat on-chain:', noHistory: 'Belum ada autopsi on-chain dari wallet ini.',
    pickWallet: 'Pilih wallet', noWallet: 'Tidak ada wallet Solana terdeteksi di browser ini.', install: 'Install', openIn: 'Buka halaman ini di', mobileHint: 'Pakai HP? Buka situs ini dari browser di dalam aplikasi wallet:',
    connected: 'Wallet terhubung', rejected: 'Permintaan ditolak di wallet.', serverErr: 'Server error. Coba lagi sebentar.', invalid: 'Alamat mint Solana tidak valid.', notFound: 'Token tidak ditemukan di CoinGecko (GeckoTerminal) untuk Solana.',
    srcSolana: 'Solana RPC', srcCG: 'CoinGecko', srcBoth: 'CoinGecko + Solana', known: 'Kasus terdokumentasi',
    noSol: 'Wallet Anda butuh sedikit SOL (~0.000005) untuk bayar biaya jaringan.',
    launchLine: 'Launch', thisToken: 'token ini', launchVenue: 'Cara launch',
  },
};
const params = new URLSearchParams(location.search);
let lang = params.get('lang') || localStorage.getItem('lang') || 'en';
if (!I18N[lang]) lang = 'en';
const T = (k) => I18N[lang][k] ?? I18N.en[k] ?? k;

function applyI18n() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = T(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = T(el.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = T(el.dataset.i18nPh); });
  document.querySelectorAll('.lang button').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
  updateWalletBtn();
}

// ============================================================ helpers
const $ = (id) => document.getElementById(id);
const EXAMPLES = [
  ['LIBRA (rug)', 'Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU'],
  ['HAWK (rug)', 'HAWKThXRcNL9ZGZKqgUXLm4W8tnRZ7U6MVdEepSutj34'],
  ['BONK', 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'],
  ['WIF', 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'],
  ['TRUMP', '6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN'],
  ['Fartcoin', '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump'],
];
const LEVEL_COLOR = { LOW: '#22c55e', MEDIUM: '#eab308', HIGH: '#f97316', CRITICAL: '#ef4444' };
const SEV_ICON = { critical: '⛔', high: '🔴', medium: '🟠', low: '🟡', good: '🟢' };
const usd = (v) => {
  if (v === null || v === undefined) return 'n/a';
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  if (a >= 1) return `$${v.toFixed(2)}`;
  return `$${Number(v).toPrecision(3)}`;
};
const pct = (v, d = 1) => (v === null || v === undefined ? 'n/a' : `${Number(v).toFixed(d)}%`);
const short = (a) => `${String(a).slice(0, 4)}…${String(a).slice(-4)}`;
const esc = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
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
async function safeJson(r) {
  const t = await r.text();
  try { return JSON.parse(t); } catch { return { error: T('serverErr') }; }
}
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

// ============================================================ autopsy
let current = null;
$('chips').innerHTML = EXAMPLES.map(([l, a]) => `<button class="chip" data-a="${a}">${l}</button>`).join('');
$('chips').onclick = (e) => { const a = e.target.dataset.a; if (a) { $('addr').value = a; run(a); } };
$('form').onsubmit = (e) => { e.preventDefault(); const a = $('addr').value.trim(); if (a) run(a); };

async function run(address) {
  const u = new URL(location.href);
  u.searchParams.set('address', address);
  u.searchParams.set('lang', lang);
  history.replaceState(null, '', u);
  ['result', 'error'].forEach((x) => $(x).classList.add('hidden'));
  $('loading').classList.remove('hidden');
  try {
    const r = await fetch(`/api/autopsy?address=${encodeURIComponent(address)}&lang=${lang}`);
    const j = await safeJson(r);
    if (!r.ok) throw new Error(j.code === 'invalid_address' ? T('invalid') : r.status === 404 ? T('notFound') : j.error || T('serverErr'));
    current = j;
    render(j);
  } catch (e) {
    $('error').textContent = `❌ ${e.message}`;
    $('error').classList.remove('hidden');
  } finally {
    $('loading').classList.add('hidden');
  }
}

function render(r) {
  $('result').classList.remove('hidden');
  $('tImg').src = r.token.image || '/api/card';
  $('tName').textContent = `${r.token.name || '?'} (${r.token.symbol || '?'})`;
  $('tAddr').textContent = r.address;
  $('summary').textContent = r.summary;
  $('attestMsg').textContent = '';
  $('knownCase').innerHTML = r.knownCase ? `<span class="badge ${r.knownCase.outcomeLabel.tone}">${esc(r.knownCase.outcomeLabel.id)}</span> <b>${T('known')} (${esc(r.knownCase.date)}):</b> ${esc(r.knownCase.reason)}` : '';
  $('knownCase').classList.toggle('hidden', !r.knownCase);
  $('knownCase').dataset.tone = r.knownCase?.outcomeLabel?.tone || '';
  $('blinkBtn').href = `/blink?address=${encodeURIComponent(r.address)}&lang=${lang}`;

  const c = LEVEL_COLOR[r.risk.levelKey];
  const arc = $('gArc');
  arc.style.stroke = c;
  arc.style.strokeDashoffset = 251.3 * (1 - r.risk.value / 100);
  $('score').textContent = r.risk.value;
  $('level').textContent = r.risk.level;
  $('level').style.color = c;

  $('analogs').innerHTML = r.analogs.map((a) => {
    const now = a.now;
    const nowTxt = now
      ? `${T('now')}: <b>${usd(now.priceUsd)}</b>${now.mcap ? ` · mcap <b>${usd(now.mcap)}</b>` : ''}${now.fromAth !== undefined && now.fromAth !== null ? ` · <b style="color:${now.fromAth < -50 ? '#ff8a9b' : '#6ee7a0'}">${now.fromAth.toFixed(1)}%</b> ${T('fromAth')}` : ''}`
      : a.archetype ? T('archetypeNow') : '';
    return `<div class="card analog">
      <div style="display:flex;justify-content:space-between;align-items:start">
        <div><div class="sim">${a.similarity}%</div><div class="muted small">${T('similarity')}</div></div>
        <span class="badge ${a.outcomeLabel.tone}">${esc(a.outcomeLabel.id)}</span>
      </div>
      <h4>${a.archetype ? '🧩 ' + esc(a.name) : `${esc(a.symbol)} <span class="muted small">· ${esc(a.date)}</span>`}</h4>
      <b style="font-size:13px">${esc(a.headline)}</b>
      <p>${esc(a.reason)}</p>
      ${a.traits.same.length ? `<div class="small muted">${T('same')}</div><ul>${a.traits.same.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${a.traits.diff.length ? `<div class="small muted">${T('diff')}</div><ul>${a.traits.diff.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <div class="lesson">💡 ${esc(a.lesson)}</div>
      ${a.launchLabel && a.launch !== 'any' ? `<div class="scale">🚀 ${T('launchLine')}: ${esc(a.symbol)} — ${esc(a.launchLabel)} · ${T('thisToken')} — ${esc(r.launch?.label || '?')}</div>` : ''}
      ${a.scale ? `<div class="scale">📏 ${esc(a.scale.text)}</div>` : ''}
      ${nowTxt ? `<div class="now">${nowTxt}${a.address ? ` · <a href="https://www.geckoterminal.com/solana/tokens/${a.address}" target="_blank">${T('chart')}</a>` : ''}</div>` : ''}
    </div>`;
  }).join('');

  const SRC = { solana: T('srcSolana'), coingecko: T('srcCG') };
  $('factors').innerHTML = r.risk.factors.map((f) => `<li><div>${SEV_ICON[f.severity] || '•'}</div>
    <div><b>${esc(f.title)}<span class="src">${SRC[f.source] || T('srcBoth')}</span></b><span>${esc(f.human)}</span></div>
    <div class="pts">${f.points > 0 ? '+' : ''}${f.points}</div></li>`).join('');

  const d = r.holders.distribution || {};
  const segs = [['top_10', 'Top 10', '#ef4444'], ['11_20', '11–20', '#f97316'], ['21_40', '21–40', '#eab308'], ['rest', T('rest'), '#22c55e']];
  $('distBar').innerHTML = segs.map(([k, , col]) => `<div style="width:${Number(d[k] || 0)}%;background:${col}"></div>`).join('');
  $('distLegend').innerHTML = segs.map(([k, l, col]) => `<span><i style="background:${col}"></i>${l}: ${pct(Number(d[k]))}</span>`).join('');
  $('holderStats').innerHTML = `
    <div>${T('totalHolders')}<b>${r.holders.count?.toLocaleString('en-US') ?? 'n/a'}</b></div>
    <div>${T('top10All')}<b>${pct(r.holders.top10)}</b></div>
    <div>${T('top10ExLP')}<b>${pct(r.holders.top10ExLP)}</b></div>
    <div>${T('top10Wallet')}<b>${pct(r.holders.walletPct)}</b></div>
    <div>${T('top10Prog')}<b>${pct(r.holders.programPct)}</b></div>
    <div>${T('devHold')}<b>${pct(r.holders.devPct)}</b></div>
    <div>${T('lpPool')}<b>${pct(r.holders.lpPct)}</b></div>`;
  $('holdersTbl').innerHTML = r.holders.top.length
    ? r.holders.top.map((h) => `<tr><td>#${h.rank}</td><td><a href="https://solscan.io/account/${h.address}" target="_blank"><code>${short(h.address)}</code></a> ${h.label ? `<span class="tag">${esc(h.label)}</span>` : ''} ${h.kind === 'program' ? '<span class="tag prog">program</span>' : ''}</td><td>${pct(h.pct, 2)}</td></tr>`).join('')
    : `<tr><td class="muted">${T('noHolders')}</td></tr>`;

  const m = r.metrics;
  $('marketStats').innerHTML = `
    <div>${T('price')}<b>${usd(m.priceUsd)}</b></div>
    <div>${T('mcap')}<b>${usd(m.marketCapUsd)}</b></div>
    <div>${T('liq')}<b>${usd(m.liquidityUsd)}</b></div>
    <div>${T('liqMcap')}<b>${m.liqToMcap !== null ? pct(m.liqToMcap * 100, 2) : 'n/a'}</b></div>
    <div>${T('vol')}<b>${usd(m.volume24hUsd)}</b></div>
    <div>${T('chg')}<b style="color:${(m.change24h ?? 0) < 0 ? '#ff8a9b' : '#6ee7a0'}">${pct(m.change24h)}</b></div>
    <div>${T('age')}<b>${esc(m.ageText)}</b></div>
    <div>${T('bs')}<b>${m.tx24h.buys} / ${m.tx24h.sells}</b></div>
    ${r.ath?.usd ? `<div>${T('ath')}<b>${usd(r.ath.usd)}</b></div><div>${T('fromAthL')}<b style="color:${r.ath.fromAthPct < -50 ? '#ff8a9b' : '#6ee7a0'}">${pct(r.ath.fromAthPct)}</b></div>` : ''}`;

  const g = r.gt;
  $('gtBox').innerHTML = `<div class="gtbig">${g.score !== null ? g.score.toFixed(1) : 'n/a'}<span class="muted small"> /100 ${g.verified ? T('verified') : ''}</span></div>
    ${Object.entries(g.details || {}).map(([k, v]) => `<div class="gtrow"><span>${k}</span><div class="bar"><i style="width:${v}%"></i></div><span>${Math.round(v)}</span></div>`).join('')}
    <div class="muted small">${T('honeypot')}: ${esc(g.honeypot)}</div>`;

  const o = r.onchain || {};
  $('onchainBox').innerHTML = o.isMint ? `
    <div>${T('launchVenue')}<b>${esc(r.launch?.label || '—')}</b></div>
    <div>${T('program')}<b>${o.program}</b></div>
    <div>${T('slot')}<b>${o.slot?.toLocaleString('en-US') ?? '-'}</b></div>
    <div>${T('mintAuth')}<b style="color:${o.mintAuthority ? '#ff8a9b' : '#6ee7a0'}">${o.mintAuthority ? short(o.mintAuthority) : 'none ✓'}</b></div>
    <div>${T('freezeAuth')}<b style="color:${o.freezeAuthority ? '#ff8a9b' : '#6ee7a0'}">${o.freezeAuthority ? short(o.freezeAuthority) : 'none ✓'}</b></div>
    <div>${T('exts')}<b>${o.extensions?.length ? esc(o.extensions.join(', ')) : '—'}</b></div>
    <div>${T('supply')}<b>${(Number(o.supply) / 10 ** o.decimals).toLocaleString('en-US', { maximumFractionDigits: 0 })}</b></div>`
    : `<div class="muted">${T('cantRead')} (${esc(o.error || 'not a mint')}).</div>`;
}

// ============================================================ wallets (Wallet Standard + legacy injected fallback)
const CHAIN = 'solana:mainnet';
const wallets = new Map(); // name -> { name, icon, kind, w }
let session = null;       // { name, kind, address, account, w }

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

function openPicker() {
  const list = [...wallets.values(), ...legacyWallets()];
  const here = encodeURIComponent(location.href);
  const ref = encodeURIComponent(location.origin);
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
let pickerResolve = null;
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
  loadHistory();
  return session;
}

async function disconnect() {
  try {
    if (session?.kind === 'standard') await session.w.features['standard:disconnect']?.disconnect();
    else await session?.w?.disconnect?.();
  } catch {}
  session = null;
  updateWalletBtn();
  $('historySec').classList.add('hidden');
}

function updateWalletBtn() {
  const b = $('connectBtn');
  if (!b) return;
  b.textContent = session ? `🟢 ${short(session.address)} · ${T('disconnect')}` : T('connect');
}
$('connectBtn').onclick = () => (session ? disconnect() : openPicker());

let web3Loading;
function loadWeb3() {
  if (window.solanaWeb3) return Promise.resolve(window.solanaWeb3);
  web3Loading ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/@solana/web3.js@1.98.0/lib/index.iife.min.js';
    s.onload = () => ok(window.solanaWeb3);
    s.onerror = () => fail(new Error('Failed to load @solana/web3.js'));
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

$('attestBtn').onclick = async () => {
  if (!current) return;
  const btn = $('attestBtn');
  btn.disabled = true;
  try {
    if (!session) { await openPicker(); if (!session) return; }
    $('attestMsg').textContent = T('preparing');
    const r = await fetch(`/api/actions/autopsy?address=${current.address}&lang=${lang}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account: session.address }),
    });
    const j = await safeJson(r);
    if (!r.ok) throw new Error(j.message || j.error || T('serverErr'));
    $('attestMsg').textContent = T('approve');
    const sig = await signAndSend(j.transaction);
    $('attestMsg').innerHTML = `${T('recorded')} <a target="_blank" href="https://solscan.io/tx/${sig}">${short(String(sig))}</a> — memo: <code>${esc(j.memo)}</code>`;
    setTimeout(loadHistory, 4000);
  } catch (e) {
    $('attestMsg').textContent = `❌ ${errMsg(e)}`;
  } finally {
    btn.disabled = false;
  }
};

async function loadHistory() {
  if (!session) return;
  const r = await fetch(`/api/history?wallet=${session.address}`).then(safeJson).catch(() => null);
  if (!r?.items) return;
  $('historySec').classList.remove('hidden');
  $('history').innerHTML = r.items.length
    ? r.items.map((i) => `<li><a target="_blank" href="https://solscan.io/tx/${i.signature}">${i.time?.slice(0, 16).replace('T', ' ') ?? ''}</a> — <code>${esc(i.memo)}</code></li>`).join('')
    : `<li class="muted">${T('noHistory')}</li>`;
}

$('copyBtn').onclick = () => { navigator.clipboard.writeText(location.href); $('copyBtn').textContent = T('copied'); setTimeout(() => ($('copyBtn').textContent = T('copy')), 1500); };

// ============================================================ language switch + boot
document.querySelectorAll('.lang button').forEach((b) => {
  b.onclick = () => {
    if (b.dataset.lang === lang) return;
    lang = b.dataset.lang;
    localStorage.setItem('lang', lang);
    applyI18n();
    if (current) run(current.address);
    else { const u = new URL(location.href); u.searchParams.set('lang', lang); history.replaceState(null, '', u); }
  };
});
applyI18n();
const qa = params.get('address');
if (qa) { $('addr').value = qa; run(qa); }
