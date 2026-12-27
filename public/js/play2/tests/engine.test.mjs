// Unit tests: expression language, shape measurements, composition measurements, rule checks, generator.
// Run: docs/design-rules/run.sh test   (Docker, node 24)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse, evaluate } from "../expr.js";
import { shapeOf, angularity } from "../shapes.js";
import { measure } from "../measure.js";
import { validateRule, validateLibrary, checkRule, parseSelector, selMatch } from "../rules.js";
import { generate } from "../gen.js";
import { newItem, newDoc, cleanDoc, encodePayload, decodePayload } from "../../play/model.js";
import { surprise } from "../../play/starters.js";

const lib = JSON.parse(readFileSync(new URL("../rules.json", import.meta.url)));
const byId = Object.fromEntries(lib.rules.map((r) => [r.id, r]));
const ev = (s, env = {}) => evaluate(parse(s), { get: (n) => env[n], call: (n, a) => ({ max: Math.max, abs: Math.abs })[n](...a) });
const near = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);
const doc = (items, bg) => { const d = newDoc("land"); d.items = items; if (bg) Object.assign(d.bg, bg); return d; };
const I = (kind, ref, o) => newItem(kind, ref, o);

test("expr: precedence, calls, logic, errors", () => {
  assert.equal(ev("1 + 2 * 3"), 7); assert.equal(ev("(1 + 2) * 3"), 9); assert.equal(ev("-2 + 5"), 3); assert.equal(ev("max(1, abs(-4)) % 3"), 1);
  assert.equal(ev("a > 1 && b < 2", { a: 2, b: 1 }), 1); assert.equal(ev("a > 1 && b < 2", { a: 0, b: 1 }), 0); assert.equal(ev("0 || 5"), 5);
  assert.throws(() => parse("1 +")); assert.throws(() => parse("1 $ 2")); assert.throws(() => ev("x + 1"), /unknown name/);
});

test("shapes: angularity separates corners from curves", () => {
  near(shapeOf("piece", "seal").ang, 0, 0.05); near(shapeOf("piece", "notch").ang, 1, 0.05);
  const square = [[[0, 0], [1, 0], [1, 1], [0, 1]]], circle = [Array.from({ length: 48 }, (_, i) => [Math.cos(i / 48 * 6.2832), Math.sin(i / 48 * 6.2832)])];
  near(angularity(square).ang, 1, 1e-9); near(angularity(circle).ang, 0, 1e-9);
});
test("shapes: symmetry order and coverage", () => {
  assert.equal(shapeOf("piece", "notch", 0.5, 0.5).sym, 6); assert.equal(shapeOf("piece", "fold").sym % 6, 0);
  assert.ok(shapeOf("letter", "D", 1, 0.5).cov > 0.9, "the D bar is nearly solid in its box");
  assert.ok(shapeOf("emb", "ǒ").cov < 0.2, "halftone emblem is mostly air");
  assert.ok(shapeOf("pattern", "tessera").ang > 0.9 && shapeOf("pattern", "currents").ang < 0.5);
});

test("measure: array, dominance, concentric twin offset, masks", () => {
  const ring = Array.from({ length: 6 }, (_, i) => I("piece", "seal", { x: 480 + 150 * Math.cos(i * Math.PI / 3), y: 300 + 150 * Math.sin(i * Math.PI / 3), size: 90 }));
  const M = measure(doc(ring)); const l = M.layers[0];
  assert.equal(l.groupSize, 6); assert.ok(l.spacingCV < 0.01, "regular hexagonal ring is equidistant");
  const r = checkRule(byId["equidistant-array"], M); assert.equal(r.state, "ok"); assert.equal(r.sat, 1);
  const lopsided = ring.map((it, i) => (i === 2 ? { ...it, x: it.x + 60 } : it)); assert.ok(checkRule(byId["equidistant-array"], measure(doc(lopsided))).sat < 1);
  const a = I("piece", "notch", { x: 480, y: 300, size: 300, rot: 0 }), b = I("piece", "notch", { x: 480, y: 300, size: 300, rot: 30, color: "accent2" });
  const t = checkRule(byId["related-turn"], measure(doc([a, b]))); near(t.value, 0, 0.01); assert.equal(t.sat, 1);
  const same = checkRule(byId["related-turn"], measure(doc([a, { ...b, rot: 0 }]))); assert.ok(same.sat < 1, "a copy turned by 0 hides itself");
  const odd = checkRule(byId["related-turn"], measure(doc([a, { ...b, rot: 17 }]))); assert.ok(odd.sat < 1, "17 degrees is not on the 15 grid");
  const big = I("piece", "kaleido", { x: 480, y: 300, size: 400 }), small = I("piece", "seal", { x: 100, y: 100, size: 80 });
  assert.ok(measure(doc([big, small])).d.heroDominance > 3);
  const g = I("letter", "D", { x: 480, y: 300, size: 500, p: 1 }), ph = I("photo", "s1", { x: 480, y: 300, size: 600, ar: 0.625, maskBy: g.id });
  const Mm = measure(doc([g, ph])); assert.equal(Mm.layers.length, 1, "the mask source is not a layer"); assert.equal(Mm.layers[0].masked, 1); assert.ok(checkRule(byId["glyph-mask-photo"], Mm).sat === 1);
});
test("measure: angle against curve", () => {
  const d = doc([I("piece", "seal", { x: 480, y: 300, size: 380 })]); d.items.unshift(I("pattern", "tessera", { x: 480, y: 300, size: 1000, color: "dim", opacity: 0.2 }));
  const r = checkRule(byId["angle-curve-contrast"], measure(d)); assert.ok(r.value > 0.9, "tessera is all corners, seal all curves"); assert.equal(r.sat, 1);
  const both = doc([I("pattern", "tessera", { x: 480, y: 300, size: 1000 }), I("piece", "notch", { x: 480, y: 300, size: 300 })]);
  assert.ok(checkRule(byId["angle-curve-contrast"], measure(both)).sat < 0.5, "angles on angles has no contrast");
});
test("rules: library validates; every expression parses; broken rules are caught", () => {
  assert.deepEqual(validateLibrary(lib), []); assert.ok(lib.rules.length >= 12 && lib.rulesets.length >= 3);
  assert.ok(validateRule({ id: "x", name: "x", meaning: "x", measure: "nope(1)", want: { min: 1 } }).some((e) => /unknown function/.test(e)));
  assert.ok(validateRule({ id: "x", name: "x", meaning: "x", measure: "zzz", want: { min: 1 } }).some((e) => /unknown name/.test(e)));
  assert.ok(validateRule({ id: "x", name: "x", meaning: "x", measure: "1", want: {}, params: { a: { min: 3, max: 1, def: 2 } } }).length >= 2);
  const s = parseSelector("role=bg, ang>=0.7,groupSize>=3"); assert.equal(s.length, 3); assert.ok(selMatch(s, { role: "bg", ang: 0.8, groupSize: 3 })); assert.ok(!selMatch(s, { role: "hero", ang: 0.8, groupSize: 3 }));
  assert.throws(() => parseSelector("ang ~ 3"));
});
test("public/js/play2/rules.json is a copy of docs/design-rules/rules.json", () => {
  let a; try { a = readFileSync(new URL("../../../../docs/design-rules/rules.json", import.meta.url), "utf8"); } catch { return; }
  assert.equal(a, readFileSync(new URL("../rules.json", import.meta.url), "utf8"));
});

