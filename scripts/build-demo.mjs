// Build the instant-demo snapshots shown on / before any scan.
//
//   node scripts/build-demo.mjs
//
// Runs the real autopsy pipeline (CoinGecko API + Solana RPC + Jupiter) for the demo tokens and writes
// public/demo/<id>.<lang>.json. The page renders the snapshot instantly, then refreshes it from /api/autopsy.
// Requires COINGECKO_API_KEY in .env.local or the environment.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['.env.local', '.env']) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const { autopsy } = await import('../lib/autopsy.js');

export const DEMOS = {
  trump: '6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN', // documented case, HIGH risk, analog = MELANIA (collapsed)
  bonk: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', // long-lived survivor: contrast
};
const dir = path.join(root, 'public/demo');
fs.mkdirSync(dir, { recursive: true });
for (const [id, address] of Object.entries(DEMOS)) {
  for (const lang of ['en', 'id']) {
    const r = await autopsy(address, lang);
    fs.writeFileSync(path.join(dir, `${id}.${lang}.json`), JSON.stringify({ ...r, snapshot: true }));
    console.log(`${id}.${lang}.json  risk ${r.risk.value} ${r.risk.levelKey}  analogs ${r.analogs.map((a) => `${a.symbol} ${a.similarity}%`).join(' · ')}`);
  }
}
