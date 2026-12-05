// Where the notes of the "Recent sell pressure" card go. Pure function, no DOM, no i18n:
// loaded as a classic script in the browser (window.spNoteLayout) and imported by test/score.test.mjs.
//
// Returns { top: [...], h1: [...], h6: [...] } with items
//   { kind: 'reason', reason: 'busy' | 'thin' | 'disagree' }
//   { kind: 'sample', trades, minutes, sold, bought }   (only for 'busy': USD from the fetched trades, not a total)
// Rules: a reason shared by 1h and 6h is shown once, above the windows; different reasons go under their window.
// Nothing is ever listed twice in one card.
(function (g) {
  function spNoteLayout(sp) {
    const out = { top: [], h1: [], h6: [] };
    if (!sp || sp.skipped) return out;
    const reason = (w) => (w && w.ratioBy === 'count' ? w.fallbackReason || null : null);
    const sample = (w) => ({
      kind: 'sample', trades: sp.tradesAnalyzed,
      minutes: w.sampleUsd ? w.sampleUsd.minutes : null, sold: w.sampleUsd ? w.sampleUsd.sold : 0, bought: w.sampleUsd ? w.sampleUsd.bought : 0,
    });
    const r1 = reason(sp.h1);
    const r6 = reason(sp.h6);
    if (r1 && r1 === r6) {
      out.top.push({ kind: 'reason', reason: r1 });
      // when both windows are 'busy', both see the same fetched trades: one sample line is enough
      if (r1 === 'busy' && sp.h6.sampleUsd) out.top.push(sample(sp.h6));
      return out;
    }
    for (const [k, r] of [['h1', r1], ['h6', r6]]) {
      if (!r) continue;
      out[k].push({ kind: 'reason', reason: r });
      if (r === 'busy' && sp[k].sampleUsd) out[k].push(sample(sp[k]));
    }
    return out;
  }
  g.spNoteLayout = spNoteLayout;
})(typeof window !== 'undefined' ? window : globalThis);
