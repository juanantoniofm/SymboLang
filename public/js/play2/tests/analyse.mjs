// Analysis: measure the shapes and the shipped starters, to mine rules from. Run via docs/design-rules/run.sh analyse
import { ORDER, PATTERNS, EMB, LETTERS } from "../../play/model.js";
import { STARTERS } from "../../play/starters.js";
import { shapeOf } from "../shapes.js";
import { measure } from "../measure.js";
const f = (v, n = 2) => (typeof v === "number" ? v.toFixed(n) : v);
console.log("== shapes at p=0.5 f=0.5 (ang, sym, cov, aspect, grain) and heavy p=1");
for (const [k, list] of [["piece", ORDER], ["pattern", PATTERNS], ["emb", EMB], ["letter", LETTERS]]) for (const r of list) {
  const s = shapeOf(k, r, 0.5, 0.5), h = shapeOf(k, r, 1, 0.5);
  console.log(k.padEnd(8), r.padEnd(8), "ang", f(s.ang), "sym", s.sym, "cov", f(s.cov), "asp", f(s.aspect), "grain", f(s.grain, 3), "| heavy cov", f(h.cov), "ang", f(h.ang));
}
console.log("\n== starters");
for (const st of STARTERS) {
  const d = st.make(), M = measure(d), L = M.layers.filter((l) => l.role !== "text");
  const ratios = L.length > 1 ? L.map((l) => l.size).sort((a, b) => b - a).map((s, i, a) => (i ? f(a[i - 1] / s) : null)).filter(Boolean).join(" ") : "-";
  console.log(st.id.padEnd(20), "layers", L.length, "ink", f(M.d.inkShare), "dom", f(M.d.heroDominance), "bal", f(M.d.balance), "concentric", L.length > 1 ? f(Math.max(...L.map((l) => Math.hypot(l.x - L[0].x, l.y - L[0].y)))) + "px" : "-", "size-ratios", ratios, "colors", M.d.colors, "lat", f(M.d.latShare), "rotOff", f(M.d.rotOff, 1), "mirX", f(M.d.mirrorX));
}

console.log("\n== symmetry order of pieces over a (p,f) grid");
for (const r of ORDER) { const o = new Set(); for (const p of [0.1, 0.5, 0.9]) for (const f of [0.1, 0.5, 0.9]) o.add(shapeOf("piece", r, p, f).sym); console.log(r.padEnd(8), [...o].sort((a, b) => a - b).join(","), " ang range", [0.1, 0.5, 0.9].map((p) => shapeOf("piece", r, p, 0.5).ang.toFixed(2)).join("/")); }

console.log("\n== v1 'Surprise me' (200 draws): quantiles of measured features");
import { surprise } from "../../play/starters.js";
import { newDoc } from "../../play/model.js";
const keys = ["inkShare", "heroDominance", "balance", "occupancy", "overlapShare", "fgCount", "silhouettes", "colors", "mirrorX", "latShare"];
const rows = []; for (let i = 0; i < 200; i++) rows.push(measure(surprise(newDoc("land"))).d);
for (const k of keys) { const v = rows.map((r) => r[k]).sort((a, b) => a - b); console.log(k.padEnd(14), "p10", f(v[20]), "p50", f(v[100]), "p90", f(v[180])); }
