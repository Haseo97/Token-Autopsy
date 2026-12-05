// Injected into every recorded page (Playwright addInitScript). Visual helpers only; never changes data.
//   __v.cursor(x, y, ms)    move the fake cursor (eased)
//   __v.click(x, y)         small click ripple at (x, y)
//   __v.scrollTo(y, ms)     eased window scroll (default 800 ms)
//   __v.zoom(el, s, ms)     smooth zoom of the page around an element (max 1.3, 600 ms); __v.zoom(null) resets
// The overlay lives on <html>, outside <body>, so zooming the body never scales the cursor.
(() => {
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // ease-in-out cubic, no overshoot
  const tween = (ms, fn) => new Promise((res) => {
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / ms);
      fn(ease(p));
      if (p < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
  let cur = null;
  let pos = { x: 640, y: 420 };
  function ensure() {
    if (cur) return;
    document.documentElement.style.scrollBehavior = 'auto';
    const st = document.createElement('style');
    st.textContent = `
      #__cur{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:26px;height:26px;
        filter:drop-shadow(0 2px 3px rgba(0,0,0,.55));will-change:transform}
      .__rip{position:fixed;z-index:2147483646;pointer-events:none;width:34px;height:34px;margin:-17px 0 0 -17px;
        border-radius:50%;border:2px solid rgba(255,255,255,.95);background:rgba(155,140,255,.25);
        animation:__rip 380ms ease-out forwards}
      @keyframes __rip{from{transform:scale(.35);opacity:1}to{transform:scale(1.25);opacity:0}}
      body.__zoom{transition:transform 600ms cubic-bezier(.22,.61,.36,1);will-change:transform}
      #__mask{position:fixed;inset:0;z-index:2147483645;pointer-events:none;opacity:0;transition:opacity 600ms ease-out}
      #__mask.on{opacity:1}
      .__focus{outline:2px solid rgba(155,140,255,.85);outline-offset:4px;border-radius:12px;transition:outline-color 600ms ease-out}`;
    document.documentElement.appendChild(st);
    // while zoomed, rows that cross the frame edge fade into the page background instead of being sliced
    const bg = [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.documentElement).backgroundColor]
      .find((c) => c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') || '#0b0a14';
    const mask = document.createElement('div');
    mask.id = '__mask';
    mask.style.background = `linear-gradient(to bottom, ${bg} 0, ${bg} 6px, transparent 72px, transparent calc(100% - 96px), ${bg} calc(100% - 6px), ${bg} 100%),`
      + `linear-gradient(to right, ${bg} 0, ${bg} 4px, transparent 64px, transparent calc(100% - 64px), ${bg} calc(100% - 4px), ${bg} 100%)`;
    document.documentElement.appendChild(mask);
    cur = document.createElement('div');
    cur.id = '__cur';
    cur.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l16 9.5-7 1.6-3.6 6.9z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(cur);
    place();
  }
  const place = () => { cur.style.transform = `translate(${pos.x - 4}px, ${pos.y - 2}px)`; };
  window.__v = {
    show(x = 640, y = 420) { pos = { x, y }; ensure(); place(); },
    async cursor(x, y, ms = 450) {
      ensure();
      const a = { ...pos };
      await tween(ms, (e) => { pos = { x: a.x + (x - a.x) * e, y: a.y + (y - a.y) * e }; place(); });
    },
    click(x = pos.x, y = pos.y) {
      ensure();
      const r = document.createElement('div');
      r.className = '__rip';
      r.style.left = `${x}px`; r.style.top = `${y}px`;
      document.documentElement.appendChild(r);
      cur.animate([{ scale: 1 }, { scale: 0.85 }, { scale: 1 }], { duration: 160, easing: 'ease-out' });
      setTimeout(() => r.remove(), 420);
    },
    async scrollTo(y, ms = 800) {
      const a = window.scrollY;
      const max = document.documentElement.scrollHeight - innerHeight;
      const b = Math.max(0, Math.min(max, y));
      await tween(ms, (e) => window.scrollTo(0, a + (b - a) * e));
    },
    /** y that puts the element's center at the given fraction of the viewport height */
    centerY(el, frac = 0.45) { const r = el.getBoundingClientRect(); return window.scrollY + r.top + r.height / 2 - innerHeight * frac; },
    /**
     * Zoom so `el` is fully visible and centered above the caption area: scale = min(maxScale, what fits), never
     * more than 1.3. Wide elements get a subtle zoom plus a highlight ring instead of being sliced by the frame.
     */
    zoom(el, maxScale = 1.3, ms = 600) {
      ensure();
      const b = document.body;
      const mask = document.getElementById('__mask');
      b.classList.add('__zoom');
      b.style.transitionDuration = `${ms}ms`;
      if (mask) mask.style.transitionDuration = `${ms}ms`;
      document.querySelectorAll('.__focus').forEach((x) => x.classList.remove('__focus'));
      if (!el) { b.style.transform = 'none'; if (mask) mask.classList.remove('on'); return 1; }
      const prev = b.style.transform; b.style.transition = 'none'; b.style.transform = 'none'; // measure unzoomed
      const r = el.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      b.style.transform = prev; void b.offsetWidth; b.style.transition = '';
      const W = innerWidth, H = innerHeight - 96; // keep the bottom 96 px for the caption pill
      const s = Math.max(1, Math.min(1.3, maxScale, (W - 120) / r.width, (H - 70) / r.height));
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const tx = W / 2 - br.left - s * (cx - br.left), ty = H / 2 + 8 - br.top - s * (cy - br.top);
      b.style.transformOrigin = '0 0';
      b.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
      el.classList.add('__focus');
      if (mask) mask.classList.add('on');
      return s;
    },
    center(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
  };
})();
