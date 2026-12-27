// Measure a composition: per-layer features + whole-composition features. Pure functions, no DOM.
import { A, RH, SAMPLES } from "../play/model.js";
import { nearestLattice } from "../play/render.js";
import { shapeOf, sampleBits } from "./shapes.js";

export const DARK = { accent: "#e6c84f", accent2: "#4f8fe6", ink: "#e9ecef", dim: "#a9b1ba", ground: "#12151a", panel: "#1b2027" };
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
const lin = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const lumOf = (c) => { const [r, g, b] = hex(c).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const hueOf = (c) => { const [r, g, b] = hex(c), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 0.08) return -1; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return ((h * 60) + 360) % 360; };
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return "#" + x.map((v, i) => Math.round((v + (y[i] - v) * t) * 255).toString(16).padStart(2, "0")).join(""); };
export const contrastOf = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
const GW = 64;

export function backdrop(doc, pal) {
  const b = doc.bg, c = pal[b.c] || b.c || pal.panel, g = pal.ground;
  if (b.t === "solid") return c; if (b.t === "tint") return mix(g, c, b.op); if (b.t === "pattern") return mix(g, c, b.op * 0.5); return g;
}
const rotBox = (bb, k, rot, mx, my) => {
  const r = rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [px, py] of [[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]]]) { const lx = px * k * (mx ? -1 : 1), ly = py * k * (my ? -1 : 1), wx = lx * c - ly * s, wy = lx * s + ly * c; x0 = Math.min(x0, wx); x1 = Math.max(x1, wx); y0 = Math.min(y0, wy); y1 = Math.max(y1, wy); }
  return [x0, y0, x1, y1];
};

// the shape an item shows: its own, or that of its mask source (the mask source itself is not drawn)
function shapeFor(it, doc) {
  const src = it.maskBy && it.maskBy !== it.id ? doc.items.find((o) => o.id === it.maskBy) : null;
  const sh = src || it;
  if (sh.kind === "piece" || sh.kind === "pattern" || sh.kind === "emb" || sh.kind === "letter") return { sh, s: shapeOf(sh.kind, sh.ref, sh.p, sh.f), masked: !!src };
  if (sh.kind === "text") { const w = Math.max(1, [...sh.text].length) * 0.3, bb = [-w, -0.42, w, 0.42]; return { sh, s: { bits: new Uint8Array(0), bb, ang: 0.5, sym: 1, cov: 0.35, grain: 0.1, aspect: w / 0.42, ink: (2 * w) * 0.84 * 0.35, N: 0, half: 1, text: true }, masked: !!src }; }
  const h = (sh.ar || 1) / 2, bb = [-0.5, -h, 0.5, h]; // photo, panel: full rectangles
  return { sh, s: { bits: new Uint8Array(0), bb, ang: 1, sym: 2, cov: 1, grain: 1, aspect: 1 / (sh.ar || 1), ink: (sh.ar || 1), N: 0, half: 1, rect: true }, masked: !!src };
}

