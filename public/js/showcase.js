// SymboLang showcase. Scroll drives Phase and Form. No framework, no scroll listener:
// one rAF loop reads layout only for units near the viewport and skips idle frames.
// Curve rule: every effect completes inside the middle 60 percent of the viewport.
//   pinned unit: the first 20 and last 20 percent of the pin range are rest states.
//   flowing unit: starts when the unit top reaches 80 percent of the viewport height,
//   done when the unit centre reaches 50 percent.
// Geometry comes from symbolang-geo.js (read-only). Needs http(s), not file://.
let geo;
try {
  geo = await import('./symbolang-geo.js');
} catch (e) {
  const txt = await fetch(new URL('./symbolang-geo.mjs', import.meta.url)).then((r) => r.text());
  const u = URL.createObjectURL(new Blob([txt], { type: 'text/javascript' }));
  geo = await import(u);
  URL.revokeObjectURL(u);
}
const { pieces, toD } = geo;

const C = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const L = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const root = document.documentElement;
// ?still forces the reduced-motion layout, handy for checking it without changing OS settings.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || location.search.includes('still');

function draw(r, name, p, f) {
  const k = Math.round(p * 100) + ',' + Math.round(f * 100);
  r.querySelectorAll(`[data-piece="${name}"]`).forEach((el) => {
    if (el._k === k) return;
    el._k = k;
    el.setAttribute('d', toD(pieces[name](p, f)));
  });
}
function out(r, key, v) {
  const el = r && r.querySelector(`[data-out="${key}"]`);
  if (el && el.textContent !== String(v)) el.textContent = v;
}
const axis = (v) => Math.round(100 + v * 800);

/* Each fx: fn(scope, t, readScope). t is already eased and 0..1. */
const fx = {
  // Real font. Emblems ignore wght, so Form alone moves them.
  form(r, t, ro) {
    r.querySelectorAll('.g').forEach((g, i) => {
      g.style.setProperty('--m', axis(C(t * 1.25 - i * 0.125)));
    });
    out(ro, 'm', axis(t));
  },
  // First half Phase, second half Form. Real glyph and two geometry pieces share the same numbers.
  phase(r, t, ro) {
    const p = C(t / 0.5);
    const f = C((t - 0.5) / 0.5);
    const form = L(0.1, 1, f);
    const g = r.querySelector('.g2');
    if (g) {
      g.style.setProperty('--w', axis(p));
      g.style.setProperty('--m', axis(form));
    }
    draw(r, 'budA', L(0.04, 1, p), form);
    draw(r, 'seal', p, form);
    out(ro, 'p', axis(p));
    out(ro, 'f', axis(form));
  },
  // Classic symbols: first half Phase (wght), second half Form (MORF). All letters share the numbers.
  classic(r, t, ro) {
    const p = C(t / 0.5), f = L(0.1, 1, C((t - 0.5) / 0.5));
    r.querySelectorAll('.gc').forEach((g) => { g.style.setProperty('--w', axis(p)); g.style.setProperty('--m', axis(f)); });
    out(ro, 'p', axis(p)); out(ro, 'f', axis(f));
  },
  // The font as the mask. Form moves, each emblem a little behind the one before.
  gmask(r, t, ro) {
    const sp = [...r.querySelectorAll('.field span')];
    sp.forEach((s, i) => s.style.setProperty('--m', axis(C(t * 1.3 - (i / sp.length) * 0.3))));
    out(ro, 'm', axis(t));
  },
  // Cubes: covering 0 at p=0, 96 percent at p=.5, f=.95. Phase saturates at .5.
  pattern(r, t) {
    draw(r, 'cubes', 0.5 * t, L(0.55, 0.95, t));
  },
  bA(r, t) { draw(r, 'cubes', 0.5 * t, L(0.6, 0.95, t)); },
  bB(r, t) { draw(r, 'tessera', t, L(0.5, 1, t)); },
  bC(r, t) { draw(r, 'cubes', 0.5 * t, 0.5); },
  set(r, t) {
    r.querySelectorAll('li').forEach((li, i) => {
      const name = li.querySelector('[data-piece]').dataset.piece;
      const p = C(t * 1.4 - i * 0.012);
      const f = 0.5 + 0.5 * Math.sin(t * 6 + i * 0.9);
      draw(li, name, L(0.1, 1, p), f);
    });
  },
};

