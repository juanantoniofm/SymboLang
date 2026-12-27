// Design-rules DSL: load, validate, and check rules against a measurement (see docs/design-rules/README.md).
import { compile, evaluate, names, NA } from "./expr.js";
import { silDist, offset, period } from "./measure.js";

export const LAYER_FIELDS = ["x", "y", "z", "size", "rot", "mx", "my", "op", "ang", "sym", "cov", "grain", "aspect", "ink", "span", "lat", "q15", "lum", "hue", "contrast", "groupSize", "spacingCV", "spacing", "masked", "photo", "virtual", "sixfold", "vis"];
const STR_FIELDS = ["role", "kind", "ref", "shape", "shapeRef", "color", "blend"];
export const DOC_FIELDS = ["inkShare", "overlapShare", "bgInk", "occupancy", "fgCount", "layerCount", "balance", "heroDominance", "heroSpan", "margin", "silhouettes", "colors", "accentShare", "rotOff", "latShare", "photoShare", "textCount", "canvasAspect", "backLum", "mirrorX", "mirrorY", "turn180"];
export const FN = {
  abs: Math.abs, min: Math.min, max: Math.max, sqrt: Math.sqrt, log2: Math.log2, pow: Math.pow, round: Math.round, floor: Math.floor,
  clamp: (x, a, b) => Math.max(a, Math.min(b, x)), mod: (x, m) => (m ? ((x % m) + m) % m : NaN), if: (c, a, b) => (c ? a : b),
  step: (x, s) => { const m = ((x % s) + s) % s; return Math.min(m, s - m); },   // distance from x to the nearest multiple of s
};
// pair / group functions: name -> [arity, impl(M, ...args)]
const PAIR = {
  silDist: (M, a, b) => silDist(a, b),
  turn: (M, a, b) => (((b.rot - a.rot) % 360) + 360) % 360,                    // plain turn of b relative to a, degrees
  offset: (M, a, b) => offset(a, b),                                            // turn of b relative to a, in degrees, modulo a's symmetry period
  period: (M, a) => period(a),
  centerDist: (M, a, b) => Math.hypot(a.x - b.x, a.y - b.y) / Math.max(a.size, b.size, 1),
  sizeRatio: (M, a, b) => Math.max(a.size, b.size) / Math.max(1e-6, Math.min(a.size, b.size)),
  sameRef: (M, a, b) => +(a.shape === b.shape && a.shapeRef === b.shapeRef),
  hueDiff: (M, a, b) => (a.hue < 0 || b.hue < 0 ? 0 : Math.min(Math.abs(a.hue - b.hue), 360 - Math.abs(a.hue - b.hue))) / 180,
  lumDiff: (M, a, b) => Math.abs(a.lum - b.lum),
  overlap: (M, a, b) => { const A = M.cover.get(a._l || a), B = M.cover.get(b._l || b); if (!A || !B) return 0; let i = 0, n = 0; for (let k = 0; k < A.length; k++) { if (A[k]) n++; if (A[k] && B[k]) i++; } return n ? i / n : 0; },
  rotDev: (M, s) => M.layers.filter((l) => l.role === "hero" || l.role === "accent").reduce((m, l) => Math.max(m, FN.step(l.rot, s)), 0),
};
// group / adjacency primitives. group(a) is an array of layers (the look-alikes of a: same shape, size within 3%).
const isGroupMate = (a, o) => o.kind === a.kind && o.shape === a.shape && o.shapeRef === a.shapeRef && o.role !== "bg" && Math.abs(o.size - a.size) <= 0.03 * a.size;
const gap = (a, b) => Math.hypot(Math.max(0, a.box[0] - b.box[2], b.box[0] - a.box[2]), Math.max(0, a.box[1] - b.box[3], b.box[1] - a.box[3]));
Object.assign(PAIR, {
  group: (M, a) => M.layers.filter((o) => isGroupMate(a, o)),
  count: (M, g) => (Array.isArray(g) ? g.length : NaN),
  adjacent: (M, a, b) => +(gap(a, b) <= 0.1 * Math.min(Math.max(a.box[2] - a.box[0], a.box[3] - a.box[1]), Math.max(b.box[2] - b.box[0], b.box[3] - b.box[1]))), // boxes touch, overlap, or are within 10% of the smaller one
  // cells where both have (visible) ink and no third opaque layer drawn above both hides them, as a share of the smaller layer
  visible_overlap: (M, a, b) => {
    const A = M.cover.get(a), B = M.cover.get(b), top = Math.max(a.z, b.z), above = M.layers.filter((o) => o !== a && o !== b && o.z > top && o.role !== "text" && o._it.opacity >= 0.95 && o.blend === "normal" && M.cover.get(o));
    let na = 0, nb = 0, i = 0; for (let k = 0; k < A.length; k++) { if (A[k]) na++; if (B[k]) nb++; if (A[k] && B[k] && !above.some((o) => M.cover.get(o)[k])) i++; }
    const d = Math.min(na, nb); return d ? i / d : 0;
  },
});
export const FUNCS = [...Object.keys(FN), ...Object.keys(PAIR), ...LAYER_FIELDS];

