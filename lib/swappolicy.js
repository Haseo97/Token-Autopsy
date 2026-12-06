// Who may see the swap button, and whether it needs an explicit risk confirmation.
// Shared by the Blink metadata (GET /api/actions/autopsy) and the swap endpoint (POST /api/actions/swap).

export const SWAP_AMOUNTS_SOL = [0.05, 0.1, 0.5];
export const SWAP_MIN_SOL = 0.001;
export const SWAP_MAX_SOL = 50;

/**
 * @returns {{ allowed: boolean, reason: string|null, needsConfirm: boolean }}
 *  reason: 'honeypot' | 'no_sell_route' | 'no_route' | null
 */
export function swapPolicy(r) {
  // Official issuers (USDC, PYUSD, ...): GeckoTerminal's sellability flag reflects issuer compliance controls, not a trap.
  // (auto-detected stablecoins never carry the flag: a honeypot flag removes their exception in lib/stablecoins.js)
  if (r.gt?.honeypot === 'yes' && !(r.issuer && !r.issuer.auto)) return { allowed: false, reason: 'honeypot', needsConfirm: false };
  if (r.exit?.status === 'no_sell_route') return { allowed: false, reason: 'no_sell_route', needsConfirm: false };
  if (r.exit?.status === 'no_buy_route') return { allowed: false, reason: 'no_route', needsConfirm: false };
  const needsConfirm = r.risk?.levelKey === 'HIGH' || r.risk?.levelKey === 'CRITICAL';
  return { allowed: true, reason: null, needsConfirm };
}

export function swapPolicyText(p, r, lang) {
  const t = (id, en) => (lang === 'id' ? id : en);
  if (p.reason === 'honeypot') return t('🚫 Swap disembunyikan: token ini ditandai honeypot.', '🚫 Swap hidden: this token is flagged as a honeypot.');
  if (p.reason === 'no_sell_route') return t('🚫 Swap disembunyikan: Jupiter tidak menemukan rute untuk menjual token ini kembali.', '🚫 Swap hidden: Jupiter found no route to sell this token back.');
  if (p.reason === 'no_route') return t('Swap tidak tersedia: Jupiter tidak menemukan rute untuk token ini.', 'Swap unavailable: Jupiter found no route for this token.');
  if (p.needsConfirm) return t(`⚠️ Risiko ${r.risk.level} (${r.risk.value}/100). Centang konfirmasi sebelum swap.`, `⚠️ ${r.risk.level} risk (${r.risk.value}/100). Tick the confirmation before swapping.`);
  return null;
}
