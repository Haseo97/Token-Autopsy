// ============================================================ i18n
let LIB_V = null; // library counts for the analog section header
let PEER = null; // stablecoin peer card shown (its header replaces the library count)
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
    demoBadge: 'SAMPLE DEMO', demoText: 'Auto-loaded sample autopsy for <b>{sym}</b> — paste any Solana mint above to scan your own token.',
    demoSnap: 'snapshot {date} · refreshing live…', demoLive: '● live data', demoSnapOnly: 'snapshot {date}',
    demoRug: 'High risk: TRUMP', demoSurv: 'Survivor: BONK', showFull: 'Show the full report (findings, holders, exit check, GT Score) ↓',
    libCount: 'Matched against {cases} real Solana cases + {arch} archetypes', cgPill: '🦎 Core data by CoinGecko API · 8 endpoints',
    flowMint: 'Mint address', flowMintSub: 'paste one or tap an example', flowOut: 'Risk score + historical analog', flowOutSub: 'in plain language, EN / ID', flowShareSub: 'share as a Blink or record on-chain',
    s1k: '1 · CoinGecko API', s1t: 'Market, holders & GT Score', s1p: 'Live pools and liquidity, holder distribution and history, the last 300 trades, GT Score, ATH drawdown and categories.',
    s2k: '2 · Solana mainnet RPC', s2t: 'On-chain truth', s2p: 'Reads the mint itself (authorities, Token-2022 traps) and sorts top holders into wallets, PDAs and known locker/vesting programs.',
    s3k: '3 · Jupiter Swap API', s3t: 'Round-trip exit check', s3p: 'Quotes buying $100 with USDC and selling it straight back, to catch honeypots and hidden exit costs.', s3fee: 'no platform fee',
    s4k: '4 · Autopsy & Blink', s4t: 'Score + historical analog', s4p: 'A 0–100 risk score with every point explained, and a match on {features} weighted features against {cases} sourced Solana cases + {arch} archetypes. Share it as a Blink or attest it with a Memo.',
    cmpOldK: 'Typical pre-swap check', cmpOld: '<li>⚠️ Raw flags only: “Mint: revoked · Top 10: 78% · Liq: $393K”</li><li>❓ Leaves you to guess what the numbers mean together</li><li>✖️ No historical context, no sell simulation</li>',
    cmpNewK: 'Token Autopsy', cmpNew1: '✅ A 0–100 verdict in plain language, with CoinGecko and Solana receipts for every point', cmpNew2: '🧬 Historical analog: <i>“{analog}”</i> — matched against {cases} real cases with verified sources', cmpNew3: '🚪 Exit check: a live Jupiter round-trip quote, plus a risk-gated swap in the Blink',
    analogLike: '{sim}% like {sym} ({date}) — {word}', analogGeneric: 'the closest real case, and why it played out',
    disclaimer: 'Not financial advice. Analogs are historical patterns, not buy or sell signals. Case facts come from cited public sources; case numbers are measured from CoinGecko and Solana.',
    similarity: 'similarity', same: 'In common:', diff: 'Differences:', now: 'Now', fromAth: 'from ATH', chart: 'chart', archetypeNow: 'Composite pattern from many real cases.',
    totalHolders: 'Total holders', top10All: 'Top 10 (all addresses)', top10ExLP: 'Top 10 excl. LP', top10Wallet: 'Top 10: regular wallets (on-chain)', top10Prog: 'Top 10: PDA/program non-LP', devHold: 'Developer holding', lpPool: 'LP pool (CoinGecko label)', noHolders: 'Top holder list not available.', unavail: 'unavailable', spHoldersUnavail: 'Top holder data unavailable, so top holder selling could not be checked.', rest: 'Rest',
    price: 'Price', mcap: 'Market cap', liq: 'Liquidity (all pools)', liqMcap: 'Liquidity / mcap', vol: '24h volume', chg: '24h price', age: 'Oldest pool age', bs: 'Buys / sells 24h', ath: 'ATH (CoinGecko)', fromAthL: 'From ATH',
    honeypot: 'Honeypot', verified: '✅ GT verified', program: 'Program', slot: 'Slot read', mintAuth: 'Mint authority', freezeAuth: 'Freeze authority', exts: 'Extensions', supply: 'Supply', cantRead: 'Could not read the mint account',
    preparing: 'Preparing Memo transaction…', approve: 'Approve the transaction in your wallet…', recorded: '✅ Recorded on-chain:', noHistory: 'No on-chain autopsies from this wallet yet.',
    pickWallet: 'Select a wallet', noWallet: 'No Solana wallet detected in this browser.', install: 'Install', openIn: 'Open this page in', mobileHint: 'On mobile? Open the site inside your wallet app browser:',
    connected: 'Wallet connected', rejected: 'Request was rejected in the wallet.', serverErr: 'Server error. Please try again in a moment.', invalid: 'Invalid Solana mint address.', notFound: 'Token not found on CoinGecko (GeckoTerminal) for Solana.',
    srcSolana: 'Solana RPC', srcCG: 'CoinGecko', srcBoth: 'CoinGecko + Solana', known: 'Documented case',
    noSol: 'Your wallet needs a little SOL (~0.000005) to pay the network fee.',
    launchLine: 'Launch', thisToken: 'this token', launchVenue: 'Launch venue', srcList: 'Sources', peerCount: 'Solana stablecoins with this exit pattern', peerLib: 'Compared with {n} Solana stablecoins on CoinGecko, Jupiter check {date}', issuerRow: 'Official issuer', rwaRow: 'Tokenized asset', issuerCtrl: 'controlled by the official issuer', spSkipStable: 'Not applied: this is an official stablecoin, so buy/sell flow says nothing about rug risk.', spSkipRwa: 'Not applied: {sym} tracks {what} (CoinGecko: “{cat}”), so its buy/sell flow follows that market, not rug risk.', rwaWhat: { commodity: 'a commodity', stock: 'a stock', etf: 'an ETF' },
    exTitle: '🚪 Exit check (Jupiter)', exLine: 'Buy ${a}, sell it right back → you get', exLoss: 'lost on the round trip',
    exNoSell: '⛔ Jupiter found a route to buy but NO route to sell. This token may be impossible to sell.',
    exNoBuy: 'Jupiter found no route to buy this token, so the exit check could not run.',
    exUnavailable: 'Exit check unavailable right now (Jupiter busy). Try again in a moment.',
    exRoutes: 'Routes', exNote: 'Quote only, using USDC and 1% max slippage. Nothing is signed. Includes price impact both ways and any token transfer tax.',
    spTitle: '📉 Recent sell pressure', spH1: 'Last 1 hour', spH6: 'Last 6 hours', spSold: 'sold', spBought: 'bought', spTx: 'sells / buys',
    spCoverage: 'Trade data covers the last {h}h', spNoData: 'Not enough recent trading to judge sell pressure.', spHolders: 'Top holders selling',
    spNoHolderSells: 'No top holder sold in the analyzed trades.', spDev: 'Developer wallet sold', spRatio: 'sell/buy', spSoldTag: 'sold',
    spSource: 'From the most liquid pool ({pool}), CoinGecko trades + pool transactions.',
    spWhy: { busy: 'Busy token, so the ratio uses transaction counts.', thin: 'Few trades, so the ratio uses transaction counts.', disagree: "The main pool doesn't represent all pools, so the ratio uses transaction counts." },
    spSampleTag: 'sample', spSampleLine: 'Last {n} trades (±{m} min): {sold} sold vs {bought} bought',
    spCapped: 'capped at 10×',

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
    demoBadge: 'DEMO CONTOH', demoText: 'Contoh autopsi <b>{sym}</b> dimuat otomatis — tempel alamat mint Solana apa pun di atas untuk memindai token Anda.',
    demoSnap: 'snapshot {date} · memuat data live…', demoLive: '● data live', demoSnapOnly: 'snapshot {date}',
    demoRug: 'Risiko tinggi: TRUMP', demoSurv: 'Bertahan: BONK', showFull: 'Lihat laporan lengkap (temuan, holder, cek bisa-keluar, GT Score) ↓',
    libCount: 'Dicocokkan dengan {cases} kasus nyata Solana + {arch} arketipe', cgPill: '🦎 Data inti dari CoinGecko API · 8 endpoint',
    flowMint: 'Alamat mint', flowMintSub: 'tempel atau pilih contoh', flowOut: 'Skor risiko + analog historis', flowOutSub: 'bahasa awam, EN / ID', flowShareSub: 'bagikan sebagai Blink atau catat on-chain',
    s1k: '1 · CoinGecko API', s1t: 'Pasar, holder & GT Score', s1p: 'Pool dan likuiditas live, distribusi dan riwayat holder, 300 transaksi terakhir, GT Score, jarak dari ATH, dan kategori token.',
    s2k: '2 · Solana mainnet RPC', s2t: 'Fakta on-chain', s2p: 'Membaca mint langsung (authority, jebakan Token-2022) dan memilah top holder menjadi wallet, PDA, dan program locker/vesting yang dikenal.',
    s3k: '3 · Jupiter Swap API', s3t: 'Cek bisa-keluar', s3p: 'Simulasi beli $100 dengan USDC lalu langsung jual kembali, untuk menangkap honeypot dan biaya keluar tersembunyi.', s3fee: 'tanpa platform fee',
    s4k: '4 · Autopsi & Blink', s4t: 'Skor + analog historis', s4p: 'Skor risiko 0–100 dengan alasan untuk setiap poin, dan pencocokan {features} fitur berbobot dengan {cases} kasus nyata Solana bersumber + {arch} arketipe. Bagikan sebagai Blink atau catat dengan Memo.',
    cmpOldK: 'Cek pre-swap biasa', cmpOld: '<li>⚠️ Hanya flag mentah: “Mint: revoked · Top 10: 78% · Liq: $393K”</li><li>❓ Anda harus menebak sendiri arti angka-angka itu</li><li>✖️ Tanpa konteks historis, tanpa simulasi jual</li>',
    cmpNewK: 'Token Autopsy', cmpNew1: '✅ Vonis 0–100 dalam bahasa awam, dengan bukti dari CoinGecko dan Solana untuk setiap poin', cmpNew2: '🧬 Analog historis: <i>“{analog}”</i> — dicocokkan dengan {cases} kasus nyata bersumber terverifikasi', cmpNew3: '🚪 Cek bisa-keluar: quote Jupiter pulang-pergi live, plus swap di Blink yang dijaga skor risiko',
    analogLike: 'mirip {sym} ({date}) {sim}% — {word}', analogGeneric: 'kasus nyata terdekat, dan kenapa hasilnya begitu',
    disclaimer: 'Bukan nasihat keuangan. Analog adalah pola historis, bukan sinyal beli atau jual. Fakta kasus berasal dari sumber publik yang dikutip; angka kasus diukur dari CoinGecko dan Solana.',
    similarity: 'kemiripan', same: 'Kesamaan:', diff: 'Perbedaan:', now: 'Sekarang', fromAth: 'dari ATH', chart: 'chart', archetypeNow: 'Pola gabungan dari banyak kasus nyata.',
    totalHolders: 'Total holder', top10All: 'Top 10 (semua alamat)', top10ExLP: 'Top 10 di luar LP', top10Wallet: 'Top 10: wallet biasa (cek on-chain)', top10Prog: 'Top 10: PDA/program non-LP', devHold: 'Developer holding', lpPool: 'LP pool (label CoinGecko)', noHolders: 'Daftar top holder tidak tersedia.', unavail: 'tidak tersedia', spHoldersUnavail: 'Data top holder tidak tersedia, jadi penjualan oleh top holder tidak bisa dicek.', rest: 'Sisanya',
    price: 'Harga', mcap: 'Market cap', liq: 'Likuiditas (total pool)', liqMcap: 'Likuiditas / mcap', vol: 'Volume 24j', chg: 'Harga 24j', age: 'Umur pool tertua', bs: 'Beli / jual 24j', ath: 'ATH (CoinGecko)', fromAthL: 'Dari ATH',
    honeypot: 'Honeypot', verified: '✅ GT verified', program: 'Program', slot: 'Slot dibaca', mintAuth: 'Mint authority', freezeAuth: 'Freeze authority', exts: 'Extensions', supply: 'Supply', cantRead: 'Tidak bisa membaca mint account',
    preparing: 'Menyiapkan transaksi Memo…', approve: 'Setujui transaksi di wallet Anda…', recorded: '✅ Tercatat on-chain:', noHistory: 'Belum ada autopsi on-chain dari wallet ini.',
    pickWallet: 'Pilih wallet', noWallet: 'Tidak ada wallet Solana terdeteksi di browser ini.', install: 'Install', openIn: 'Buka halaman ini di', mobileHint: 'Pakai HP? Buka situs ini dari browser di dalam aplikasi wallet:',
    connected: 'Wallet terhubung', rejected: 'Permintaan ditolak di wallet.', serverErr: 'Server error. Coba lagi sebentar.', invalid: 'Alamat mint Solana tidak valid.', notFound: 'Token tidak ditemukan di CoinGecko (GeckoTerminal) untuk Solana.',
    srcSolana: 'Solana RPC', srcCG: 'CoinGecko', srcBoth: 'CoinGecko + Solana', known: 'Kasus terdokumentasi',
    noSol: 'Wallet Anda butuh sedikit SOL (~0.000005) untuk bayar biaya jaringan.',
    launchLine: 'Launch', thisToken: 'token ini', launchVenue: 'Cara launch', srcList: 'Sumber', peerCount: 'stablecoin Solana dengan pola exit ini', peerLib: 'Dibandingkan dengan {n} stablecoin Solana di CoinGecko, cek Jupiter {date}', issuerRow: 'Penerbit resmi', rwaRow: 'Aset tokenisasi', issuerCtrl: 'dikendalikan penerbit resmi', spSkipStable: 'Tidak dihitung: ini stablecoin resmi, jadi arus beli/jual tidak menunjukkan risiko rug.', spSkipRwa: 'Tidak dihitung: {sym} mengikuti {what} (CoinGecko: “{cat}”), jadi arus beli/jualnya mengikuti pasar aset itu, bukan risiko rug.', rwaWhat: { commodity: 'komoditas', stock: 'saham', etf: 'ETF' },
    exTitle: '🚪 Cek bisa-keluar (Jupiter)', exLine: 'Beli ${a}, dijual lagi dapat', exLoss: 'hilang saat beli lalu jual',
    exNoSell: '⛔ Jupiter menemukan rute beli tapi TIDAK ADA rute jual. Token ini mungkin tidak bisa dijual.',
    exNoBuy: 'Jupiter tidak menemukan rute untuk membeli token ini, jadi cek bisa-keluar tidak bisa dilakukan.',
    exUnavailable: 'Cek bisa-keluar sedang tidak tersedia (Jupiter sibuk). Coba lagi sebentar.',
    exRoutes: 'Rute', exNote: 'Hanya quote, memakai USDC dengan slippage maks. 1%. Tidak ada yang ditandatangani. Sudah termasuk price impact dua arah dan pajak transfer token (jika ada).',
    spTitle: '📉 Tekanan jual terbaru', spH1: '1 jam terakhir', spH6: '6 jam terakhir', spSold: 'dijual', spBought: 'dibeli', spTx: 'jual / beli',
    spCoverage: 'Data transaksi mencakup {h} jam terakhir', spNoData: 'Belum cukup transaksi untuk menilai tekanan jual.', spHolders: 'Top holder yang menjual',
    spNoHolderSells: 'Tidak ada top holder yang menjual di transaksi yang dianalisis.', spDev: 'Wallet developer menjual', spRatio: 'jual/beli', spSoldTag: 'menjual',
    spSource: 'Dari pool paling likuid ({pool}), data trades + transaksi pool CoinGecko.',
    spWhy: { busy: 'Token ramai, jadi rasio dihitung dari jumlah transaksi.', thin: 'Transaksinya sedikit, jadi rasio dihitung dari jumlah transaksi.', disagree: 'Pool utama tidak mewakili semua pool, jadi rasio dihitung dari jumlah transaksi.' },
    spSampleTag: 'sampel', spSampleLine: '{n} trade terakhir (±{m} menit): {sold} dijual vs {bought} dibeli',
    spCapped: 'dibatasi maks. 10×',

  },
};
I18N.en.faq = [["What is Token Autopsy?", "A free tool that explains a Solana token in plain language. Paste a mint address to get a 0–100 risk score with the reasons behind it, holder concentration, liquidity, GT Score, on-chain mint checks and the historical cases this token most resembles."], ["How is the risk score calculated?", "Each finding adds or removes points, starting from a baseline of 10. Examples: active mint or freeze authority, top 10 holders owning most of the supply, thin liquidity, a very new pool, a big drop from ATH or a low GT Score. 0–24 is LOW, 25–49 MEDIUM, 50–74 HIGH and 75–100 CRITICAL. Every factor is listed under Findings with its points."], ["What is a historical analog?", "The token's profile (concentration, liquidity, authorities, age, holders, dev share, GT Score, launch venue, momentum) is compared with real Solana cases such as LIBRA, HAWK, MELANIA, TRUMP, BONK, WIF and POPCAT. You see the three closest cases, what happened to them, what they share with this token, how they differ (including size and launch venue) and where they trade today."], ["Does a high similarity mean the token will rug or pump?", "No. Similarity describes a pattern, not a prediction. It shows which past situation looks most like this one so you can judge the risk yourself."], ["Where does the data come from?", "Market, holder, pool, GT Score and ATH data come from the <b>CoinGecko API</b> (GeckoTerminal on-chain endpoints). Mint and freeze authority, Token-2022 extensions and holder account types are read directly from <b>Solana mainnet</b>."], ["Do I need to connect a wallet?", "No. Scanning a token never needs a wallet. Connecting is only needed to record a result on-chain."], ["What does “Record autopsy on-chain” do?", "Your wallet signs one Solana Memo transaction that stores a short summary (token, risk score, top analog, time). It costs only the network fee (~0.000005 SOL). There are no token approvals and no transfers."], ["What is a Blink?", "A Solana Action rendered as a shareable card with buttons. “Open as Blink” opens this token's autopsy as a Blink you can share. Wallets and apps that support Blinks can show it inline."], ["Why is some data missing?", "Very new tokens may not have full holder or GT Score data on CoinGecko yet. Missing values are shown as n/a and don't add risk points."], ["Can I swap the token here?", "Yes, inside the Blink (“Open as Blink”), right after the autopsy report. Swaps go through Jupiter with no extra fees from Token Autopsy. If the risk is HIGH or CRITICAL you must tick a risk confirmation first. If the token is flagged as a honeypot or Jupiter can't find a way to sell it, the swap button is hidden."], ["Is this financial advice?", "No. Token Autopsy shows risk signals and historical comparisons. It can't guarantee that a token is safe or unsafe. Always do your own research."], ["Is it open source?", "Yes. The code is on <a href=\"https://github.com/Haseo97/Token-Autopsy\" target=\"_blank\" rel=\"noopener\">GitHub</a>."]];
I18N.id.faq = [["Apa itu Token Autopsy?", "Tool gratis yang menjelaskan token Solana dalam bahasa manusia. Tempel mint address untuk mendapat skor risiko 0–100 beserta alasannya, konsentrasi holder, likuiditas, GT Score, cek mint on-chain, dan kasus historis yang paling mirip."], ["Bagaimana skor risiko dihitung?", "Setiap temuan menambah atau mengurangi poin, mulai dari baseline 10. Contohnya: mint atau freeze authority aktif, top 10 holder menguasai sebagian besar supply, likuiditas tipis, pool sangat baru, harga jatuh jauh dari ATH, atau GT Score rendah. 0–24 RENDAH, 25–49 SEDANG, 50–74 TINGGI, 75–100 KRITIS. Semua faktor dan poinnya tercantum di bagian Temuan."], ["Apa itu analog historis?", "Profil token (konsentrasi, likuiditas, authority, umur, holder, porsi dev, GT Score, cara launch, momentum) dibandingkan dengan kasus nyata di Solana seperti LIBRA, HAWK, MELANIA, TRUMP, BONK, WIF, dan POPCAT. Anda melihat tiga kasus terdekat, apa yang terjadi pada mereka, kesamaan dan perbedaannya dengan token ini (termasuk skala dan cara launch), serta posisi mereka sekarang."], ["Apakah kemiripan tinggi berarti token akan rug atau pump?", "Tidak. Kemiripan menggambarkan pola, bukan ramalan. Ini menunjukkan situasi lama yang paling mirip supaya Anda bisa menilai risikonya sendiri."], ["Dari mana datanya?", "Data pasar, holder, pool, GT Score, dan ATH berasal dari <b>CoinGecko API</b> (endpoint on-chain GeckoTerminal). Mint dan freeze authority, extension Token-2022, dan jenis akun holder dibaca langsung dari <b>Solana mainnet</b>."], ["Apakah harus connect wallet?", "Tidak. Untuk memeriksa token tidak perlu wallet. Connect hanya diperlukan kalau ingin mencatat hasil on-chain."], ["Apa fungsi “Simpan autopsi on-chain”?", "Wallet Anda menandatangani satu transaksi Memo Solana berisi ringkasan singkat (token, skor risiko, analog teratas, waktu). Biayanya hanya fee jaringan (~0.000005 SOL). Tidak ada approval token dan tidak ada transfer."], ["Apa itu Blink?", "Solana Action yang tampil sebagai kartu dengan tombol dan bisa dibagikan. “Buka sebagai Blink” membuka autopsi token ini sebagai Blink. Wallet dan aplikasi yang mendukung Blink bisa menampilkannya langsung."], ["Kenapa ada data yang kosong?", "Token yang sangat baru mungkin belum punya data holder atau GT Score lengkap di CoinGecko. Nilai yang kosong ditampilkan n/a dan tidak menambah poin risiko."], ["Bisakah swap token di sini?", "Bisa, di dalam Blink (“Buka sebagai Blink”), tepat setelah laporan autopsi. Swap lewat Jupiter tanpa fee tambahan dari Token Autopsy. Kalau risikonya TINGGI atau KRITIS, Anda harus mencentang konfirmasi risiko dulu. Kalau token ditandai honeypot atau Jupiter tidak menemukan cara untuk menjualnya, tombol swap disembunyikan."], ["Apakah ini nasihat keuangan?", "Bukan. Token Autopsy menunjukkan sinyal risiko dan perbandingan historis. Tool ini tidak bisa menjamin token aman atau tidak aman. Selalu lakukan riset sendiri."], ["Apakah open source?", "Ya. Kodenya ada di <a href=\"https://github.com/Haseo97/Token-Autopsy\" target=\"_blank\" rel=\"noopener\">GitHub</a>."]];
I18N.en.faqTitle = 'Q&A';
I18N.id.faqTitle = 'Tanya Jawab';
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
  fillHow();
  const fl = document.getElementById('faqList');
  if (fl) fl.innerHTML = T('faq').map(([q, a]) => `<details class="faq-item"><summary>${q}</summary><p>${a}</p></details>`).join('');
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
const esc = (s) => String(s ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
// Links and images from data: https only (or this site's own origin / a same-site path). Anything else (javascript:, data:, http: elsewhere) is dropped.
const safeUrl = (u) => {
  if (typeof u !== 'string' || !u) return '';
  if (/^\/(?!\/)/.test(u)) return u;
  try { const x = new URL(u); return x.protocol === 'https:' || x.origin === location.origin ? x.href : ''; } catch { return ''; }
};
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

// ============================================================ how-it-works (dynamic bits)
const fmt = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? `{${k}}`));
let LIB = { cases: 26, archetypes: 3, features: 14 }; // replaced by analogLibrary from the API
const CG_EPS = [
  ['tokens/{mint}/info', 'GT Score, holder distribution, mint/freeze flags, developer %'],
  ['tokens/{mint}?include=top_pools', 'price, liquidity, volume, pools, launch venue'],
  ['tokens/{mint}/top_holders', 'top holders + LP labels'],
  ['tokens/{mint}/holders_chart', 'holder history → token age'],
  ['pools/{pool}/trades', 'last 300 trades → sell pressure, who is selling'],
  ['tokens/multi/{mints}', 'live data for every analog token'],
  ['coins/markets', 'ATH, drawdown, peak market cap'],
  ['coins/{id}', 'categories: memecoin vs project'],
];
function fillHow() {
  const v = { cases: LIB.cases, arch: LIB.archetypes, features: LIB.features };
  $('cgEps').innerHTML = CG_EPS.map(([e, d]) => `<code title="${esc(d)}">${esc(e)}</code>`).join('');
  $('s4p').textContent = fmt(T('s4p'), v);
  const a = current?.analogs?.[0];
  const analog = a && !a.peer ? fmt(T('analogLike'), { sim: a.similarity, sym: a.archetype ? a.name : a.symbol, date: a.date, word: a.outcomeWord }) : T('analogGeneric');
  $('cmpNew').innerHTML = [T('cmpNew1'), fmt(T('cmpNew2'), { ...v, analog: esc(analog) }), T('cmpNew3')].map((x) => `<li>${x}</li>`).join('');
  LIB_V = v;
  if (!PEER) $('libCount').textContent = fmt(T('libCount'), v);
}

