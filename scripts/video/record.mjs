#!/usr/bin/env node
// Record the 30 s teaser from the LIVE site with Playwright (system Chrome) + a CDP screencast.
//   node scripts/video/record.mjs [--out <dir>] [--base https://token-autopsy-beta.vercel.app]
// Then: node scripts/video/render.mjs --in <dir>
// Writes <dir>/frames/<scene>/*.jpg + index.json, <dir>/captions.json. Never edits live data: captions are built
// from the live API response, and the run aborts if the live data no longer matches what the scenes show.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPlaywright } from './pw.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg('out', path.join(ROOT, '.video-build')));
const BASE = arg('base', 'https://token-autopsy-beta.vercel.app');
const CARDS = 'CARDSccUMFKoPRZxt5vt3ksUbxEFEcnZ3H2pd3dKxYjp';
const TRUMP = '6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN'; // HIGH-risk Blink (checked below)
export const SCENES = [ // [name, start s, duration s]
  ['scan', 0, 5], ['program', 5, 7], ['analogs', 12, 8], ['blink', 20, 7], ['tests', 27, 3],
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ 1. live data check -> captions
const api = async (p) => (await fetch(`${BASE}${p}${p.includes('?') ? '&' : '?'}nc=${Date.now()}`)).json();
const cards = await api(`/api/autopsy?address=${CARDS}&lang=en`);
const prog = cards.risk.factors.find((f) => /One program address holds ([\d.]+)% of supply/.test(f.title));
const pct = prog?.title.match(/([\d.]+)%/)[1];
const mintOk = cards.risk.factors.some((f) => /Mint authority revoked/.test(f.title));
const gtOk = cards.risk.factors.some((f) => /Good GT Score/.test(f.title));
const blink = await api(`/api/actions/autopsy?address=${TRUMP}&lang=en`);
const blinkHigh = /\((HIGH|CRITICAL)\)/.test(blink.title);
const confirm = blink.links.actions.some((a) => (a.parameters || []).some((p) => p.name === 'confirm'));
const cases = cards.analogLibrary?.cases;
const src = cards.analogs?.[0]?.sources?.length;
const problems = [
  !prog && 'CARDS: no "One program address holds …%" finding',
  !/MEDIUM|HIGH|CRITICAL/.test(cards.risk.levelKey) && `CARDS level is ${cards.risk.levelKey}`,
  !(mintOk && gtOk) && 'CARDS: mint-revoked / good-GT findings missing (scene 1 caption)',
  !blinkHigh && `TRUMP Blink is not HIGH/CRITICAL: ${blink.title}`,
  !confirm && 'TRUMP Blink has no risk confirmation',
  !src && 'CARDS analog #1 has no sources',
].filter(Boolean);
if (problems.length) { console.error('Live data changed, captions would be wrong:\n - ' + problems.join('\n - ')); process.exit(1); }
const captions = [
  'Mint authority revoked, strong GT Score. At first glance, it looks fine.',
  `Token Autopsy finds ${pct}% of supply in one unknown contract, with no proof it's locked.`,
  `Compared with ${cases} real Solana cases. Measured with CoinGecko data, every story sourced.`,
  'Want to buy anyway? The Blink makes you confirm the risk first. No platform fee.',
  'Tested on real tokens, offline. Data by CoinGecko API.',
];
console.log(`live: CARDS ${cards.risk.value} ${cards.risk.levelKey}, program ${pct}%, ${cases} cases, analog #1 ${cards.analogs[0].symbol} (${src} sources) | ${blink.title}`);

// ------------------------------------------------------------------ 2. real npm test output (offline, no key)
const env = { ...process.env }; delete env.COINGECKO_API_KEY; delete env.JUPITER_API_KEY;
let testOut = '';
try { testOut = execSync('node --test test/score.test.mjs', { cwd: ROOT, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
catch (e) { console.error('npm test failed; not recording a passing terminal.\n' + (e.stdout || '').slice(-800)); process.exit(1); }
const summary = testOut.split(/\r?\n/).filter((l) => /^ℹ (tests|pass|fail) /.test(l));
const suites = testOut.split(/\r?\n/).filter((l) => /^✔ /.test(l)).map((l) => l.replace(/ \([\d.]+ms\)$/, ''));
const pick = suites.filter((l) => /fixtures replay|MEDIUM|honeypot or no sell|sell-pressure ratio|program label|EN and ID/.test(l)).slice(0, 6);
const termLines = ['$ npm test', ...pick, ...summary];
if (!summary.some((l) => /^ℹ fail 0$/.test(l))) { console.error('npm test did not report fail 0'); process.exit(1); }

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'captions.json'), JSON.stringify({ scenes: SCENES, captions, live: { cardsScore: cards.risk.value, cardsLevel: cards.risk.levelKey, pct, cases, blink: blink.title, tests: summary } }, null, 1));

// ------------------------------------------------------------------ 3. recorder
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, colorScheme: 'dark', reducedMotion: 'no-preference' });
await ctx.addInitScript({ path: path.join(HERE, 'overlay.js') });