/* Units: a pinned section or any element carrying data-fx. */
const units = [...document.querySelectorAll('[data-fx]')].map((el) => {
  const pin = el.hasAttribute('data-pin');
  return {
    el, pin, fn: fx[el.dataset.fx],
    scope: pin ? el.querySelector('.stage') : el,
    // Tiles use the rect of the tile; pinned sections use the section; stages use themselves.
    src: el,
  };
});

function progress(u, vh) {
  const r = u.src.getBoundingClientRect();
  if (u.pin) {
    const k = C(-r.top / Math.max(1, r.height - vh));
    return ease(C((k - 0.2) / 0.6));
  }
  const c = r.top + r.height / 2, S = 0.8 * vh + r.height / 2, E = 0.5 * vh;
  return ease(C((S - c) / (S - E)));
}

/* ---- Seal as chapters ---- */
const chap = document.querySelector('[data-chapters]');
const chapters = chap ? [...chap.querySelectorAll('.ch')] : [];
const marker = chap && chap.querySelector('.marker');
let chapLast = -1;
function updateChapters(vh) {
  if (!chap) return;
  const cr = chap.getBoundingClientRect();
  if (cr.bottom < -vh || cr.top > vh * 2) return;
  const line = vh * 0.6;
  let n = 0, cur = 0;
  chapters.forEach((c, i) => {
    const r = c.getBoundingClientRect();
    if (r.top < line) n = i + 1;
    if (r.top < vh * 0.5) cur = i;
  });
  chapters.forEach((c, i) => c.classList.toggle('on', i === cur));
  if (n === chapLast) return;
  chapLast = n;
  draw(marker, 'seal', n / 6, 0.1);
  out(marker, 'n', Math.max(1, n));
  out(marker, 't', chapters[Math.max(0, n - 1)].dataset.title);
}

/* Theme: nothing is drawn with a literal colour, so a swatch change needs no redraw. */

if (reduce) {
  // Still states that keep the idea: the same art cloned at three moments, no pinning, no loop.
  root.classList.add('reduced');
  units.forEach((u) => {
    const ts = (u.el.dataset.static || '.5').split(',').map(Number);
    const host = u.scope.querySelector('.art');
    if (!host || ts.length === 1) { u.fn(u.scope, ts[0], u.scope); return; }
    const set = document.createElement('div');
    set.className = 'art-set';
    host.replaceWith(set);
    ts.forEach((t, i) => {
      let node = host;
      if (i > 0) {
        const html = host.outerHTML.replace(/id="([^"]+)"/g, `id="$1-c${i}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-c${i})`);
        const tpl = document.createElement('template');
        tpl.innerHTML = html;
        node = tpl.content.firstElementChild;
        node.querySelectorAll('[data-piece]').forEach((e) => { e._k = null; });
      }
      set.appendChild(node);
      u.fn(node, t, null);
    });
    // Readouts only: draw into a throwaway node so the clones keep their own states.
    u.fn(document.createElement('div'), ts[1] ?? ts[0], u.scope);
  });
  // Pinned units that hold their art inside .stage but not as .art (none left). Chapters stay functional.
  const vh = innerHeight;
  let last = -1;
  const tick = () => {
    if (scrollY !== last) { last = scrollY; updateChapters(innerHeight); }
    requestAnimationFrame(tick);
  };
  chapters.length && (draw(marker, 'seal', 1 / 6, 0.1), requestAnimationFrame(tick));
  root.style.setProperty('--scroll', 0);
} else {
  let last = -1, lw = 0, lh = 0, dirty = true;
  addEventListener('resize', () => { dirty = true; }, { passive: true });
  function frame() {
    const y = scrollY, vh = innerHeight;
    if (y !== last || vh !== lh || innerWidth !== lw || dirty) {
      last = y; lh = vh; lw = innerWidth; dirty = false;
      const total = root.scrollHeight - vh;
      root.style.setProperty('--scroll', total > 0 ? (y / total).toFixed(4) : 0);
      for (const u of units) {
        const r = u.src.getBoundingClientRect();
        if (r.bottom < -vh * 0.5 || r.top > vh * 1.5) continue;
        u.fn(u.scope, progress(u, vh), u.scope);
      }
      updateChapters(vh);
    }
    requestAnimationFrame(frame);
  }
  units.forEach((u) => u.fn(u.scope, 0, u.scope));
  requestAnimationFrame(frame);
}
