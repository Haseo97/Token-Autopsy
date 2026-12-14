// Small UI motion helpers (no library), shared by / and /blink. All motion lives in style.css;
// this file only (re)starts it. Every helper leaves the final content in place immediately or within
// 600 ms, never loops, and does nothing when the user prefers reduced motion.
(function (g) {
  const mq = g.matchMedia ? g.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => !!(mq && mq.matches);

  /** Count a number from 0 up to `to` in `ms` (ease-out). The final value is the accessible label from the start. */
  function countUp(el, to, ms = 600, onFrame) {
    if (!el) return;
    const final = Math.round(Number(to) || 0);
    el.setAttribute('aria-label', String(final));
    clearTimeout(el._motionTimer);
    if (el._motionRaf) cancelAnimationFrame(el._motionRaf);
    const done = () => { el.textContent = String(final); if (onFrame) onFrame(1); };
    if (reduced() || final === 0 || document.hidden) return done();
    const t0 = performance.now();
    const lo = Math.min(0, final), hi = Math.max(0, final);
    const step = (now) => {
      // rAF passes the frame's start time, which can be slightly *before* t0: clamp, or a negative p
      // makes the cubic ease negative and the number dips below 0 (e.g. "-5" on the way to 26)
      const p = Math.min(1, Math.max(0, (now - t0) / ms));
      const e = 1 - Math.pow(1 - p, 3); // ease-out cubic, no overshoot
      el.textContent = String(Math.min(hi, Math.max(lo, Math.round(final * e))));
      if (onFrame) onFrame(e);
      if (p < 1) el._motionRaf = requestAnimationFrame(step);
    };
    el.textContent = '0';
    el._motionRaf = requestAnimationFrame(step);
    // safety net: background tabs pause requestAnimationFrame; never leave a partial number on screen
    el._motionTimer = setTimeout(done, ms + 80);
  }

  /** Fade + rise the given elements one after another (40 ms apart, capped so the last one starts within 280 ms). */
  function enter(list) {
    const els = Array.from(list || []).filter((e) => e && e.offsetParent !== null);
    if (reduced()) return;
    els.forEach((e, i) => {
      e.classList.remove('m-enter');
      e.style.setProperty('--m-i', String(Math.min(i, 7)));
    });
    void document.body.offsetWidth; // restart the animation on re-render
    els.forEach((e) => e.classList.add('m-enter'));
  }

  /** Fill the sell/buy bars inside `root` once that card scrolls into view. The container is observed, not the
   *  bars: a bar clipped to 0 width never counts as visible, so observing it would never fire. */
  let io = null;
  function revealBars(root) {
    root = root || document.body;
    const bars = Array.from(root.querySelectorAll('.sp-bar'));
    if (!bars.length) return;
    if (reduced() || !('IntersectionObserver' in g)) { bars.forEach((b) => b.classList.add('m-in')); return; }
    io = io || new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        en.target.querySelectorAll('.sp-bar.m-wait').forEach((b) => b.classList.add('m-in'));
        io.unobserve(en.target);
      }
    }, { threshold: 0.2 });
    bars.forEach((b) => { b.classList.remove('m-in'); b.classList.add('m-wait'); });
    io.unobserve(root);
    io.observe(root);
  }

  // iOS only applies :active (press feedback) when a touch listener exists.
  document.addEventListener('touchstart', () => {}, { passive: true });

  g.Motion = { countUp, enter, revealBars, reduced };
})(window);