/** Run `actions(page, at)` while screencasting `page`; `at(sec)` waits until that scene time. Frames + index.json. */
async function record(page, name, dur, actions) {
  const dir = path.join(OUT, 'frames', name);
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  let t0 = null;
  cdp.on('Page.screencastFrame', async (f) => {
    const ts = f.metadata.timestamp;
    if (t0 === null) t0 = ts;
    const file = `${String(frames.length).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(dir, file), Buffer.from(f.data, 'base64'));
    frames.push({ f: file, t: ts - t0 });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
  const start = Date.now();
  const at = async (s) => { const w = start + s * 1000 - Date.now(); if (w > 0) await sleep(w); };
  const now = () => (Date.now() - start) / 1000;
  await actions(page, at, now);
  await at(dur);
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ dur, frames }));
  console.log(`  ${name}: ${frames.length} frames in ${((Date.now() - start) / 1000).toFixed(2)} s`);
}
const el = (page, js) => page.evaluateHandle(js);
const v = (page, js, a) => page.evaluate(js, a);
/** zoom + log the scale actually used and the body transform 1.5 s later (catches anything that resets it) */
async function zoom(page, label, handle, pick, max) {
  const s = await page.evaluate(([e, src, m]) => __v.zoom(src ? new Function('e', `return ${src}`)(e) : null, m, 600), [handle, pick, max]);
  setTimeout(() => page.evaluate(() => document.body.style.transform).then((t) => console.log(`    zoom ${label}: scale ${typeof s === 'number' ? s.toFixed(3) : s} | +1.5 s body ${t}`)).catch(() => {}), 1500);
}

// ------------------------------------------------------------------ 4. scenes
const page = await ctx.newPage();
await page.goto(`${BASE}/?lang=en`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => /\d/.test(document.getElementById('score')?.textContent || ''));
await sleep(1500);
await v(page, () => window.scrollTo(0, 0));

// 1. paste CARDS, click Autopsy (0-5 s)
const capStart = [];
await record(page, 'scan', 5, async (p, at, now) => {
  const inp = await v(p, () => __v.center(document.getElementById('addr')));
  await v(p, (c) => __v.show(c.x + 60, c.y + 90), inp);
  await at(0.1);
  await v(p, (c) => __v.cursor(c.x - 160, c.y, 350), inp);
  await v(p, (c) => __v.click(c.x - 160, c.y), inp);
  await p.click('#addr');
  await p.keyboard.press('Control+A'); // the instant demo pre-fills the TRUMP mint: replace it
  await p.keyboard.type(CARDS, { delay: 8 });
  const btn = await v(p, () => __v.center(document.querySelector('#form button[type=submit]')));
  await v(p, (c) => __v.cursor(c.x, c.y, 380), btn);
  await v(p, (c) => __v.click(c.x, c.y), btn);
  await p.click('#form button[type=submit]');
  capStart[0] = Math.round(now() * 100) / 100; // caption 1 starts once the CARDS mint is in and loading
  await p.waitForFunction(() => /CARDS/.test(document.getElementById('tName').textContent) && /\d/.test(document.getElementById('score').textContent), null, { timeout: 15000 });
});

// 2. zoom to the 54.5% program-address finding (5-12 s)
await record(page, 'program', 7, async (p, at) => {
  const li = await el(p, () => [...document.querySelectorAll('#factors li')].find((l) => /One program address holds/.test(l.innerText)));
  await at(0.15);
  await v(p, (e) => __v.scrollTo(__v.centerY(e, 0.45), 800), li);
  await v(p, (e) => { const c = __v.center(e); return __v.cursor(c.x - 140, c.y, 420); }, li);
  await at(1.5);
  await zoom(p, 'program', li, 'e', 1.3);
  await at(6.25);
  await v(p, () => __v.zoom(null, 1, 600));
});

// 3. historical analog, open its sources (12-20 s)
await record(page, 'analogs', 8, async (p, at) => {
  const card = await el(p, () => document.querySelector('#analogs .card'));
  const sum = await el(p, () => document.querySelector('#analogs .card details.sources summary'));
  await at(0.15);
  await v(p, (e) => __v.scrollTo(__v.centerY(e, 0.42), 800), card);
  await v(p, (e) => { const c = __v.center(e); return __v.cursor(c.x, c.y, 450); }, sum);
  await at(1.7);
  await v(p, (e) => { const c = __v.center(e); __v.click(c.x, c.y); }, sum);
  await sum.click();
  await at(2.2);
  // put the opened sources list in the upper half, clear of the caption pill
  await v(p, (e) => __v.scrollTo(__v.centerY(e.closest('details'), 0.4), 800), sum);
  await at(3.2);
  await zoom(p, 'sources', sum, "e.closest('details')", 1.3);
  await at(7.25);
  await v(p, () => __v.zoom(null, 1, 600));
});

// 4. HIGH-risk Blink: tick the risk confirmation, zoom on it. The swap button is never clicked. (20-27 s)
const bp = await ctx.newPage();
await bp.goto(`${BASE}/blink?address=${TRUMP}&lang=en`, { waitUntil: 'networkidle' });
await bp.waitForSelector('#blinkActions .blink-check input');
await sleep(1200);
await v(bp, () => window.scrollTo(0, 0));
await record(bp, 'blink', 7, async (p, at) => {
  await v(p, () => __v.show(1000, 300));
  const box = await el(p, () => document.querySelector('#blinkActions .blink-check'));
  await at(0.2);
  await v(p, (e) => __v.scrollTo(__v.centerY(e, 0.42), 800), box);
  await v(p, (e) => { const r = e.querySelector('input').getBoundingClientRect(); return __v.cursor(r.left + 8, r.top + 8, 450); }, box);
  await at(1.9);
  await v(p, (e) => { const r = e.querySelector('input').getBoundingClientRect(); __v.click(r.left + 8, r.top + 8); }, box);
  await p.click('#blinkActions .blink-check input');
  await at(2.5);
  await zoom(p, 'blink', box, "e.closest('.blink-act')", 1.3);
  await at(3.6); // hover the swap button without clicking it
  await v(p, (e) => { const b = e.closest('.blink-act').querySelector('button'); const c = __v.center(b); return __v.cursor(c.x + 60, c.y, 500); }, box);
  await at(6.3);
  await v(p, () => __v.zoom(null, 1, 600));
});

// 5. real npm test output, then the live link (27-30 s)
const tp = await ctx.newPage();
await tp.goto(pathToFileURL(path.join(HERE, 'terminal.html')).href + '#' + encodeURIComponent(JSON.stringify({ lines: termLines })));
await sleep(400);
await record(tp, 'tests', 3, async (p, at) => {
  await at(0.1);
  await v(p, () => window.play(85, 1650));
});

await browser.close();
const cj = JSON.parse(fs.readFileSync(path.join(OUT, 'captions.json'), 'utf8'));
cj.capStart = capStart;
fs.writeFileSync(path.join(OUT, 'captions.json'), JSON.stringify(cj, null, 1));
console.log(`caption 1 starts at ${capStart[0]} s (Autopsy clicked); frames in ${OUT}`);
