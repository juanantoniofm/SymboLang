// Generator: choose rules (from a ruleset), run their `gen` ops to build candidate compositions, check them
// against every followed rule, keep the best. Everything is seeded: same seed + same choices = same result.
import { newItem, newDoc, ORDER, PATTERNS, EMB, LETTERS, A, RH, SAMPLES, uid, clamp } from "../play/model.js";
import { shapeOf } from "./shapes.js";
import { measure, DARK } from "./measure.js";
import { sampleParams, checkRule, parseSelector, selMatch, envFor, defaultParams, FN } from "./rules.js";
import { compile, evaluate, names } from "./expr.js";

export function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const POOL = { piece: ORDER, pattern: PATTERNS, emb: EMB, letter: LETTERS };
const PHASE = { frame: 0, role: 1, array: 2, twin: 2, nest: 2, maskphoto: 2, mirror: 3, snap: 4, fit: 5 };
const INK_COLORS = ["accent", "accent2", "ink", "dim"];

export function generate(lib, opts = {}) {
  const seed = opts.seed ?? Math.floor(Math.random() * 1e9), rng = mulberry32(seed), N = opts.candidates ?? 24;
  const byId = Object.fromEntries(lib.rules.map((r) => [r.id, r]));
  const rs = opts.ruleset ? lib.rulesets.find((s) => s.id === opts.ruleset) : null;
  const bans = new Set(opts.bans || []), pins = (opts.pins || []).filter((id) => byId[id] && !bans.has(id));
  const base = (rs?.base || []).filter((id) => byId[id] && !bans.has(id));
  const pool = (opts.rules || rs?.rules || lib.rules.map((r) => r.id)).filter((id) => byId[id] && !bans.has(id) && !base.includes(id));
  // 1. pick the rules to follow: pinned ones first, then random ones from the ruleset up to k
  const k = Math.min(pool.length, opts.k ?? (rs?.k ? Math.round(rs.k[0] + rng() * (rs.k[1] - rs.k[0])) : 3));
  const chosen = [...new Set(pins.filter((id) => !base.includes(id)))];
  const rest = pool.filter((id) => !chosen.includes(id)).map((id) => [rng(), id]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  while (chosen.length < k && rest.length) chosen.push(rest.shift());
  // 2. avoid: each chosen, unpinned rule is deliberately dropped with probability `avoid` (explore what breaking it does)
  const avoided = [], followed = [...base];
  for (const id of chosen) { if (!pins.includes(id) && rng() < (opts.avoid ?? 0)) avoided.push(id); else followed.push(id); }
  // 3. candidates. Pinned rules are hard requirements: keep drawing candidates (up to 8x) until one meets them all.
  const hard = followed.filter((id) => pins.includes(id)), rank = (c) => [c.hardMet === hard.length ? 1 : 0, c.hardMet, c.score];
  const better = (a, b) => { const x = rank(a), y = rank(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
  let best = null;
  for (let c = 0; c < (hard.length ? N * 8 : N); c++) {
    if (c >= N && best.hardMet === hard.length) break;
    const crng = mulberry32(Math.floor(rng() * 4294967296));
    const params = {}; for (const id of followed) params[id] = sampleParams(byId[id], crng, opts.fixed?.[id]);
    const doc = build(followed.map((id) => byId[id]), params, crng, opts.size || { w: 960, h: 600 });
    const M = measure(doc, opts.palette || DARK);
    const checks = followed.map((id) => checkRule(byId[id], M, params[id]));
    const wsum = followed.reduce((a, id) => a + (byId[id].weight ?? 1), 0) || 1;
    const score = followed.reduce((a, id, i) => a + (byId[id].weight ?? 1) * checks[i].sat, 0) / wsum;
    const hardMet = hard.filter((id) => checks[followed.indexOf(id)].sat >= 0.95).length, cand = { doc, params, score, M, checks, hardMet };
    if (!best || better(cand, best)) best = cand;
  }
  const unsatisfied = hard.filter((id) => best.checks[followed.indexOf(id)].sat < 0.95);
  const report = lib.rules.map((r) => { const inPlay = followed.includes(r.id); const p = inPlay ? best.params[r.id] : defaultParams(r); const ch = inPlay ? best.checks[followed.indexOf(r.id)] : checkRule(r, best.M, p); return { ...ch, name: r.name, state2: ch.state, params: p, status: inPlay ? (base.includes(r.id) ? "base" : "followed") : avoided.includes(r.id) ? "avoided" : "free", unmet: unsatisfied.includes(r.id) }; });
  return { doc: best.doc, seed, ruleset: opts.ruleset || null, followed, base, avoided, chosen, unsatisfied, params: best.params, score: best.score, report, M: best.M };
}

// ---------------- building one candidate ----------------
function build(rules, params, rng, size) {
  const W = size.w, H = size.h, S = Math.min(W, H), P = { W, H, S, rng, roles: {}, order: [], frame: null, items: [], doc: newDoc("land") };
  P.doc.w = W; P.doc.h = H;
  const ops = [];
  for (const r of rules) for (const op of r.gen || []) ops.push({ op, id: r.id, p: params[r.id] || {}, t: rng() });
  ops.sort((a, b) => PHASE[a.op.op] - PHASE[b.op.op] || a.t - b.t);
  let mat = false;
  const materialise = () => { if (mat) return; mat = true; if (!P.roles.hero) declare(P, "hero", {}, {}); for (const name of ["bg", "hero", ...P.order.filter((n) => n !== "bg" && n !== "hero")]) if (P.roles[name]) place(P, name); };
  for (const o of ops) {
    if (PHASE[o.op.op] >= 2) materialise();
    if (o.op.when && !whenOk(o, P)) continue;
    const ph = PHASE[o.op.op];
    OPS[o.op.op](P, o.op, o.p);
    if (P.items.some((i) => !Number.isFinite(i.x + i.y + i.size + i.rot))) throw new Error(`rule ${o.id}, op ${o.op.op}: produced a non-finite number ${JSON.stringify(P.items.find((i) => !Number.isFinite(i.x + i.y + i.size + i.rot)))}`);
  }
  materialise();
  P.doc.items = P.items.map((i) => i);
  return P.doc;
}

// gen guards: params and functions; with group/count/adjacent/visible_overlap the guard can look at the plan so far through `hero`, `bg`, `accent`
const PRIM = ["group", "count", "adjacent", "visible_overlap"];
function whenOk(o, P) {
  const ast = compile(o.op.when);
  try {
    if (![...names(ast).calls].some((c) => PRIM.includes(c))) return !!evaluate(ast, { get: (n) => o.p[n], call: (n, a) => FN[n](...a) });
    const M = measure({ ...P.doc, items: P.items }), bind = {}; for (const r of ["hero", "bg", "accent"]) { const l = M.layers.find((x) => x.role === r); if (l) bind[r] = l; }
    return !!evaluate(ast, envFor(M, o.p, bind));
  } catch (e) { if (typeof process !== "undefined" && process.env.DESIGN_RULES_DEBUG) console.error("when:", e.message); return false; }
}

// ---- value resolution inside ops ----
const rv = (P, v, p) => {
  if (v === undefined || v === null) return v;
  if (typeof v === "string" && v[0] === "$") return p[v.slice(1)];
  if (Array.isArray(v) && v.length === 2 && typeof v[0] !== "object") { const lo = rv(P, v[0], p), hi = rv(P, v[1], p); return typeof lo === "number" ? lo + P.rng() * (hi - lo) : lo; }
  if (v && typeof v === "object" && v.oneOf) { const x = v.oneOf[Math.floor(P.rng() * v.oneOf.length)]; return rv(P, x, p); }
  return v;
};
const pick = (rng, a) => a[Math.floor(rng() * a.length)];
const wh = (P, w, p) => (w ? (Array.isArray(w) ? w : [w]).flatMap((s) => parseSelector(s).map((c) => resolveClause(P, c, p))) : []);
function resolveClause(P, c, p) {
  let v = c.v;
  if (typeof v === "string" && v[0] === "$") v = p[v.slice(1)];
  else if (typeof v === "string" && v[0] === "@") { const [role, field] = v.slice(1).split("."); const it = P.roles[role]?.item; v = it ? (field === "sym" ? shapeOf(it.kind, it.ref, it.p, it.f).sym : field === "ang" ? shapeOf(it.kind, it.ref, it.p, it.f).ang : it[field]) : 1; }
  return { ...c, v };
}
const shapeFields = (kind, ref, p, f) => { const s = shapeOf(kind, ref, p, f); return { ang: s.ang, sym: s.sym, sixfold: +(s.sym % 6 === 0), cov: s.cov, aspect: s.aspect, ugrain: s.grain, kind, ref, p, f }; };

function pickShape(P, spec, p) {
  const kinds = spec.kinds?.length ? spec.kinds : ["piece"]; let bestV = 1e9, best = null;
  for (let t = 0; t < 160; t++) {
    const kind = pick(P.rng, kinds), ref = pick(P.rng, POOL[kind]);
    const pr = spec.p || [0.2, 1], fr = spec.f || [0.1, 0.9], pp = Math.round((pr[0] + P.rng() * (pr[1] - pr[0])) * 20) / 20, ff = Math.round((fr[0] + P.rng() * (fr[1] - fr[0])) * 20) / 20;
    const fld = shapeFields(kind, ref, pp, ff); let viol = 0;
    for (const c of spec.where) { if (!selMatch([c], fld)) viol += 1 + Math.abs((+fld[c.f] || 0) - (+c.v || 0)); }
    if (viol === 0) return { kind, ref, p: pp, f: ff };
    if (viol < bestV) { bestV = viol; best = { kind, ref, p: pp, f: ff }; }
  }
  return best;
}

// ---- role declaration / placement ----
function declare(P, as, op, p) {
  let s = P.roles[as]; if (!s) { s = P.roles[as] = { kinds: null, where: [], size: null }; P.order.push(as); }
  if (op.kinds) s.kinds = s.kinds ? s.kinds.filter((k) => op.kinds.includes(k)) : [...op.kinds]; if (s.kinds && !s.kinds.length) s.kinds = [...op.kinds];
  s.where.push(...wh(P, op.where, p));
  for (const key of ["size", "p", "f"]) if (op[key]) { const r = [rv(P, op[key][0], p), rv(P, op[key][1], p)]; s[key] = s[key] && Math.max(s[key][0], r[0]) <= Math.min(s[key][1], r[1]) ? [Math.max(s[key][0], r[0]), Math.min(s[key][1], r[1])] : r; }
  // values are resolved here, with the declaring rule's own parameters
  if (op.rot) s.rot = op.rot.map((r) => rv(P, r, p));
  if (op.at) s.at = typeof op.at === "object" ? { x: op.at.x && [rv(P, op.at.x[0], p), rv(P, op.at.x[1], p)], y: op.at.y && [rv(P, op.at.y[0], p), rv(P, op.at.y[1], p)] } : op.at;
  for (const key of ["color", "opacity", "blend"]) if (op[key] !== undefined) s[key] = rv(P, op[key], p);
  for (const key of ["mx", "cover"]) if (op[key] !== undefined) s[key] = op[key];
  return s;
}
const defaultKinds = { hero: ["piece", "piece", "piece", "emb", "letter"], bg: ["pattern"] };
function place(P, as) {
  const s = P.roles[as], p = {}, W = P.W, H = P.H, S = P.S;
  const spec = { kinds: s.kinds || defaultKinds[as] || ["piece"], where: s.where, p: s.p, f: s.f };
  const sh = pickShape(P, spec, p), u = shapeOf(sh.kind, sh.ref, sh.p, sh.f), bw = u.bb[2] - u.bb[0], bh = u.bb[3] - u.bb[1];
  let size, x, y;
  if (s.cover) size = Math.max(W / bw, H / bh) * (1 + 0.04 * P.rng());
  else { const frac = s.size ? s.size[0] + P.rng() * (s.size[1] - s.size[0]) : as === "hero" ? 0.5 + 0.25 * P.rng() : 0.25; size = (frac * S) / Math.max(bw, bh); }
  const at = s.at || "center";
  if (at === "center" || s.cover) { x = W / 2; y = H / 2; } else { x = W * (at.x ? at.x[0] + P.rng() * (at.x[1] - at.x[0]) : 0.5); y = H * (at.y ? at.y[0] + P.rng() * (at.y[1] - at.y[0]) : 0.5); }
  const cx = (u.bb[0] + u.bb[2]) / 2, cy = (u.bb[1] + u.bb[3]) / 2; // put the ink box on the target, not the item origin
  const rot = s.rot ? pick(P.rng, s.rot) : 0, rr = (rot * Math.PI) / 180;
  const ox = (cx * Math.cos(rr) - cy * Math.sin(rr)) * size, oy = (cx * Math.sin(rr) + cy * Math.cos(rr)) * size;
  const color = s.color ? s.color : as === "bg" ? "dim" : as === "hero" ? pick(P.rng, ["accent", "accent", "ink"]) : "accent2";
  const it = newItem(sh.kind, sh.ref, { x: Math.round((x - ox) * 10) / 10, y: Math.round((y - oy) * 10) / 10, size: Math.round(size), p: sh.p, f: sh.f, rot, color, opacity: s.opacity ?? (as === "bg" ? 0.2 : 1), blend: s.blend || "normal", mx: !!s.mx });
  s.item = it; s.box = { cx: x, cy: y, w: bw * size, h: bh * size };
  P.items.push(it);
}
const cloneItem = (it, o = {}) => ({ ...it, id: uid(), ...o });
const otherColor = (P, c) => pick(P.rng, INK_COLORS.filter((k) => k !== c));

const OPS = {
  frame(P, op, p) {
    const t = rv(P, op.t, p) || "solid", c = rv(P, op.color, p) || "panel";
    Object.assign(P.doc.bg, { t, c, op: op.opacity ? rv(P, op.opacity, p) : 0.14 });
  },
  role(P, op, p) { declare(P, op.as, op, p); },
  array(P, op, p) {
    const hero = P.roles.hero, n = Math.round(rv(P, op.n, p)), shape = rv(P, op.shape, p) || "line", dir = rv(P, op.dir, p) ?? 0, step = rv(P, op.step, p) ?? 2;
    const spec = { kinds: op.kinds || ["piece"], where: wh(P, op.where || ["ang<=0.45"], p) }, sh = pickShape(P, spec, p), u = shapeOf(sh.kind, sh.ref, sh.p, sh.f);
    const bw = u.bb[2] - u.bb[0], bh = u.bb[3] - u.bb[1], pitch = step * A;
    const frac = rv(P, op.extent, p) ?? 0.2; let size = (frac * P.S) / Math.max(bw, bh);
    let ringR = 0;
    if (shape === "ring") {
      ringR = (rv(P, op.radius, p) ?? 0.32) * P.S;
      if (hero) { const ext = Math.max(hero.box.w, hero.box.h), f = Math.min(1, (2 * ringR) / 1.3 / ext); if (f < 1) { hero.item.size = Math.round(hero.item.size * f); hero.item.x = Math.round(hero.box.cx + (hero.item.x - hero.box.cx) * f); hero.item.y = Math.round(hero.box.cy + (hero.item.y - hero.box.cy) * f); hero.box.w *= f; hero.box.h *= f; } }
    }
    const gap = shape === "ring" ? 2 * ringR * Math.sin(Math.PI / n) : pitch;
    size = Math.min(size, (gap * 0.92) / Math.max(bw, bh)); // neighbours never overlap unless the rule says so
    const color = rv(P, op.color, p) || otherColor(P, hero?.item.color), cx = hero ? hero.box.cx : P.W / 2, cy = hero ? hero.box.cy : P.H / 2, a0 = ((dir % 360) * Math.PI) / 180;
    for (let i = 0; i < n; i++) {
      let x, y;
      if (shape === "ring") { const a = a0 + (i * 2 * Math.PI) / n; x = cx + ringR * Math.cos(a); y = cy + ringR * Math.sin(a); }
      else { const t = (i - (n - 1) / 2) * pitch; x = cx + t * Math.cos(a0); y = cy + t * Math.sin(a0); }
      const rot = op.turn ? (rv(P, op.turn, p) * i) % 360 : 0;
      P.items.push(newItem(sh.kind, sh.ref, { x: Math.round(x), y: Math.round(y), size: Math.round(size), p: sh.p, f: sh.f, rot, color, opacity: rv(P, op.opacity, p) ?? 1 }));
    }
    if (op.behind && hero) { const top = P.items.filter((i) => i === hero.item || i.id === hero.item.maskBy); P.items = P.items.filter((i) => !top.includes(i)).concat(top); } // subject stays on top
  },
  twin(P, op, p) {
    const h = P.roles[op.of || "hero"]; if (!h || h.masked) return;
    const off = rv(P, op.turn, p) ?? 30, c = op.color === "other" || !op.color ? otherColor(P, h.item.color) : rv(P, op.color, p);
    P.items.push(cloneItem(h.item, { rot: ((h.item.rot + off) % 360), color: c, opacity: rv(P, op.opacity, p) ?? 0.85, blend: rv(P, op.blend, p) || "normal", size: Math.round(h.item.size * (rv(P, op.scale, p) ?? 1)) }));
  },
  nest(P, op, p) {
    const h = P.roles[op.of || "hero"]; if (!h || h.masked) return;
    const n = Math.round(rv(P, op.n, p) ?? 1), r = rv(P, op.ratio, p) ?? 0.5; let prev = h.item;
    for (let i = 1; i <= n; i++) {
      let ref = { kind: prev.kind, ref: prev.ref, p: prev.p, f: prev.f };
      if (op.where) { const sp = { kinds: op.kinds || ["piece"], where: wh(P, op.where, p) }; ref = pickShape(P, sp, p); }
      const u = shapeOf(ref.kind, ref.ref, ref.p, ref.f), pu = shapeOf(h.item.kind, h.item.ref, h.item.p, h.item.f);
      // same ink centre as the hero, scaled by r^i
      const k = (h.item.size * (u.bb[2] - u.bb[0] ? (pu.bb[2] - pu.bb[0]) / (u.bb[2] - u.bb[0]) : 1)) * r ** i, ucx = (u.bb[0] + u.bb[2]) / 2, ucy = (u.bb[1] + u.bb[3]) / 2, rot = (h.item.rot + (rv(P, op.turn, p) ?? 0) * i) % 360, rr = (rot * Math.PI) / 180;
      const it = newItem(ref.kind, ref.ref, { x: Math.round(h.box.cx - (ucx * Math.cos(rr) - ucy * Math.sin(rr)) * k), y: Math.round(h.box.cy - (ucx * Math.sin(rr) + ucy * Math.cos(rr)) * k), size: Math.round(k), p: ref.p, f: ref.f, rot, color: i % 2 ? (op.color ? rv(P, op.color, p) : otherColor(P, h.item.color)) : h.item.color, opacity: rv(P, op.opacity, p) ?? 1 });
      P.items.push(it); prev = it;
    }
  },
  maskphoto(P, op, p) {
    const h = P.roles.hero; if (!h) return;
    const spec = { kinds: op.kinds || ["emb", "letter"], where: [...h.where, ...wh(P, op.where, p)], p: op.p || [0.75, 1], f: h.f }, sh = pickShape(P, spec, p), u = shapeOf(sh.kind, sh.ref, sh.p, sh.f);
    const bw = u.bb[2] - u.bb[0], bh = u.bb[3] - u.bb[1], frac = rv(P, op.size, p) ?? 0.7, size = Math.min((frac * P.S) / Math.max(bw, bh), (P.W * 0.92) / bw, (P.H * 0.92) / bh);
    const cx = (u.bb[0] + u.bb[2]) / 2, cy = (u.bb[1] + u.bb[3]) / 2, gx = P.W / 2 - cx * size, gy = P.H / 2 - cy * size;
    const src = newItem(sh.kind, sh.ref, { x: Math.round(gx), y: Math.round(gy), size: Math.round(size), p: sh.p, f: sh.f, color: "ink" });
    const sid = pick(P.rng, Object.keys(SAMPLES)), ar = SAMPLES[sid].ar, w = Math.max(bw * size, (bh * size) / ar) * 1.08;
    const photo = newItem("photo", sid, { x: P.W / 2, y: P.H / 2, size: Math.round(w), ar, maskBy: src.id, maskMode: "clip" });
    P.items = P.items.filter((i) => i !== h.item); P.items.push(src, photo); h.item = photo; h.box = { cx: P.W / 2, cy: P.H / 2, w: bw * size, h: bh * size }; h.masked = true;
  },
  mirror(P, op, p) {
    const cx = P.W / 2, add = [];
    for (const it of P.items) { if (it.kind === "pattern" || it.kind === "panel" || it.maskBy || Math.abs(it.x - cx) < 3) continue; add.push(cloneItem(it, { x: Math.round(2 * cx - it.x), mx: !it.mx, rot: (360 - it.rot) % 360 })); }
    P.items.push(...add);
  },
  snap(P, op, p) {
    const cx = P.W / 2, cy = P.H / 2;
    for (const it of P.items) { if (it.kind === "pattern" || it.kind === "photo" || it.maskBy) continue; const j = Math.round((it.y - cy) / RH), off = (((j % 2) + 2) % 2) * A / 2, i = Math.round((it.x - cx - off) / A); it.x = cx + i * A + off; it.y = cy + j * RH; }
  },
  fit(P, op, p) {
    const target = [rv(P, op.to[0], p), rv(P, op.to[1], p)], ast = compile(op.measure), role = P.roles.hero;
    const group = () => (op.scale === "all" ? P.items.filter((i) => i.kind !== "pattern" && !(i.kind === "photo" && !i.maskBy)) : P.items.filter((i) => i === role?.item || (role?.item.maskBy && i.id === role.item.maskBy)));
    const centre = op.scale === "all" ? [P.W / 2, P.H / 2] : [role?.box.cx ?? P.W / 2, role?.box.cy ?? P.H / 2];
    const scale = (f) => { for (const it of group()) { it.size = Math.round(clamp(it.size * f, 20, 3000)); it.x = Math.round(centre[0] + (it.x - centre[0]) * f); it.y = Math.round(centre[1] + (it.y - centre[1]) * f); } };
    for (let k = 0; k < 6; k++) {
      const M = measure({ ...P.doc, items: P.items }), v = evaluate(ast, { get: (n) => M.d[n], call: () => 0 });
      if (v >= target[0] && v <= target[1]) break;
      const t = v < target[0] ? target[0] + (target[1] - target[0]) * 0.3 : target[1];
      scale(clamp(Math.pow(t / Math.max(v, 1e-4), op.pow ?? 0.5), 0.6, 1.8));
    }
    const mg = rv(P, op.margin, p); if (mg) for (let k = 0; k < 4; k++) { const M = measure({ ...P.doc, items: P.items }); if (M.d.margin >= mg) break; scale(clamp(1 - (mg - M.d.margin) * 2.2, 0.6, 0.98)); }
  },
};
