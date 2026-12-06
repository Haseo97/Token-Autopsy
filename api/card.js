// GET /api/card?s=72&l=TINGGI&sym=XYZ&a=LIBRA%2084%25&o=rug  -> SVG share/Blink card
import { send } from '../lib/http.js';

// truncate first, then escape: slicing after escaping could cut "&lt;" in half and break the SVG
const esc = (s = '') => String(s).slice(0, 40).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
const COLOR = { LOW: '#22c55e', MEDIUM: '#eab308', HIGH: '#f97316', CRITICAL: '#ef4444', RENDAH: '#22c55e', SEDANG: '#eab308', TINGGI: '#f97316', KRITIS: '#ef4444' };
// Neutral outcome words (no PUMPED / RUGGED hype).
const OUT = {
  id: { rug: 'runtuh', bleed: 'memudar', chaos: 'bergejolak', pump: 'bertahan' },
  en: { rug: 'collapsed', bleed: 'faded', chaos: 'volatile', pump: 'survived' },
};

export default function handler(req, res) {
  try {
    const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    const hasScore = q.s !== undefined && q.s !== '';
    const s = Math.max(0, Math.min(100, Number(q.s) || 0));
    const level = esc(q.l || '');
    const c = COLOR[q.k] || COLOR[q.l] || '#a78bfa';
    const id = q.lang === 'id';
    const angle = (s / 100) * 2 * Math.PI;
    const R = 120, cx = 300, cy = 270;
    const x = cx + R * Math.sin(angle), y = cy - R * Math.cos(angle);
    const arc = s >= 100 ? `M ${cx} ${cy - R} A ${R} ${R} 0 1 1 ${cx - 0.01} ${cy - R}` : `M ${cx} ${cy - R} A ${R} ${R} 0 ${s > 50 ? 1 : 0} 1 ${x} ${y}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b0b14"/><stop offset="1" stop-color="#1a1033"/></linearGradient></defs>
<rect width="600" height="600" fill="url(#g)"/>
<text x="300" y="70" fill="#e9e6ff" font-family="Inter,Segoe UI,Arial" font-size="30" font-weight="800" text-anchor="middle">🔬 TOKEN AUTOPSY</text>
<text x="300" y="104" fill="#9b93c9" font-family="Inter,Segoe UI,Arial" font-size="18" text-anchor="middle">${hasScore ? esc(q.sym) : 'Risk score + historical analog · Solana'}</text>
<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#2a2347" stroke-width="22"/>
${hasScore ? `<path d="${arc}" fill="none" stroke="${c}" stroke-width="22" stroke-linecap="round"/>` : ''}
<text x="${cx}" y="${cy + 22}" fill="#fff" font-family="Inter,Segoe UI,Arial" font-size="${hasScore ? 78 : 60}" font-weight="800" text-anchor="middle">${hasScore ? s : '?'}</text>
<text x="${cx}" y="${cy + 56}" fill="${c}" font-family="Inter,Segoe UI,Arial" font-size="22" font-weight="700" text-anchor="middle">${hasScore ? level : 'paste mint address'}</text>
${q.a ? `<text x="300" y="470" fill="#8c84b8" font-family="Inter,Segoe UI,Arial" font-size="16" text-anchor="middle">${id ? 'Pola mirip' : 'Similar pattern'}: ${esc(String(q.a).replace(/\s*\d+%$/, ''))}${OUT[id ? 'id' : 'en'][q.o] ? ` (${OUT[id ? 'id' : 'en'][q.o]})` : ''}</text>` : ''}
<text x="300" y="560" fill="#8c84b8" font-family="Inter,Segoe UI,Arial" font-size="16" text-anchor="middle">Data by CoinGecko API · Solana</text>
</svg>`;
    res.statusCode = 200;
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.end(svg);
  } catch (e) {
    send(res, 500, { error: e.message });
  }
}
