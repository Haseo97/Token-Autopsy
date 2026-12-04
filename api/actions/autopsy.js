// Solana Action (Blink) — https://solana.com/docs/advanced/actions
// GET  /api/actions/autopsy[?address=<mint>][&lang=en|id]  -> Action metadata (risk score rendered into the Blink)
// POST /api/actions/autopsy?address=<mint>                  -> unsigned Memo tx that records the autopsy on-chain
import { autopsy, memoFor } from '../../lib/autopsy.js';
import { buildMemoTx, isValidAddress } from '../../lib/solana.js';
import { ACTION_HEADERS, send, baseUrl, readBody, query } from '../../lib/http.js';

const EMOJI = { LOW: '🟢', MEDIUM: '🟡', HIGH: '🟠', CRITICAL: '🔴' };

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') { res.writeHead(204, ACTION_HEADERS); return res.end(); }
  const base = baseUrl(req);
  const q = query(req);
  const address = q.address;
  const lang = q.lang === 'id' ? 'id' : 'en';
  const t = (id, en) => (lang === 'id' ? id : en);

  try {
    if (req.method === 'GET') {
      if (!address || !isValidAddress(address)) {
        return send(res, 200, {
          type: 'action',
          icon: `${base}/api/card`,
          title: t('Token Autopsy — cek token Solana sebelum swap', 'Token Autopsy — check a Solana token before you swap'),
          description: t(
            'Tempel mint address → skor risiko, konsentrasi holder, likuiditas, GT Score, dan analog historis (token mirip yang dulu pump/rug). Data by CoinGecko API.',
            'Paste a mint address → risk score, holder concentration, liquidity, GT Score and a historical analog (similar tokens that pumped/rugged before). Data by CoinGecko API.',
          ),
          label: t('Autopsi', 'Autopsy'),
          links: {
            actions: [{
              type: 'transaction',
              label: t('Autopsi & simpan on-chain', 'Autopsy & record on-chain'),
              href: `${base}/api/actions/autopsy?address={address}&lang=${lang}`,
              parameters: [{ name: 'address', label: t('Mint address token Solana', 'Solana token mint address'), required: true }],
            }],
          },
        }, ACTION_HEADERS);
      }
      const r = await autopsy(address, lang);
      const a = r.analogs[0];
      const top = r.risk.factors.filter((f) => f.points > 0).slice(0, 3).map((f) => `• ${f.title}`).join('\n');
      const aLabel = a ? `${a.archetype ? t('pola scam', 'scam pattern') : a.symbol} ${a.similarity}%` : '';
      const icon = `${base}/api/card?s=${r.risk.value}&k=${r.risk.levelKey}&l=${encodeURIComponent(r.risk.level)}&sym=${encodeURIComponent(r.token.symbol || '')}&a=${encodeURIComponent(aLabel)}&o=${a?.outcome || ''}&lang=${lang}`;
      return send(res, 200, {
        type: 'action',
        icon,
        title: `${EMOJI[r.risk.levelKey]} ${r.token.symbol}: ${t('risiko', 'risk')} ${r.risk.value}/100 (${r.risk.level})`,
        description: `${r.summary}\n\n${top}\n\nGT Score: ${r.gt.score?.toFixed?.(0) ?? 'n/a'} · Holders: ${r.holders.count?.toLocaleString('en-US') ?? 'n/a'} · ${t('Likuiditas', 'Liquidity')}: $${Math.round(r.metrics.liquidityUsd || 0).toLocaleString('en-US')}\nData by CoinGecko API`,
        label: t('Simpan autopsi on-chain', 'Record autopsy on-chain'),
        links: {
          actions: [
            { type: 'transaction', label: t('Simpan autopsi on-chain (Memo)', 'Record autopsy on-chain (Memo)'), href: `${base}/api/actions/autopsy?address=${address}&lang=${lang}` },
            { type: 'external-link', label: t('Laporan lengkap', 'Full report'), href: `${base}/?address=${address}&lang=${lang}` },
          ],
        },
      }, ACTION_HEADERS);
    }

    if (req.method === 'POST') {
      if (!address || !isValidAddress(address)) return send(res, 400, { message: t('Mint address tidak valid', 'Invalid mint address') }, ACTION_HEADERS);
      const body = await readBody(req);
      if (!body.account || !isValidAddress(body.account)) return send(res, 400, { message: t('Akun wallet tidak valid', 'Invalid wallet account') }, ACTION_HEADERS);
      const r = await autopsy(address, lang);
      const memo = memoFor(r);
      const transaction = await buildMemoTx(body.account, memo);
      return send(res, 200, {
        type: 'transaction',
        transaction,
        message: t(
          `Autopsi ${r.token.symbol} (risiko ${r.risk.value}/100) dicatat permanen di Solana via Memo program.`,
          `Autopsy of ${r.token.symbol} (risk ${r.risk.value}/100) recorded permanently on Solana via the Memo program.`,
        ),
        memo,
      }, ACTION_HEADERS);
    }

    send(res, 405, { message: 'Method not allowed' }, ACTION_HEADERS);
  } catch (e) {
    send(res, e.status || 500, { message: e.message }, ACTION_HEADERS);
  }
}
