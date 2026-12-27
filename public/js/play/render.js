// Markup builders shared by the live canvas and the exports. Strings in, strings out.
import { pieces, toD } from "../symbolang-geo.js";
import { NAMES, EMB_NAMES, LETTER_NAMES, SAMPLES, A, RH } from "./model.js";

export const NS = "http://www.w3.org/2000/svg";
const VARS = { accent: "--accent", accent2: "--accent-2", ink: "--text", dim: "--muted", ground: "--ground", panel: "--panel" };
const FALLBACK = { accent: "#e6c84f", accent2: "#4f8fe6", ink: "#e9ecef", dim: "#a9b1ba", ground: "#12151a", panel: "#1b2027" };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const ax = (v) => Math.round(100 + v * 800);
const r = (v) => Math.round(v * 100) / 100;

export function resolveColors() {
  const cs = getComputedStyle(document.documentElement), o = {};
  for (const k in VARS) o[k] = cs.getPropertyValue(VARS[k]).trim() || FALLBACK[k];
  return o;
}
export const colorCss = (key, ctx) => (key[0] === "#" ? key : ctx.res ? ctx.res[key] : `var(${VARS[key]})`);

export const hasPhase = (it) => !(it.kind === "emb" || (it.kind === "letter" && it.ref === "G"));
export const hasForm = (it) => !(it.kind === "letter" && "NSEW".includes(it.ref));
export const isGeo = (it) => it.kind === "piece" || it.kind === "pattern";
export const geoK = (it) => it.size / (it.kind === "pattern" ? 400 : 200);
export const itemLabel = (it) => ({
  piece: NAMES[it.ref], pattern: "Pattern " + NAMES[it.ref], emb: "Emblem " + (EMB_NAMES[it.ref] || it.ref), letter: "Letter " + it.ref + " (" + (LETTER_NAMES[it.ref] || "") + ")",
  text: "Text: " + (it.text || "(empty)").slice(0, 18), photo: "Photo " + (SAMPLES[it.ref]?.name || ""), panel: "Panel",
}[it.kind] || it.kind).trim();

const polyCache = new Map();
export function polysOf(it) {
  const key = it.kind + it.ref + "|" + it.p.toFixed(3) + "|" + it.f.toFixed(3);
  let v = polyCache.get(key);
  if (!v) { v = pieces[it.ref](it.p, it.f); if (polyCache.size > 400) polyCache.clear(); polyCache.set(key, v); }
  return v;
}

// Local box [x0,y0,x1,y1] of an item, centred on its origin, before mirror/rotate.
export function localBox(it) {
  if (isGeo(it)) {
    const k = geoK(it); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of polysOf(it)) for (const q of p) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
    if (x0 > x1) return [-10, -10, 10, 10];
    return [x0 * k, y0 * k, x1 * k, y1 * k];
  }
  if (it.kind === "emb" || it.kind === "letter") { const h = 0.37 * it.size, w = (it.kind === "emb" ? 0.45 : 0.37) * it.size; return [-w, -h, w, h]; }
  if (it.kind === "text") { const w = Math.max(1, [...it.text].length) * 0.3 * it.size; return [-w, -0.42 * it.size, w, 0.42 * it.size]; }
  const w = it.size / 2, h = w * it.ar; return [-w, -h, w, h];
}

export const xform = (it) => `translate(${r(it.x)} ${r(it.y)}) rotate(${r(it.rot)}) scale(${it.mx ? -1 : 1} ${it.my ? -1 : 1})`;
const fvs = (it) => `'wght' ${hasPhase(it) ? ax(it.p) : 500},'MORF' ${hasForm(it) ? ax(it.f) : 500}`;

export function photoSrc(it, ctx) {
  if (ctx.photoHref) return ctx.photoHref(it.ref);
  if (SAMPLES[it.ref]) return SAMPLES[it.ref].src;
  return ctx.photos?.[it.ref] || "";
}

// The item's own art, in local coordinates. fill overrides the colour (mask source).
function inner(it, ctx, fill) {
  const c = fill || colorCss(it.color, ctx);
  switch (it.kind) {
    case "piece": case "pattern":
      return `<path transform="scale(${r(geoK(it))})" d="${toD(polysOf(it))}" fill-rule="nonzero" style="fill:${c}"/>`;
    case "emb": case "letter": case "text": {
      const txt = it.kind === "text" ? it.text : it.ref;
      return `<text x="0" y="${r(0.35 * it.size)}" text-anchor="middle" font-size="${r(it.size)}" style="font-family:${it.kind === 'text' && !it.sym ? 'ui-sans-serif,system-ui,sans-serif' : 'SymbolLang,ui-monospace,monospace'};${it.kind === 'text' && !it.sym ? '' : `font-variation-settings:${fvs(it)};`}fill:${c}">${esc(txt)}</text>`;
    }
    case "photo": {
      const w = it.size, h = w * it.ar, src = photoSrc(it, ctx);
      if (!src) return `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="none" stroke="${ctx.res ? ctx.res.dim : "currentColor"}" stroke-dasharray="6 6"/><text y="4" text-anchor="middle" font-size="14" style="fill:${ctx.res ? ctx.res.dim : "currentColor"}">photo not in this link</text>`;
      return `<image href="${esc(src)}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" preserveAspectRatio="none"/>`;
    }
    case "panel": {
      const w = it.size, h = w * it.ar;
      return `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" style="fill:${c}"/>`;
    }
  }
  return "";
}

export function maskSources(doc) {
  const ids = new Set(doc.items.map((i) => i.id)), s = new Set();
  doc.items.forEach((i) => { if (i.maskBy && i.maskBy !== i.id && ids.has(i.maskBy)) s.add(i.maskBy); });
  return s;
}