export function envFor(M, params, bind = {}) {
  return {
    get: (n) => (n === "NA" ? NA : n in bind ? bind[n] : n in params ? params[n] : n in M.d ? M.d[n] : undefined),
    call: (n, args) => {
      if (n in FN) return FN[n](...args);
      if (n in PAIR) return PAIR[n](M, ...args);
      if (LAYER_FIELDS.includes(n)) { const l = args[0]; if (!l || typeof l !== "object") throw new Error(`${n}() needs a layer`); return l[n]; }
      throw new Error(`unknown function ${n}()`);
    },
  };
}

// selector: "role=bg,ang>=0.7,groupSize>=3"  -> [{f, op, v}]   (v may be a number, a word, or $param)
const SEL = /^\s*([A-Za-z_]\w*)\s*(<=|>=|!=|=|<|>)\s*([$@]?[\w.\-]+)\s*$/;
export function parseSelector(src) {
  if (!src) return [];
  return String(src).split(",").map((c) => { const m = SEL.exec(c); if (!m) throw new Error(`selector: cannot read "${c}"`); const [, f, op, v] = m; return { f, op, v: v[0] === "$" ? v : isNaN(+v) ? v : +v }; });
}
export function selMatch(clauses, o, params = {}) {
  return clauses.every(({ f, op, v }) => {
    const x = o[f]; let y = typeof v === "string" && v[0] === "$" ? params[v.slice(1)] : v;
    if (x === undefined) return false;
    switch (op) { case "=": return typeof x === "number" && typeof y === "number" ? x === y : String(x) === String(y); case "!=": return String(x) !== String(y); case "<": return x < y; case ">": return x > y; case "<=": return x <= y; case ">=": return x >= y; }
    return false;
  });
}

// ---- validation: returns a list of error strings (empty = ok) ----
export function validateRule(r, lib = {}) {
  const e = [], at = (m) => e.push(`${r.id || "?"}: ${m}`);
  if (!/^[a-z][a-z0-9-]*$/.test(r.id || "")) at("id must be kebab-case");
  for (const k of ["name", "meaning", "measure", "want"]) if (!r[k]) at(`missing ${k}`);
  const params = r.params || {}, vars = Object.keys(r.select || {}).filter((k) => k !== "where");
  for (const [k, p] of Object.entries(params)) if (!(("oneOf" in p) || (typeof p.min === "number" && typeof p.max === "number" && typeof p.def === "number" && p.min <= p.def && p.def <= p.max))) at(`param ${k} needs min<=def<=max or oneOf`);
  try { for (const [k, s] of Object.entries(r.select || {})) if (k !== "where") parseSelector(s); } catch (x) { at(x.message); }
  const check = (src, what, extra = []) => {
    try { const n = names(compile(String(src)));
      n.ids.forEach((id) => { if (id !== "NA" && !extra.includes(id) && !(id in params) && !vars.includes(id) && !DOC_FIELDS.includes(id)) at(`${what}: unknown name "${id}"`); });
      n.calls.forEach((c) => { if (!FUNCS.includes(c)) at(`${what}: unknown function ${c}()`); });
    } catch (x) { at(`${what}: ${x.message}`); }
  };
  if (r.measure) check(r.measure, "measure");
  if (r.select?.where) check(r.select.where, "select.where");
  for (const k of ["min", "max", "soft"]) if (r.want && r.want[k] !== undefined) { check(r.want[k], "want." + k); try { if (names(compile(String(r.want[k]))).ids.has("NA")) at(`want.${k}: NA is only allowed in measure`); } catch {} }
  if (r.want && r.want.min === undefined && r.want.max === undefined) at("want needs min and/or max");
  if (vars.length > 2) at("select: at most two variables");
  for (const op of r.gen || []) {
    if (!OPS.includes(op.op)) at(`gen: unknown op "${op.op}"`);
    if (op.when) check(op.when, "gen.when", ["hero", "bg", "accent"]);
    for (const k of ["where", "whereOther"]) if (op[k]) try { (Array.isArray(op[k]) ? op[k] : [op[k]]).forEach((s) => parseSelector(s)); } catch (x) { at(x.message); }
  }
  return e;
}
export const OPS = ["frame", "role", "array", "twin", "nest", "maskphoto", "mirror", "snap", "fit"];
export function validateLibrary(lib) {
  const e = [], ids = new Set();
  (lib.rules || []).forEach((r) => { if (ids.has(r.id)) e.push(`duplicate rule id ${r.id}`); ids.add(r.id); e.push(...validateRule(r)); });
  (lib.rulesets || []).forEach((s) => { for (const id of [...(s.rules || []), ...(s.base || [])]) if (!ids.has(id)) e.push(`ruleset ${s.id}: unknown rule ${id}`); if (!s.id || !s.name) e.push("ruleset needs id and name"); });
  return e;
}