// ============================================================ instant demo (no extra click: / shows a real result)
const DEMOS = { trump: '6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN', bonk: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' };
let demo = null; // id of the demo on screen, null once the user scans something
function setDemoUI(on) {
  $('demoBar').classList.toggle('hidden', !on);
  $('moreWrap').classList.toggle('hidden', !on);
  $('fullReport').classList.toggle('hidden', on);
}
function demoBar(r, state) {
  const sym = r.token?.symbol || '?';
  $('demoText').innerHTML = fmt(T('demoText'), { sym: esc(sym) });
  const date = (r.generatedAt || '').slice(0, 10);
  $('demoState').textContent = state === 'live' ? T('demoLive') : fmt(T(state === 'loading' ? 'demoSnap' : 'demoSnapOnly'), { date });
  $('demoState').className = `demo-state ${state}`;
  $('demoSwitch').innerHTML = [['trump', T('demoRug')], ['bonk', T('demoSurv')]]
    .map(([id, l]) => `<button class="chip${id === demo ? ' on' : ''}" data-demo="${id}">${esc(l)}</button>`).join('');
}
async function showDemo(id) {
  demo = id;
  const address = DEMOS[id];
  $('addr').value = address;
  ['error', 'loading'].forEach((x) => $(x).classList.add('hidden'));
  setDemoUI(true);
  // 1) instant: real snapshot produced by scripts/build-demo.mjs (same pipeline as /api/autopsy)
  try {
    const snap = await (await fetch(`/demo/${id}.${lang}.json`)).json();
    if (demo !== id) return;
    current = snap; render(snap); demoBar(snap, 'loading');
  } catch { $('loading').classList.remove('hidden'); }
  // 2) refresh with live data in the background
  try {
    const r = await fetch(`/api/autopsy?address=${address}&lang=${lang}`);
    const j = await safeJson(r);
    if (demo !== id || !r.ok) { if (demo === id && current) demoBar(current, 'snap'); return; }
    current = j; render(j); demoBar(j, 'live');
  } catch { if (demo === id && current) demoBar(current, 'snap'); }
  finally { if (demo === id) $('loading').classList.add('hidden'); }
}
$('demoSwitch').onclick = (e) => { const id = e.target.dataset.demo; if (id && id !== demo) showDemo(id); };
$('moreBtn').onclick = () => {
  $('fullReport').classList.remove('hidden'); $('moreWrap').classList.add('hidden');
  Motion.enter($('fullReport').querySelectorAll('.card'));
  Motion.revealBars($('spBox'));
};

// ============================================================ autopsy
let current = null;
$('chips').innerHTML = EXAMPLES.map(([l, a]) => `<button class="chip" data-a="${a}">${l}</button>`).join('');
$('chips').onclick = (e) => { const a = e.target.dataset.a; if (a) { $('addr').value = a; run(a); } };
$('form').onsubmit = (e) => { e.preventDefault(); const a = $('addr').value.trim(); if (a) run(a); };

async function run(address) {
  demo = null;
  setDemoUI(false);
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
  if (r.analogLibrary) LIB = r.analogLibrary;
  fillHow();
  $('tImg').src = safeUrl(r.token.image) || '/api/card';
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
  // gauge + number move together from 0 to the score (600 ms, ease-out); final values are set right away
  if (!Motion.reduced()) { arc.style.transition = 'none'; arc.style.strokeDashoffset = 251.3; void arc.getBoundingClientRect(); arc.style.transition = ''; }
  arc.style.strokeDashoffset = 251.3 * (1 - r.risk.value / 100);
  Motion.countUp($('score'), r.risk.value, 600);
  $('level').textContent = r.risk.level;
  $('level').style.color = c;

  // Official stablecoins have no historical analogs: hide the whole section (title + library count + cards).
  const noAnalogs = !r.analogs?.length;
  $('analogs').classList.toggle('hidden', noAnalogs);
  $('libCount').parentElement.classList.toggle('hidden', noAnalogs);
  // Stablecoin without a sell route: one peer card from a dated Jupiter scan, not the historical case library.
  const peer = r.analogs?.[0]?.peer;
  PEER = peer || null;
  $('libCount').textContent = peer ? fmt(T('peerLib'), { n: peer.scanned, date: peer.measuredAt.slice(0, 10) }) : fmt(T('libCount'), LIB_V || {});
  $('analogs').innerHTML = r.analogs.map((a) => {
    const now = a.now;
    const nowTxt = now
      ? `${T('now')}: <b>${usd(now.priceUsd)}</b>${now.mcap ? ` · mcap <b>${usd(now.mcap)}</b>` : ''}${now.fromAth !== undefined && now.fromAth !== null ? ` · <b style="color:${now.fromAth < -50 ? '#ff8a9b' : '#6ee7a0'}">${now.fromAth.toFixed(1)}%</b> ${T('fromAth')}` : ''}`
      : a.archetype ? T('archetypeNow') : '';
    return `<div class="card analog">
      <div style="display:flex;justify-content:space-between;align-items:start">
        ${a.peer ? `<div><div class="sim">${a.peer.matching}/${a.peer.scanned}</div><div class="muted small">${T('peerCount')}</div></div>` : `<div><div class="sim">${a.similarity}%</div><div class="muted small">${T('similarity')}</div></div>`}
        <span class="badge ${a.outcomeLabel.tone}">${esc(a.outcomeLabel.id)}</span>
      </div>
      <h4>${a.archetype ? '🧩 ' + esc(a.name) : `${esc(a.symbol)} <span class="muted small">· ${esc(a.date)}</span>`}</h4>
      <b style="font-size:13px">${esc(a.headline)}</b>
      <p>${esc(a.reason)}</p>
      ${a.dataNote ? `<div class="scale">📊 ${esc(a.dataNote)}</div>` : ''}
      ${a.traits.same.length ? `<div class="small muted">${T('same')}</div><ul>${a.traits.same.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${a.traits.diff.length ? `<div class="small muted">${T('diff')}</div><ul>${a.traits.diff.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <div class="lesson">💡 ${esc(a.lesson)}</div>
      ${a.launchLabel && a.launch !== 'any' ? `<div class="scale">🚀 ${T('launchLine')}: ${esc(a.symbol)} — ${esc(a.launchLabel)} · ${T('thisToken')} — ${esc(r.launch?.label || '?')}</div>` : ''}
      ${a.scale ? `<div class="scale">📏 ${esc(a.scale.text)}</div>` : ''}
      ${a.sources?.length ? `<details class="sources small"><summary>${T('srcList')} (${a.sources.length})</summary><ul>${a.sources.filter((s) => safeUrl(s.url)).map((s) => `<li><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(new URL(s.url).hostname.replace(/^www\./, ''))}</a> — <i>“${esc(s.quote)}”</i></li>`).join('')}</ul></details>` : ''}
      ${nowTxt ? `<div class="now">${nowTxt}${a.address ? ` · <a href="https://www.geckoterminal.com/solana/tokens/${encodeURIComponent(a.address)}" target="_blank" rel="noopener">${T('chart')}</a>` : ''}</div>` : ''}
    </div>`;
  }).join('');

  const SRC = { solana: T('srcSolana'), coingecko: T('srcCG'), jupiter: 'Jupiter' };
  $('factors').innerHTML = r.risk.factors.map((f) => `<li><div>${SEV_ICON[f.severity] || '•'}</div>
    <div><b>${esc(f.title)}<span class="src">${SRC[f.source] || T('srcBoth')}</span></b><span>${esc(f.human)}</span></div>
    <div class="pts">${f.points > 0 ? '+' : ''}${f.points}</div></li>`).join('');

  const d = r.holders.distribution || {};
  const segs = [['top_10', 'Top 10', '#ef4444'], ['11_20', '11–20', '#f97316'], ['21_40', '21–40', '#eab308'], ['rest', T('rest'), '#22c55e']];
  $('distBar').innerHTML = segs.map(([k, , col]) => `<div style="width:${Number(d[k] || 0)}%;background:${col}"></div>`).join('');
  $('distLegend').innerHTML = segs.map(([k, l, col]) => `<span><i style="background:${col}"></i>${l}: ${pct(Number(d[k]))}</span>`).join('');
  // Without the top holder list (CoinGecko top_holders failed, e.g. a Demo key) the LP / program / wallet split is
  // unknown: show "unavailable" instead of the 0% placeholders the server falls back to.
  const noTop = !(r.holders.top || []).length;
  const split = (v) => (noTop ? `<span class="muted">${T('unavail')}</span>` : pct(v));
  $('holderStats').innerHTML = `
    <div>${T('totalHolders')}<b>${r.holders.count?.toLocaleString('en-US') ?? 'n/a'}</b></div>
    <div>${T('top10All')}<b>${pct(r.holders.top10)}</b></div>
    <div>${T('top10ExLP')}<b>${split(r.holders.top10ExLP)}</b></div>
    <div>${T('top10Wallet')}<b>${split(r.holders.walletPct)}</b></div>
    <div>${T('top10Prog')}<b>${split(r.holders.programPct)}</b></div>
    <div>${T('devHold')}<b>${pct(r.holders.devPct)}</b></div>
    <div>${T('lpPool')}<b>${split(r.holders.lpPct)}</b></div>`;
  $('holdersTbl').innerHTML = r.holders.top.length
    ? r.holders.top.map((h) => `<tr><td>#${esc(h.rank)}</td><td><a href="https://solscan.io/account/${encodeURIComponent(h.address)}" target="_blank" rel="noopener"><code>${esc(short(h.address))}</code></a> ${h.label ? `<span class="tag">${esc(h.label)}</span>` : ''} ${h.kind === 'program' ? '<span class="tag prog">program</span>' : ''} ${(r.sellPressure?.topHolderSellers || []).some((s) => s.address === h.address) ? `<span class="tag sold">${T('spSoldTag')}</span>` : ''}</td><td>${pct(h.pct, 2)}</td></tr>`).join('')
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

  renderSellPressure(r);
  renderExit(r);

  const g = r.gt;
  $('gtBox').innerHTML = `<div class="gtbig">${g.score !== null ? g.score.toFixed(1) : 'n/a'}<span class="muted small"> /100 ${g.verified ? T('verified') : ''}</span></div>
    ${Object.entries(g.details || {}).map(([k, v]) => `<div class="gtrow"><span>${esc(k)}</span><div class="bar"><i style="width:${Number(v) || 0}%"></i></div><span>${Math.round(Number(v) || 0)}</span></div>`).join('')}
    ${r.issuer ? '' : `<div class="muted small">${T('honeypot')}: ${esc(g.honeypot)}</div>`}`;

  const o = r.onchain || {};
  $('onchainBox').innerHTML = o.isMint ? `
    <div>${T('launchVenue')}<b>${esc(r.launch?.label || '—')}</b></div>
    ${r.issuer ? `<div>${T(r.issuer.kind === 'tokenized' ? 'rwaRow' : 'issuerRow')}<b style="color:#8ec5ff">${esc(r.issuer.issuer)} · <a href="${esc(safeUrl(r.issuer.source))}" target="_blank" rel="noopener">${esc(r.issuer.symbol)}</a></b></div>` : ''}
    <div>${T('program')}<b>${esc(o.program)}</b></div>
    <div>${T('slot')}<b>${o.slot?.toLocaleString('en-US') ?? '-'}</b></div>
    <div>${T('mintAuth')}<b style="color:${o.mintAuthority ? (r.issuer ? '#8ec5ff' : '#ff8a9b') : '#6ee7a0'}">${o.mintAuthority ? esc(short(o.mintAuthority)) + (r.issuer ? ` (${T('issuerCtrl')})` : '') : 'none ✓'}</b></div>
    <div>${T('freezeAuth')}<b style="color:${o.freezeAuthority ? (r.issuer ? '#8ec5ff' : '#ff8a9b') : '#6ee7a0'}">${o.freezeAuthority ? esc(short(o.freezeAuthority)) + (r.issuer ? ` (${T('issuerCtrl')})` : '') : 'none ✓'}</b></div>
    <div>${T('exts')}<b>${o.extensions?.length ? esc(o.extensions.join(', ')) : '—'}</b></div>
    <div>${T('supply')}<b>${(Number(o.supply) / 10 ** o.decimals).toLocaleString('en-US', { maximumFractionDigits: 0 })}</b></div>`
    : `<div class="muted">${T('cantRead')} (${esc(o.error || 'not a mint')}).</div>`;
  // motion: report cards fade/rise in order (visible ones only), bars fill when seen. Content is already in place.
  Motion.enter(document.querySelectorAll('#result .card'));
  Motion.revealBars($('spBox'));
}

function renderExit(r) {
  const ex = r.exit;
  const box = $('exitBox');
  if (!ex) { box.innerHTML = '<p class="muted">—</p>'; return; }
  if (ex.status === 'no_sell_route') { box.innerHTML = `<p class="exit-bad">${T('exNoSell')}</p>`; return; }
  if (ex.status === 'no_buy_route') { box.innerHTML = `<p class="muted">${T('exNoBuy')}</p>`; return; }
  if (ex.status !== 'ok') { box.innerHTML = `<p class="muted">${T('exUnavailable')}</p>`; return; }
  const tone = ex.lossPct >= 20 ? 'bad' : ex.lossPct >= 8 ? 'warn' : 'good';
  box.innerHTML = `<div class="exit-main exit-${tone}">
      <div class="small muted">${T('exLine').replace('{a}', ex.amountUsd)}</div>
      <div class="exit-num">${usd(ex.backUsd)} <span>(${ex.lossPct >= 0 ? '−' : '+'}${Math.abs(ex.lossPct).toFixed(1)}%)</span></div>
      ${ex.lossUsd > 0 ? `<div class="small">${usd(ex.lossUsd)} ${T('exLoss')}</div>` : ''}
    </div>
    <div class="small muted">${T('exRoutes')}: ${esc(ex.buyRoute.join(' → ') || '?')} / ${esc(ex.sellRoute.join(' → ') || '?')}</div>
    <p class="muted small">${T('exNote')}</p>`;
}

function renderSellPressure(r) {
  const sp = r.sellPressure;
  const box = $('spBox');
  if (sp?.skipped) {
    // the asset class comes from the token's CoinGecko category (r.issuer), so the note always matches what was detected
    const iss = r.issuer || {};
    const note = sp.skipped === 'tokenized_asset'
      ? fmt(T('spSkipRwa'), { sym: esc(iss.symbol || r.token?.symbol || '?'), what: T('rwaWhat')[iss.assetClass] || T('rwaWhat').commodity, cat: esc(iss.category || '?') })
      : T('spSkipStable');
    box.innerHTML = `<p class="muted">${note}</p>`;
    return;
  }
  if (!sp || (!sp.tradesAnalyzed && !(sp.h6.buys + sp.h6.sells))) { box.innerHTML = `<p class="muted">${T('spNoData')}</p>`; return; }
  // Where the "why counts?" notes go: shared reason once above the windows, otherwise under each window.
  const L = window.spNoteLayout(sp);
  const notes = (items) => items.map((it) => (it.kind === 'reason'
    ? `<div class="sp-info small">ⓘ ${T('spWhy')[it.reason]}</div>`
    : `<div class="sp-sample small"><span class="tag">${T('spSampleTag')}</span> ${fmt(T('spSampleLine'), { n: it.trades, m: it.minutes, sold: usd(it.sold), bought: usd(it.bought) })}</div>`)).join('');
  const row = (w, label, key) => {
    const tot = w.buyUsd + w.sellUsd;
    const sellPct = w.ratioBy === 'usd' && tot ? (w.sellUsd / tot) * 100 : (w.buys + w.sells ? (w.sells / (w.buys + w.sells)) * 100 : 50);
    const ratio = w.ratio;
    const hot = ratio !== null && ratio >= 1.5;
    return `<div class="sp-row">
      <div class="sp-head"><b>${label}</b><span class="${hot ? 'bad' : 'muted'}">${ratio !== null ? `${w.ratioCapped ? '>10' : ratio.toFixed(1)}× ${T('spRatio')}${w.ratioCapped ? ` (${T('spCapped')})` : ''}` : 'n/a'}</span></div>
      <div class="sp-bar">${ratio === null ? '' : `<i class="sell" style="width:${sellPct}%"></i><i class="buy" style="width:${100 - sellPct}%"></i>`}</div>
      <div class="sp-meta">${w.ratioBy === 'usd'
        ? `<span>🔴 ${usd(w.sellUsd)} ${T('spSold')}</span><span>🟢 ${usd(w.buyUsd)} ${T('spBought')}</span>`
        : ''}<span>${w.sells.toLocaleString('en-US')} / ${w.buys.toLocaleString('en-US')} ${T('spTx')}</span></div>
      ${notes(L[key])}
    </div>`;
  };
  const hs = sp.topHolderSellers || [];
  box.innerHTML = `${notes(L.top)}${row(sp.h1, T('spH1'), 'h1')}${row(sp.h6, T('spH6'), 'h6')}
    <div class="sp-holders"><b>${T('spHolders')}</b>${hs.length
      ? `<ul>${hs.slice(0, 5).map((h) => `<li><a href="https://solscan.io/account/${encodeURIComponent(h.address)}" target="_blank" rel="noopener">#${esc(h.rank)} <code>${esc(short(h.address))}</code></a> — ${usd(h.soldUsd)} (${Number(h.sells)}×)</li>`).join('')}</ul>`
      : `<p class="muted small">${T((r.holders?.top || []).length ? 'spNoHolderSells' : 'spHoldersUnavail')}</p>`}
      ${sp.developerSold ? `<p class="bad small">⚠️ ${T('spDev')}: ${usd(sp.developerSold.usd)}</p>` : ''}</div>
    <p class="muted small">${T('spSource').replace('{pool}', esc(sp.pool?.name || '?'))}</p>`;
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
    $('attestMsg').innerHTML = `${T('recorded')} <a target="_blank" rel="noopener" href="https://solscan.io/tx/${encodeURIComponent(sig)}">${esc(short(String(sig)))}</a> — memo: <code>${esc(j.memo)}</code>`;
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
    ? r.items.map((i) => `<li><a target="_blank" rel="noopener" href="https://solscan.io/tx/${encodeURIComponent(i.signature)}">${esc(i.time?.slice(0, 16).replace('T', ' ') ?? '')}</a> — <code>${esc(i.memo)}</code></li>`).join('')
    : `<li class="muted">${T('noHistory')}</li>`;
}

const shareUrl = () => { const u = new URL(location.href); if (current?.address) { u.searchParams.set('address', current.address); u.searchParams.set('lang', lang); } return u.toString(); };
$('copyBtn').onclick = () => { navigator.clipboard.writeText(shareUrl()); $('copyBtn').textContent = T('copied'); setTimeout(() => ($('copyBtn').textContent = T('copy')), 1500); };

// ============================================================ language switch + boot
document.querySelectorAll('.lang button').forEach((b) => {
  b.onclick = () => {
    if (b.dataset.lang === lang) return;
    lang = b.dataset.lang;
    localStorage.setItem('lang', lang);
    applyI18n();
    if (demo) showDemo(demo);
    else if (current) run(current.address);
    else { const u = new URL(location.href); u.searchParams.set('lang', lang); history.replaceState(null, '', u); }
  };
});
applyI18n();
const qa = params.get('address');
if (qa) { $('addr').value = qa; run(qa); } else showDemo('trump');