export function measure(doc, pal = DARK) {
  const W = doc.w, H = doc.h, GH = Math.max(16, Math.round(GW * H / W)), cw = W / GW, ch = H / GH, S = Math.min(W, H), back = backdrop(doc, pal), backL = lumOf(back);
  const srcIds = new Set(doc.items.map((i) => i.maskBy).filter(Boolean));
  const layers = [];
  const push = (it, z, virt) => {
    const { sh, s, masked } = shapeFor(it, doc), k = sh.size, bb = rotBox(s.bb, k, sh.rot, sh.mx, sh.my);
    const col = it.kind === "photo" ? "#808080" : pal[it.color] || it.color, L0 = lumOf(col), eff = lumOf(mix(back, col.startsWith("#") ? col : pal.ink, Math.min(1, it.opacity)));
    const worldInk = s.ink * k * k, cx = sh.x, cy = sh.y;
    const l = { id: it.id, z, kind: it.kind, ref: it.ref, shape: sh.kind, shapeRef: sh.ref, masked: +masked, vis: 1, sixfold: +(s.sym % 6 === 0), photo: +(it.kind === "photo"), virtual: +!!virt,
      x: cx, y: cy, size: k, rot: ((sh.rot % 360) + 360) % 360, mx: +sh.mx, my: +sh.my, op: it.opacity, blend: it.blend, color: it.color,
      ang: s.ang, sym: s.sym, cov: s.cov, grain: s.grain * k / S, aspect: s.aspect, ink: worldInk / (W * H), span: Math.max((bb[2] - bb[0]) / W, (bb[3] - bb[1]) / H),
      box: [cx + bb[0], cy + bb[1], cx + bb[2], cy + bb[3]], lum: L0, hue: hueOf(col.startsWith("#") ? col : pal.ink), contrast: contrastOf(eff, backL),
      lat: nearestLattice(doc, cx, cy).d / A, q15: Math.abs(((sh.rot % 15) + 15) % 15 > 7.5 ? 15 - (((sh.rot % 15) + 15) % 15) : ((sh.rot % 15) + 15) % 15), _s: s, _sh: sh, _it: it };
    return l;
  };
  doc.items.forEach((it, z) => { if (it.hidden || it.opacity < 0.03 || srcIds.has(it.id)) return; // invisible items are not layers
    layers.push(push(it, z + 1, false)); });
  if (doc.bg.t === "pattern") { // the background pattern counts as a layer
    const k = Math.max(W / 400, H / 260) * 1.02 * 400;
    layers.unshift(push({ id: "_bg", kind: "pattern", ref: doc.bg.pat, p: doc.bg.p, f: doc.bg.f, size: k, rot: 0, mx: false, my: false, x: W / 2, y: H / 2, color: doc.bg.c, opacity: doc.bg.op, blend: "normal", ar: 1, text: "", maskBy: "" }, 0, true));
  }
  // world raster of what each layer actually shows. A masked layer shows only where its mask shape AND its own
  // target (the photo, panel...) both have ink: that intersection is its visible coverage.
  const cover = new Map(), cellInk = (sh, s, i, j) => {
    const r = -sh.rot * Math.PI / 180, dx = (i + 0.5) * cw - sh.x, dy = (j + 0.5) * ch - sh.y; let u = (dx * Math.cos(r) - dy * Math.sin(r)) / sh.size, v = (dx * Math.sin(r) + dy * Math.cos(r)) / sh.size; if (sh.mx) u = -u; if (sh.my) v = -v;
    return s.rect ? (Math.abs(u) <= 0.5 && Math.abs(v) <= (sh.ar || 1) / 2 ? 1 : 0) : s.text ? 1 : sampleBits(s, u, v);
  };
  for (const l of layers) {
    if (l.kind === "text") continue; const m = new Uint8Array(GW * GH), s = l._s, sh = l._sh;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) m[j * GW + i] = cellInk(sh, s, i, j);
    if (l.masked) {
      const own = shapeFor({ ...l._it, maskBy: "" }, doc); let n = 0, kept = 0;
      for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const k = j * GW + i; if (!m[k]) continue; n++; if (cellInk(own.sh, own.s, i, j)) kept++; else m[k] = 0; }
      l.vis = n ? kept / n : 0; l.cov *= l.vis; l.ink *= l.vis;
    }
    cover.set(l, m);
  }
  // roles
  const fg = [];
  for (const l of layers) {
    if (l.kind === "text") l.role = "text";
    else if (l.kind === "pattern" || (l.kind === "panel" && l.span >= 0.95) || (l.kind === "photo" && !l.masked && l.span >= 0.95)) l.role = "bg";
    else { l.role = "accent"; fg.push(l); }
  }
  fg.sort((a, b) => b.ink - a.ink); if (fg[0]) fg[0].role = "hero";
  // groups of look-alikes (an array): same shape, same size within 3%. spacingCV is the variation of the minimum-spanning-tree
  // edge lengths, so two far-apart clusters (short, long, short) are not "even".
  for (const l of layers) {
    const g = layers.filter((o) => o.kind === l.kind && o.shape === l.shape && o.shapeRef === l.shapeRef && o.role !== "bg" && Math.abs(o.size - l.size) <= 0.03 * l.size);
    l.groupSize = g.length;
    if (g.length >= 3) {
      const inT = [g[0]], edges = [], rest = g.slice(1);
      while (rest.length) { let bi = 0, bd = 1e18; rest.forEach((q, qi) => inT.forEach((p) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; bi = qi; } })); edges.push(bd); inT.push(rest.splice(bi, 1)[0]); }
      const m = edges.reduce((a, b) => a + b, 0) / edges.length; l.spacingCV = m > 0 ? Math.sqrt(edges.reduce((a, b) => a + (b - m) ** 2, 0) / edges.length) / m : 1; l.spacing = m;
    } else { l.spacingCV = 9; l.spacing = 0; }
  }
  const fgL = layers.filter((l) => l.role === "hero" || l.role === "accent"), tot = GW * GH, cnt = new Uint8Array(tot);
  let cx = 0, cy = 0, n1 = 0, n2 = 0; const macro = new Float32Array(9);
  for (const l of fgL) { const m = cover.get(l); for (let k = 0; k < tot; k++) cnt[k] += m[k]; }
  for (let k = 0; k < tot; k++) if (cnt[k] > 0) { n1++; if (cnt[k] > 1) n2++; const i = k % GW, j = (k / GW) | 0; cx += i; cy += j; macro[Math.min(2, (j * 3 / GH) | 0) * 3 + Math.min(2, (i * 3 / GW) | 0)]++; }
  let mx = 0, my = 0, t180 = 0;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { if (!cnt[j * GW + i]) continue; if (cnt[j * GW + (GW - 1 - i)]) mx++; if (cnt[(GH - 1 - j) * GW + i]) my++; if (cnt[(GH - 1 - j) * GW + (GW - 1 - i)]) t180++; }
  const mcell = tot / 9; let occ = 0; macro.forEach((v) => { if (v / mcell >= 0.04) occ++; });
  const bgL = layers.filter((l) => l.role === "bg"), bgInk = (() => { const u = new Uint8Array(tot); for (const l of bgL) { const m = cover.get(l); for (let k = 0; k < tot; k++) u[k] |= m[k]; } let a = 0; for (let k = 0; k < tot; k++) a += u[k]; return a / tot; })();
  const hero = layers.find((l) => l.role === "hero");
  if (hero) { // contrast against what is really under the hero: lower layers composited cell by cell (blend modes ignored)
    const hm = cover.get(hero), under = layers.filter((l) => l.z < hero.z && l.role !== "text"), hcol = hero.photo || hero.masked ? "#808080" : pal[hero.color] || hero.color; let acc = 0, n = 0;
    for (let k = 0; k < tot; k++) { if (!hm[k]) continue; let c = hex(back); for (const u of under) if (cover.get(u)[k]) { const uc = hex(u.photo ? "#808080" : pal[u.color] || u.color); c = c.map((v, i) => v + (uc[i] - v) * Math.min(1, u._it.opacity)); }
      const bl = lumOf("#" + c.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")), hc = hex(hcol), e = c.map((v, i) => v + (hc[i] - v) * Math.min(1, hero.op)), el = lumOf("#" + e.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")); acc += contrastOf(el, bl); n++; }
    if (n) hero.contrast = acc / n;
  }
  const second = fgL.filter((l) => l !== hero).sort((a, b) => b.ink - a.ink)[0];
  const sil = new Set(fgL.map((l) => l.shape + ":" + l.shapeRef)), cols = new Set(fgL.map((l) => l.color)), inkSum = fgL.reduce((a, l) => a + l.ink * l.op, 0) || 1;
  const d = {
    inkShare: n1 / tot, overlapShare: n1 ? n2 / n1 : 0, bgInk, occupancy: occ / 9, fgCount: fgL.length, layerCount: layers.length,
    balance: n1 ? Math.hypot((cx / n1 + 0.5) / GW - 0.5, (cy / n1 + 0.5) / GH - 0.5) : 1, // centroid offset from the centre, as a fraction of the canvas size
    heroDominance: hero ? (second ? Math.min(9, hero.ink / Math.max(1e-6, second.ink)) : 9) : 0,
    heroSpan: hero ? hero.span : 0, margin: hero ? Math.min(hero.box[0], hero.box[1], W - hero.box[2], H - hero.box[3]) / S : 0,
    silhouettes: sil.size, colors: cols.size, accentShare: fgL.filter((l) => l.color === "accent" || l.color === "accent2").reduce((a, l) => a + l.ink * l.op, 0) / inkSum,
    rotOff: fgL.reduce((a, l) => Math.max(a, l.q15), 0), latShare: fgL.length ? fgL.filter((l) => l.lat < 0.12).length / fgL.length : 0,
    photoShare: fgL.filter((l) => l.photo).length / Math.max(1, fgL.length), textCount: layers.filter((l) => l.role === "text").length,
    mirrorX: n1 ? mx / n1 : 0, mirrorY: n1 ? my / n1 : 0, turn180: n1 ? t180 / n1 : 0, canvasAspect: W / H, backLum: backL, GW, GH,
  };
  return { layers, d, cover, doc, pal, S };
}

// ---- pair helpers (silhouette distance, angle relations) ----
export const silDist = (a, b) => Math.hypot(a.ang - b.ang, (a.cov - b.cov) * 1.2, (Math.log2(a.sym) - Math.log2(b.sym)) / 3.6, Math.min(2, Math.abs(Math.log(a.aspect / b.aspect))) / 1.5, (a.kind === b.kind && a.shapeRef === b.shapeRef) ? 0 : 0.12);
export const period = (a) => 360 / Math.max(1, a.sym);
export const offset = (a, b) => { const p = period(a); const o = ((b.rot - a.rot) % p + p) % p; return o; };
