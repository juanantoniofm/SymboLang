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
import { newItem, newDoc, cleanDoc, encodePayload, decodePayload } from "../model.js";
import { surprise } from "../starters.js";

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
test("public/js/play/rules.json is a copy of docs/design-rules/rules.json", () => {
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
test("generator: followed rules are met, and beat the classic Surprise on the base rules", () => {
  const base = lib.rulesets[0].base, sats = (M) => base.map((id) => checkRule(byId[id], M).sat);
  let plain = 0, ruled = 0, followed = 0, nf = 0; const N = 24;
  for (let i = 0; i < N; i++) {
    const old = measure(surprise(newDoc("land"))); plain += sats(old).reduce((a, b) => a + b, 0) / base.length;
    const r = generate(lib, { ruleset: "poster", seed: 100 + i, candidates: 12 }); ruled += sats(r.M).reduce((a, b) => a + b, 0) / base.length;
    r.report.filter((x) => x.status === "followed").forEach((x) => { followed += x.sat; nf++; });
  }
  console.log(`  base-rule satisfaction: classic ${(plain / N).toFixed(2)} -> rules ${(ruled / N).toFixed(2)}; chosen-rule satisfaction ${(followed / nf).toFixed(2)} over ${nf} rule instances`);
  assert.ok(ruled / N > plain / N + 0.1, "rules must beat classic on the shared base rules");
  assert.ok(followed / nf > 0.6, "most chosen rules are actually satisfied");
});

// ---- fixes after the Codex review ----
import { NA } from "../expr.js";
const evn = (s, env = {}) => evaluate(parse(s), { get: (n) => (n === "NA" ? NA : env[n]), call: (n, a) => ({ max: Math.max, sqrt: Math.sqrt })[n](...a) });
const mk = (over) => ({ id: "t", name: "t", meaning: "t", measure: "1", want: { min: 1 }, ...over });
test("fix 3: NA and NaN are different; 1/0 fails; want.min NA is rejected; if() is lazy; sqrt works in when", () => {
  assert.equal(evn("NA"), NA); assert.ok(Number.isNaN(evn("1 / 0"))); assert.ok(Number.isNaN(evn("1 % 0")));
  assert.equal(evn("if(1, 5, 1 / 0)"), 5, "the untaken branch is not evaluated"); assert.equal(evn("sqrt(16)"), 4);
  assert.ok(validateRule(mk({ want: { min: "NA" } })).some((e) => /NA is only allowed in measure/.test(e)));
  const empty = measure(doc([I("piece", "seal", { x: 480, y: 300, size: 200 })]));
  const div = checkRule(mk({ measure: "1 / 0", want: { max: 0 } }), empty); assert.equal(div.sat, 0, "1/0 must not pass max: 0"); assert.equal(div.state, "error");
  const na = checkRule(mk({ select: { a: "role=hero" }, measure: "NA", want: { min: 1 } }), empty); assert.equal(na.state, "na");
  const g = generate(lib, { ruleset: "poster", seed: 4, k: 6 }); assert.ok(g.doc.items.length > 0); // when-guards using FN do not throw
});
test("fix 5: eightfold shapes are not six-fold", () => {
  assert.equal(shapeOf("piece", "petals", 0.5, 0.5).sym, 8); assert.equal(shapeOf("letter", "H").sym, 8);
  const d = doc([I("piece", "petals", { x: 480, y: 300, size: 300, rot: 0 }), I("letter", "H", { x: 480, y: 300, size: 300, rot: 0, color: "accent2" })]);
  const r = checkRule(byId["six-fold-harmony"], measure(d)); assert.equal(r.state, "na", "8-fold shapes must not be selected");
  const six = doc([I("piece", "notch", { x: 480, y: 300, size: 300 }), I("piece", "fold", { x: 480, y: 300, size: 200, rot: 30, color: "accent2" })]);
  const ok = checkRule(byId["six-fold-harmony"], measure(six)); assert.equal(ok.state, "ok"); assert.equal(ok.sat, 1);
  const bad = doc([six.items[0], { ...six.items[1], rot: 20 }]); assert.ok(checkRule(byId["six-fold-harmony"], measure(bad)).sat < 1);
});
test("fix 6: coverage is what is visible (mask AND target)", () => {
  const g = I("letter", "D", { x: 480, y: 300, size: 500, p: 1 });
  const inside = I("photo", "s1", { x: 480, y: 300, size: 600, ar: 0.625, maskBy: g.id }), outside = I("photo", "s1", { x: 100, y: 60, size: 60, ar: 0.5, maskBy: g.id });
  const a = measure(doc([g, inside])).layers[0], b = measure(doc([g, outside])).layers[0];
  assert.ok(a.cov > 0.9 && a.vis > 0.9); assert.ok(b.vis < 0.05 && b.cov < 0.05, `photo outside the mask shows nothing: cov ${b.cov}`);
  assert.equal(checkRule(byId["glyph-mask-photo"], measure(doc([g, outside]))).sat < 1, true);
});
test("fix 2: contrast ignores invisible items and uses the real stack", () => {
  const panel = I("panel", "", { x: 480, y: 300, size: 960, ar: 0.625, color: "ink" }), hero = I("piece", "kaleido", { x: 480, y: 300, size: 300, color: "ink" });
  const same = measure(doc([panel, hero])).layers.find((l) => l.role === "hero"); assert.ok(same.contrast < 1.3, `ink on identical ink panel: ${same.contrast}`);
  const onDark = measure(doc([hero])).layers[0]; assert.ok(onDark.contrast > 5);
  const ghost = I("photo", "s1", { x: 480, y: 300, size: 600, ar: 0.625, opacity: 0 }); assert.equal(measure(doc([ghost, hero])).layers.length, 1, "opacity-0 item is not a layer");
  const photo = I("piece", "kaleido", { x: 480, y: 300, size: 300, color: "ink", opacity: 1 }), pic = I("photo", "s1", { x: 480, y: 300, size: 960, ar: 0.625 });
  const r = checkRule(byId["value-contrast"], measure(doc([pic, photo]))); assert.ok(r.value !== 4.5 && r.value > 1, `uses the photo stand-in grey, not a constant: ${r.value}`);
});
test("fix 4: spacing CV rejects two far-apart pairs", () => {
  const row = (xs) => xs.map((x) => I("piece", "seal", { x, y: 300, size: 30 }));
  assert.ok(measure(doc(row([120, 140, 500, 520]))).layers[0].spacingCV > 0.5);
  assert.ok(measure(doc(row([120, 220, 320, 420]))).layers[0].spacingCV < 0.01);
});
test("fix 1: pinned rules are hard requirements, or reported as unsatisfied", () => {
  let met = 0, n = 0;
  for (let s = 1; s <= 12; s++) {
    const r = generate(lib, { ruleset: "poster", seed: s, k: 2, pins: ["related-turn", "rotation-alphabet"] }), rep = Object.fromEntries(r.report.map((x) => [x.id, x]));
    for (const id of ["related-turn", "rotation-alphabet"]) { n++; if (rep[id].sat >= 0.95) met++; else assert.ok(r.unsatisfied.includes(id) && rep[id].unmet, "an unmet pin is reported, never silent"); }
  }
  console.log(`  pinned related-turn + rotation-alphabet: met ${met}/${n}`); assert.ok(met / n >= 0.9, "pins are met in nearly every seed");
});

// ---- group / adjacency primitives, yaml source ----
const rule = (o) => mk({ id: "p", ...o });
const val = (r, d) => checkRule(r, measure(d)).value;
test("primitive group()/count(): look-alikes only", () => {
  const d = doc([...[100, 200, 300].map((x) => I("piece", "seal", { x, y: 300, size: 60 })), I("piece", "notch", { x: 600, y: 300, size: 60 }), I("piece", "seal", { x: 700, y: 300, size: 120 })]);
  const first = { select: { a: "kind=piece" }, want: { min: 0 } };
  assert.equal(val(rule({ ...first, select: { a: "ref=seal,size<=60" }, measure: "count(group(a))" }), d), 3, "three same-size seals; the big seal and the notch are not in the group");
  assert.equal(val(rule({ select: { a: "ref=notch" }, measure: "count(group(a))", want: { min: 0 } }), d), 1);
  assert.equal(val(rule({ select: { a: "ref=seal,size<=60" }, measure: "if(count(group(a)) >= 3, 1, NA)", want: { min: 0 } }), d), 1);
  assert.equal(checkRule(rule({ select: { a: "ref=notch" }, measure: "if(count(group(a)) >= 3, 1, NA)", want: { min: 0 } }), measure(d)).state, "na");
  assert.ok(Number.isNaN(evaluate(parse("count(1)"), { get: () => 0, call: (n, a) => (n === "count" ? (Array.isArray(a[0]) ? a[0].length : NaN) : 0) })));
});
test("primitive adjacent(a,b): boxes touch, overlap or nearly touch", () => {
  const d = (x2) => doc([I("piece", "notch", { x: 300, y: 300, size: 200 }), I("piece", "notch", { x: x2, y: 300, size: 200 })]);
  const r = rule({ select: { a: "size>=0", b: "size>=0" }, measure: "adjacent(a, b)", want: { min: 0 } });
  assert.equal(val(r, d(340)), 1, "overlapping"); assert.equal(val(r, d(385)), 1, "touching (gap 4 of 81)"); assert.equal(val(r, d(700)), 0, "far apart");
});
test("primitive visible_overlap(a,b): counts only what is visible", () => {
  const a = I("piece", "notch", { x: 480, y: 300, size: 300, color: "accent" }), b = I("piece", "notch", { x: 480, y: 300, size: 300, rot: 30, color: "accent2" });
  const r = rule({ select: { a: "role=hero", b: "role=accent" }, measure: "visible_overlap(a, b)", want: { min: 0 } });
  assert.ok(val(r, doc([a, b])) > 0.05, "twins overlap");
  const away = I("piece", "notch", { x: 100, y: 100, size: 80 }); assert.equal(val(r, doc([a, away])), 0, "disjoint");
  const lid = I("panel", "", { x: 480, y: 300, size: 900, ar: 1, color: "ground" }), cover = rule({ select: { a: "role=hero", b: "role=accent" }, measure: "visible_overlap(a, b)", want: { min: 0 } });
  assert.equal(val(cover, doc([a, b, lid])), 0, "an opaque panel above both hides the overlap");
  assert.ok(val(cover, doc([lid, a, b])) > 0.05, "panel below both: the overlap is visible");
});
test("select.where guards bindings; unadjacent pairs are not compared", () => {
  const rd = byId["silhouette-distinct"], far = doc([I("piece", "notch", { x: 100, y: 300, size: 100 }), I("piece", "seal", { x: 800, y: 300, size: 100 })]);
  assert.equal(checkRule(rd, measure(far)).state, "na");
  const near = doc([I("piece", "notch", { x: 400, y: 300, size: 200 }), I("piece", "seal", { x: 440, y: 300, size: 100 })]);
  assert.equal(checkRule(rd, measure(near)).state, "ok");
  assert.ok(validateRule(rule({ select: { a: "role=hero", where: "nope(a)" }, measure: "1" })).some((e) => /select.where/.test(e)));
});
test("gen guards can use primitives through hero/bg/accent", () => {
  const mk2 = (when) => ({ rules: [{ id: "g", name: "g", meaning: "g", measure: "1", want: { min: 1 }, params: {}, gen: [{ op: "twin", of: "hero", turn: 30, when }] }], rulesets: [] });
  const withTwin = generate(mk2("count(group(hero)) >= 1"), { rules: ["g"], k: 1, seed: 5, candidates: 1 }), without = generate(mk2("count(group(hero)) >= 5"), { rules: ["g"], k: 1, seed: 5, candidates: 1 });
  assert.equal(withTwin.doc.items.length, 2); assert.equal(without.doc.items.length, 1);
});
test("rules.yaml (source) and rules.json (browser copy) agree, and the rewritten rules use the primitives", async () => {
  let yaml; try { yaml = await import("yaml"); } catch { return; } // the yaml library is installed by run.sh
  const y = yaml.parse(readFileSync(new URL("../../../../docs/design-rules/rules.yaml", import.meta.url), "utf8"));
  assert.deepEqual(y, lib, "run docs/design-rules/run.sh build after editing rules.yaml"); assert.deepEqual(validateLibrary(y), []);
  assert.match(byId["equidistant-array"].measure, /count\(group\(a\)\)/); assert.equal(byId["silhouette-distinct"].select.where, "adjacent(a, b)"); assert.match(byId["twin-hue"].select.where, /visible_overlap/);
});

import { mergeStores } from "../model.js";
test("storage: merging a legacy store loses nothing and adds no duplicates", () => {
  const comp = (id, name, size) => ({ id, name, doc: doc([I("piece", "seal", { size })]) });
  const main = { cur: "a", comps: [comp("a", "One", 100)] };
  const extra = { cur: "b", comps: [comp("b", "One", 100), comp("a", "Two", 200), comp("c", "One", 120)] };
  const m = mergeStores(main, extra);
  assert.deepEqual(m.comps.map((c) => c.name + c.doc.items[0].size), ["One100", "Two200", "One120"]);
  assert.equal(new Set(m.comps.map((c) => c.id)).size, 3); assert.equal(m.cur, "a");
  assert.equal(mergeStores(m, extra).comps.length, 3, "running it again adds nothing");
  assert.equal(mergeStores(null, extra), extra);
});