// sample a rule's parameters (rng: () => 0..1); `fixed` overrides
export function sampleParams(rule, rng, fixed = {}) {
  const o = {};
  for (const [k, p] of Object.entries(rule.params || {})) {
    if (k in fixed) { o[k] = fixed[k]; continue; }
    if (p.oneOf) o[k] = p.oneOf[Math.floor(rng() * p.oneOf.length)];
    else { let v = p.min + rng() * (p.max - p.min); if (p.step) v = Math.round(v / p.step) * p.step; o[k] = Math.round(v * 1000) / 1000; }
  }
  return o;
}
export const defaultParams = (rule) => Object.fromEntries(Object.entries(rule.params || {}).map(([k, p]) => [k, p.oneOf ? p.oneOf[0] : p.def]));

// ---- checking ----
function bounds(rule, env) {
  const w = rule.want, lo = w.min !== undefined ? evaluate(compile(String(w.min)), env) : -Infinity, hi = w.max !== undefined ? evaluate(compile(String(w.max)), env) : Infinity;
  const ref = Math.max(Math.abs(Number.isFinite(lo) ? lo : 0), Math.abs(Number.isFinite(hi) ? hi : 0), 0.1);
  const soft = w.soft !== undefined ? evaluate(compile(String(w.soft)), env) : Math.max(0.05, 0.35 * ref);
  return { lo, hi, soft };
}
const satOf = (v, { lo, hi, soft }) => (!Number.isFinite(v) || Number.isNaN(lo) || Number.isNaN(hi) || Number.isNaN(soft) ? 0 : v >= lo && v <= hi ? 1 : Math.max(0, 1 - (v < lo ? lo - v : v - hi) / soft));

// -> { id, state: "ok"|"na", value, sat, lo, hi, bind }
export function checkRule(rule, M, params = defaultParams(rule)) {
  const sel = Object.entries(rule.select || {}).filter(([k]) => k !== "where").map(([k, s]) => [k, parseSelector(s)]), guard = rule.select?.where ? compile(rule.select.where) : null;
  const pool = (cl) => M.layers.filter((l) => selMatch(cl, l, params));
  const out = { id: rule.id, state: "ok", value: null, sat: 0, lo: null, hi: null, bind: null };
  let cands;
  if (sel.length === 0) cands = [{}];
  else if (sel.length === 1) cands = pool(sel[0][1]).map((a) => ({ [sel[0][0]]: a }));
  else { cands = []; const A = pool(sel[0][1]), B = pool(sel[1][1]); for (const a of A) for (const b of B) if (a !== b) cands.push({ [sel[0][0]]: a, [sel[1][0]]: b }); }
  if (guard) cands = cands.filter((bind) => { try { return !!evaluate(guard, envFor(M, params, bind)); } catch { return false; } });
  if (!cands.length) { out.state = "na"; return out; }
  const ast = compile(rule.measure), all = rule.quantifier === "all"; let best = null;
  let err = null;
  for (const bind of cands) {
    const env = envFor(M, params, bind); let v, b;
    try { v = evaluate(ast, env); if (v === NA) continue; if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`measure gave ${String(v)}`); b = bounds(rule, env); if (Number.isNaN(b.lo) || Number.isNaN(b.hi)) throw new Error("want is not a number"); }
    catch (e) { err = e.message; continue; } // garbage is not "does not apply": it counts as a failed binding
    const s = satOf(v, b), cand = { v, s, b, bind };
    if (!best || (all ? s < best.s : s > best.s)) best = cand;
  }
  if (!best && err) { out.state = "error"; out.error = err; return out; }
  if (!best) { out.state = "na"; return out; }
  out.value = best.v; out.sat = best.s; out.lo = best.b.lo; out.hi = best.b.hi; out.bind = Object.fromEntries(Object.entries(best.bind).map(([k, l]) => [k, l.id]));
  return out;
}