test("generator: deterministic per seed, varied across seeds, valid documents", () => {
  const strip = (r) => JSON.stringify(r.doc.items.map(({ id, maskBy, ...o }) => o));
  const a = generate(lib, { ruleset: "poster", seed: 7 }), b = generate(lib, { ruleset: "poster", seed: 7 }), c = generate(lib, { ruleset: "poster", seed: 8 });
  assert.equal(strip(a), strip(b)); assert.notEqual(strip(a), strip(c));
  for (const rs of lib.rulesets) for (let s = 1; s <= 6; s++) {
    const r = generate(lib, { ruleset: rs.id, seed: s * 31 }), cd = cleanDoc(JSON.parse(JSON.stringify(r.doc)));
    assert.equal(cd.items.length, r.doc.items.length, `${rs.id}/${s}: sanitiser dropped items`);
    assert.ok(r.doc.items.length >= 1 && r.doc.items.length < 40);
    const rt = decodePayload(encodePayload("t", r.doc)); assert.equal(rt.doc.items.length, r.doc.items.length, "share link round trip");
    for (const it of r.doc.items) assert.ok(it.x > -2000 && it.x < 3000 && it.size >= 6, `${rs.id}/${s}: item out of range`);
  }
});
test("generator: pins, bans and avoid are honoured", () => {
  const p = generate(lib, { ruleset: "poster", seed: 3, k: 2, pins: ["equidistant-array"] }); assert.ok(p.followed.includes("equidistant-array"));
  const q = generate(lib, { ruleset: "poster", seed: 3, k: 6, bans: ["equidistant-array", "glyph-mask-photo"] }); assert.ok(!q.followed.includes("equidistant-array") && !q.followed.includes("glyph-mask-photo"));
  const v = generate(lib, { ruleset: "poster", seed: 3, k: 4, avoid: 1 }); assert.equal(v.avoided.length, 4); assert.equal(v.followed.length, v.base.length);
});
test("generator: followed rules are met, and beat the v1 Surprise on the base rules", () => {
  const base = lib.rulesets[0].base, sats = (M) => base.map((id) => checkRule(byId[id], M).sat);
  let v1 = 0, v2 = 0, followed = 0, nf = 0; const N = 24;
  for (let i = 0; i < N; i++) {
    const old = measure(surprise(newDoc("land"))); v1 += sats(old).reduce((a, b) => a + b, 0) / base.length;
    const r = generate(lib, { ruleset: "poster", seed: 100 + i, candidates: 12 }); v2 += sats(r.M).reduce((a, b) => a + b, 0) / base.length;
    r.report.filter((x) => x.status === "followed").forEach((x) => { followed += x.sat; nf++; });
  }
  console.log(`  base-rule satisfaction: v1 ${(v1 / N).toFixed(2)} -> v2 ${(v2 / N).toFixed(2)}; chosen-rule satisfaction ${(followed / nf).toFixed(2)} over ${nf} rule instances`);
  assert.ok(v2 / N > v1 / N + 0.1, "v2 must beat v1 on the shared base rules");
  assert.ok(followed / nf > 0.6, "most chosen rules are actually satisfied");
});
