// Solana Action (Blink) — https://solana.com/docs/advanced/actions
// GET  /api/actions/autopsy[?address=<mint>][&lang=en|id]  -> Action metadata (risk score rendered into the Blink)
// POST /api/actions/autopsy?address=<mint>                  -> unsigned Memo tx that records the autopsy on-chain
import { autopsy, memoFor } from '../../lib/autopsy.js';
import { buildMemoTx, isValidAddress } from '../../lib/solana.js';
import { ACTION_HEADERS, send, baseUrl, readBody, query, param } from '../../lib/http.js';
import { rateLimit } from '../../lib/ratelimit.js';
import { swapPolicy, swapPolicyText, SWAP_AMOUNTS_SOL, SWAP_MIN_SOL, SWAP_MAX_SOL } from '../../lib/swappolicy.js';

const EMOJI = { LOW: '🟢', MEDIUM: '🟡', HIGH: '🟠', CRITICAL: '🔴' };

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') { res.writeHead(204, ACTION_HEADERS); return res.end(); }
  const base = baseUrl(req);
  const q = query(req);
  const address = param(q.address).trim();
  const lang = param(q.lang) === 'id' ? 'id' : 'en';
  const t = (id, en) => (lang === 'id' ? id : en);
  // A mint that is present but invalid is refused before any API call (no address = the generic "paste a mint" Blink).
  if (address && !isValidAddress(address)) return send(res, 400, { message: t('Mint address tidak valid', 'Invalid mint address') }, ACTION_HEADERS);
  if (address) {
    const limited = rateLimit(req, lang);
    if (limited) return send(res, 429, { message: limited.message }, { ...ACTION_HEADERS, 'Retry-After': String(limited.retryAfter) });
  }

  try {
    if (req.method === 'GET') {
      if (!address) {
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
      // The icon shows only the risk score: the historical analog is NOT shown above the buttons,
      // so it can't be read as a buy signal. It goes in `analogNote`, rendered below the swap buttons.
      const icon = `${base}/api/card?s=${r.risk.value}&k=${r.risk.levelKey}&l=${encodeURIComponent(r.risk.level)}&sym=${encodeURIComponent(r.token.symbol || '')}&lang=${lang}`;
      const analogNote = a ? {
        label: t('Pola mirip', 'Similar pattern'),
        text: a.peer ? `${a.symbol} (${a.outcomeWord}) · ${a.peer.matching}/${a.peer.scanned}` : `${a.archetype ? a.name : a.symbol} (${a.outcomeWord}) · ${a.similarity}%`,
        detail: r.analogSummary,
        disclaimer: t('Pola historis, bukan sinyal beli atau jual.', 'Historical pattern, not a buy or sell signal.'),
      } : null;
      // Swap via Jupiter, offered after the report. Hidden for honeypots / unsellable tokens;
      // HIGH/CRITICAL risk requires ticking a risk confirmation (re-checked server-side in /api/actions/swap).
      const policy = swapPolicy(r);
      const policyNote = swapPolicyText(policy, r, lang);
      const swapActions = [];
      if (policy.allowed) {
        const confirmParam = policy.needsConfirm ? [{
          type: 'checkbox', name: 'confirm', required: true,
          label: t('Konfirmasi risiko', 'Risk confirmation'),
          options: [{ label: t(`Saya paham token ini berisiko ${r.risk.level} (${r.risk.value}/100)`, `I understand this token is ${r.risk.level} risk (${r.risk.value}/100)`), value: 'yes' }],
        }] : [];
        const swapBase = `${base}/api/actions/swap?address=${address}&lang=${lang}`;
        const cq = policy.needsConfirm ? '&confirm={confirm}' : '';
        for (const a of SWAP_AMOUNTS_SOL) {
          swapActions.push({ type: 'transaction', label: t(`Swap ${a} SOL (Jupiter)`, `Swap ${a} SOL (Jupiter)`), href: `${swapBase}&amount=${a}${cq}`, ...(confirmParam.length ? { parameters: confirmParam } : {}) });
        }
        swapActions.push({
          type: 'transaction', label: t('Swap via Jupiter', 'Swap via Jupiter'), href: `${swapBase}&amount={amount}${cq}`,
          parameters: [{ type: 'number', name: 'amount', label: t('Jumlah SOL', 'SOL amount'), required: true, min: SWAP_MIN_SOL, max: SWAP_MAX_SOL }, ...confirmParam],
        });
      }
      return send(res, 200, {
        type: 'action',
        icon,
        title: `${EMOJI[r.risk.levelKey]} ${r.token.symbol}: ${t('risiko', 'risk')} ${r.risk.value}/100 (${r.risk.level})`,
        description: `${r.summaryCore}\n\n${top}\n\nGT Score: ${r.gt.score?.toFixed?.(0) ?? 'n/a'} · Holders: ${r.holders.count?.toLocaleString('en-US') ?? 'n/a'} · ${t('Likuiditas', 'Liquidity')}: $${Math.round(r.metrics.liquidityUsd || 0).toLocaleString('en-US')}${r.exit?.status === 'ok' ? `\n${t(`Cek keluar: beli $100 → jual lagi dapat $${r.exit.backUsd.toFixed(2)}`, `Exit check: buy $100 → sell back for $${r.exit.backUsd.toFixed(2)}`)}` : ''}${policyNote ? `\n\n${policyNote}` : ''}\nData by CoinGecko API · Swap by Jupiter (no fees)`,
        label: t('Simpan autopsi on-chain', 'Record autopsy on-chain'),
        // Non-standard field (ignored by other Blink clients); /blink renders it under the action buttons.
        analogNote,
        links: {
          actions: [
            { type: 'transaction', label: t('Simpan autopsi on-chain (Memo)', 'Record autopsy on-chain (Memo)'), href: `${base}/api/actions/autopsy?address=${address}&lang=${lang}` },
            { type: 'external-link', label: t('Laporan lengkap', 'Full report'), href: `${base}/?address=${address}&lang=${lang}` },
            ...swapActions,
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