export function itemGroup(it, doc, ctx, srcs) {
  const isSrc = srcs.has(it.id);
  if (!ctx.live && (it.hidden || isSrc)) return "";
  const masked = it.maskBy && it.maskBy !== it.id && doc.items.some((o) => o.id === it.maskBy);
  const st = `opacity:${it.opacity};mix-blend-mode:${it.blend}${it.hidden ? ";display:none" : ""}`;
  let body = "";
  if (isSrc) {
    // mask source: not drawn, only a dashed box so you can still find and move it
    if (ctx.live) { const [a, b, c, d] = localBox(it); body = `<rect class="srcbox" x="${r(a)}" y="${r(b)}" width="${r(c - a)}" height="${r(d - b)}"/>`; }
  } else body = inner(it, ctx);
  let hit = "";
  if (ctx.live) { const [a, b, c, d] = localBox(it); hit = `<rect class="hit" x="${r(a)}" y="${r(b)}" width="${r(c - a)}" height="${r(d - b)}"/>`; }
  const aria = ctx.live ? ` tabindex="0" role="button" aria-label="${esc(itemLabel(it))}${it.locked ? ", locked" : ""}"` : "";
  return `<g class="it${it.locked ? " locked" : ""}" data-id="${it.id}"${aria}${masked ? ` mask="url(#mk-${it.id})"` : ""} style="${st}"><g class="t" transform="${xform(it)}">${body}${hit}</g></g>`;
}

export function maskDefs(doc, ctx) {
  let s = "";
  for (const it of doc.items) {
    if (!it.maskBy || it.maskBy === it.id) continue;
    const src = doc.items.find((o) => o.id === it.maskBy); if (!src) continue;
    const luma = it.maskMode === "luma";
    s += `<mask id="mk-${it.id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${doc.w}" height="${doc.h}"><g data-m="${src.id}" transform="${xform(src)}" ${luma ? `style="opacity:${src.opacity}"` : ""}>${inner(src, ctx, luma ? null : "#fff")}</g></mask>`;
  }
  return s;
}

export function bgMarkup(doc, ctx) {
  const { w, h, bg } = doc, c = colorCss(bg.c, ctx), g = colorCss("ground", ctx);
  if (bg.t === "none") return "";
  if (bg.t === "solid") return `<rect width="${w}" height="${h}" style="fill:${c}"/>`;
  if (bg.t === "tint") return `<rect width="${w}" height="${h}" style="fill:${g}"/><rect width="${w}" height="${h}" style="fill:${c};opacity:${bg.op}"/>`;
  const k = Math.max(w / 400, h / 260) * 1.02, polys = pieces[bg.pat](bg.p, bg.f);
  return `<rect width="${w}" height="${h}" style="fill:${g}"/><path transform="translate(${w / 2} ${h / 2}) scale(${r(k)})" d="${toD(polys)}" fill-rule="nonzero" style="fill:${c};opacity:${bg.op}"/>`;
}

// Hex lattice: pointy hexes centred on lattice points, origin at the canvas centre.
export function latticeDefs(doc) {
  const R = A / Math.sqrt(3), H = A * Math.sqrt(3);
  const hex = (cx, cy) => "M" + [0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 6 + i * Math.PI / 3; return r(cx + R * Math.cos(a)) + " " + r(cy + R * Math.sin(a)); }).join("L") + "Z";
  const d = [[0, 0], [A, 0], [0, H], [A, H], [A / 2, H / 2]].map(([x, y]) => hex(x, y)).join("");
  const dots = [[0, 0], [A / 2, H / 2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3"/>`).join("");
  return `<pattern id="lat" width="${A}" height="${r(H)}" patternUnits="userSpaceOnUse" patternTransform="translate(${doc.w / 2} ${doc.h / 2})"><path d="${d}" fill="none" stroke-width="1" vector-effect="non-scaling-stroke"/>${dots}</pattern>`;
}
export function nearestLattice(doc, x, y) {
  const cx = doc.w / 2, cy = doc.h / 2, j0 = Math.round((y - cy) / RH);
  let best = null, bd = 1e12;
  for (let j = j0 - 1; j <= j0 + 1; j++) {
    const off = (((j % 2) + 2) % 2) * A / 2, i = Math.round((x - cx - off) / A);
    const px = cx + i * A + off, py = cy + j * RH, d = (px - x) ** 2 + (py - y) ** 2;
    if (d < bd) { bd = d; best = [px, py]; }
  }
  return { x: best[0], y: best[1], d: Math.sqrt(bd) };
}

export const FONT_FACE = (url) => `@font-face{font-family:SymbolLang;src:url(${url}) format("truetype");font-weight:100 900}`;

// Whole composition as a standalone SVG string (exports and copy).
export function docSvg(doc, ctx) {
  const srcs = maskSources(doc);
  const uses = doc.items.some((i) => !i.hidden && !srcs.has(i.id) && (i.kind === "emb" || i.kind === "letter" || (i.kind === "text" && i.sym)))
    || doc.items.some((i) => srcs.has(i.id) && (i.kind === "emb" || i.kind === "letter" || (i.kind === "text" && i.sym)));
  const style = uses && ctx.fontUrl ? `<style>${FONT_FACE(ctx.fontUrl)}</style>` : "";
  const defs = maskDefs(doc, ctx);
  const body = doc.items.map((it) => itemGroup(it, doc, ctx, srcs)).join("");
  return `<svg xmlns="${NS}" viewBox="0 0 ${doc.w} ${doc.h}" width="${doc.w}" height="${doc.h}" style="isolation:isolate">${style}${defs ? `<defs>${defs}</defs>` : ""}${bgMarkup(doc, ctx)}${body}</svg>`;
}
