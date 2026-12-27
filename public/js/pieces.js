// Pieces page: 15 classic symbols, 14 pieces (geo SVG and real glyph), 12 emblems, 6 patterns, six templates.
import { pieces, toD, xf } from "./symbolang-geo.js";

const META = {"tether": ["Tether: Stream", "three strands braiding", "tension: sagging and slack at low, taut at high", "strand thickness: fat ropes at low, hair-thin threads at high. The overall shape stays the same", "sq"], "elbow": ["Elbow", "corner piece", "outer rounding: square to fully round", "arm ends: square cut, 30 degree bevel, point", "sq"], "seal": ["Seal", "ring of circles", "how many circles are lit: 0 to 12", "progression: lit/unlit jump at low, one smooth fading trail behind the last lit circle at high", "sq"], "notch": ["Notch", "bitten hex, all angles", "bite depth", "bite width: small teeth at low, a six-point star at high", "sq"], "budA": ["Bud A: Angle", "blades fanning open", "growth: one short blade up to five long ones", "separation angle: 30 degrees (closed) to 230 degrees (wide open)", "sq"], "budB": ["Bud B: Curved", "arching leaves", "growth: one short leaf up to five long ones", "curl: nearly straight at low, strongly arched at high", "sq"], "fold": ["Fold", "three hexes turning", "the turn: aligned at low, twisted in between, aligned again at 100 (the middle hexagon turns 60 degrees, the inner one 120)", "hexagon to circle for every ring", "sq"], "chain": ["Chain: Round", "linked rings", "clasp: far apart at low, deeply overlapping at high", "hex rings to round rings", "sq"], "chainR": ["Chain: Turn", "hexagons turning", "clasp: far apart at low, deeply overlapping at high", "rotation: aligned at low, twisted in between, aligned again at 100 (each ring 60 degrees more than the last)", "sq"], "petals": ["Petals", "rhombus to lens", "petal length", "rhombus (polygonal) to lens (rounded)", "sq"], "kaleido": ["Kaleido", "petals turning in 3D", "the turn: all flat at low, a half turn through edge-on at high", "rhombus to lens", "sq"], "rings": ["Ripples", "hex to circle rings", "ripple: rings close together, then spread", "hexagon to circle", "sq"], "flake": ["Flake", "hexes made of hexes", "the small hexes grow from nothing to full", "hex to circle", "sq"], "drift": ["Drift", "five shapes pushed apart", "pushed (scattered, turned) at low, settled and straight at high", "every shape from its polygon to a circle", "sq"], "tessera": ["Tessera", "hex tile field", "fill: sparse at low, nearly all solid at high", "tile size: loose at low, tight at high", "wide"], "cubes": ["Cubes", "tumbling blocks", "faces shown: one, two, three", "face size", "wide"], "scales": ["Scales", "overlapping arcs", "rings per scale: 0 to 3", "hex shoulders to round arcs", "wide"], "truchet": ["Truchet", "rope segments", "how many rope segments are shown: none at low, all at 100 (the full tiling)", "straight diagonals to round arcs", "wide"], "waves": ["Waves", "stacked ribbons", "amplitude", "zigzag to sine", "wide"], "currents": ["Currents", "lines drifting out of step", "alignment: all lines in step at low, each line further out of step at high", "separation between lines: tight at low, wide at high", "wide"]};
const ORDER = ["tether","elbow","seal","notch","budA","budB","fold","chain","chainR","petals","kaleido","rings","flake","drift"];
const PATTERNS = ["tessera","cubes","scales","truchet","waves","currents"];
const EMB = [..."òóôöǒœõøōŏőơ"];
const LETTERS = {H:"Hexagon",R:"Dual triangles",N:"Triangle north",S:"Triangle south",E:"Triangle east",W:"Triangle west",B:"Bowtie",C:"Chevron",A:"Arc",Q:"Slab",M:"Bars",D:"Dots",G:"Dot grid",P:"Bead string",L:"Link chain"};
const LKEYS = Object.keys(LETTERS);
const NS = "http://www.w3.org/2000/svg";
const axis = (v) => Math.round(100 + (v / 100) * 800);
const glyphOf = (id) => String.fromCodePoint(0xE100 + ORDER.indexOf(id));

const svg = (vb, ...kids) => { const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", vb); s.setAttribute("aria-hidden", "true"); kids.forEach((k) => s.append(k)); return s; };
const path = (polys, extra = {}) => { const e = document.createElementNS(NS, "path"); e.setAttribute("fill", extra.fill || "currentColor"); e.setAttribute("fill-rule", "nonzero"); e.setAttribute("d", toD(polys)); return e; };
const SQ = "-100 -100 200 200", WIDE = "-200 -130 400 260";
const vbOf = (id) => (ORDER.includes(id) ? SQ : WIDE);
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt !== undefined) e.textContent = txt; return e; };

// ---------- workbench ----------
const st = { kind: "piece", id: "kaleido", ltr: "H", ch: EMB[0], p: 0.5, f: 0.5 };
const sP = document.getElementById("phase"), sF = document.getElementById("form");
const stage = document.getElementById("stage"), art = document.getElementById("stage-art"), gl = document.getElementById("stage-glyph");
const nameEl = document.getElementById("name"), whatEl = document.getElementById("what"), axesEl = document.getElementById("axes"), copied = document.getElementById("copied");

function pickerBtn(host, label, content, onPick, key) {
  const b = el("button"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-label", label); b.title = label; b.dataset.key = key;
  if (typeof content === "string") b.textContent = content; else b.append(content);
  b.addEventListener("click", onPick); host.append(b); return b;
}
const lHost = document.getElementById("letters"), pHost = document.getElementById("pieces"), eHost = document.getElementById("emblems"), tHost = document.getElementById("patterns");
LKEYS.forEach((c) => { const b = pickerBtn(lHost, LETTERS[c] + " (" + c + ")", c, () => select("letter", c), c); b.classList.add("sym"); b.dataset.l = c; });
ORDER.forEach((id) => pickerBtn(pHost, META[id][0], svg(SQ, path(pieces[id](0.6, 0.5))), () => select("piece", id), id));
EMB.forEach((c) => pickerBtn(eHost, "Emblem " + c, c, () => select("emb", c), c).classList.add("sym"));
PATTERNS.forEach((id) => pickerBtn(tHost, META[id][0], svg(WIDE, path(pieces[id](0.6, 0.5))), () => select("piece", id), id));

function select(kind, v) {
  st.kind = kind; if (kind === "piece") st.id = v; else if (kind === "letter") st.ltr = v; else st.ch = v;
  render(); mark();
}
function mark() {
  document.querySelectorAll(".picker button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.key === (st.kind === "piece" ? st.id : st.kind === "letter" ? st.ltr : st.ch) && (st.kind !== "letter") === !b.dataset.l)));
}
function render() {
  const f = st.f, p = st.p;
  document.getElementById("out-phase").textContent = axis(Math.round(p * 100));
  document.getElementById("out-form").textContent = axis(Math.round(f * 100));
  art.replaceChildren(); stage.classList.toggle("emb-mode", st.kind !== "piece"); stage.classList.toggle("let-mode", st.kind === "letter");
  if (st.kind === "letter") {
    art.textContent = st.ltr; art.style.fontVariationSettings = `"wght" ${axis(Math.round(p * 100))}, "MORF" ${axis(Math.round(f * 100))}`;
    nameEl.textContent = LETTERS[st.ltr]; whatEl.textContent = "Classic symbol. Type the letter " + st.ltr + ".";
    axesEl.textContent = "Phase is the wght axis, Form is the MORF axis, both 100 to 900.";
    sP.disabled = false;
  } else if (st.kind === "emb") {
    art.textContent = st.ch; art.style.fontVariationSettings = `"wght" 500, "MORF" ${axis(Math.round(f * 100))}`;
    nameEl.textContent = "Emblem " + st.ch;
    whatEl.textContent = "A circular mark in the font. Type " + st.ch + ". Only Form moves it.";
    axesEl.textContent = "Form 100 to 900 on the MORF axis. Phase does nothing here.";
    sP.disabled = true;
  } else {
    sP.disabled = false;
    art.style.fontVariationSettings = "";
    art.append(svg(vbOf(st.id), path(pieces[st.id](p, f))));
    const m = META[st.id]; nameEl.textContent = m[0]; whatEl.textContent = m[1];
    axesEl.textContent = "Phase: " + m[2] + ". Form: " + m[3] + ".";
    if (ORDER.includes(st.id)) {
      gl.textContent = glyphOf(st.id);
      gl.style.fontVariationSettings = `"wght" ${axis(Math.round(p * 100))}, "MORF" ${axis(Math.round(f * 100))}`;
      gl.dataset.cap = "font glyph U+" + (0xE100 + ORDER.indexOf(st.id)).toString(16).toUpperCase();
    } else { gl.textContent = ""; gl.dataset.cap = "pattern: SVG only"; }
  }
}
[sP, sF].forEach((s) => s.addEventListener("input", () => { st.p = sP.value / 100; st.f = sF.value / 100; render(); }));

async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); }
  catch { const t = el("textarea"); t.value = text; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); }
  copied.textContent = msg; setTimeout(() => (copied.textContent = ""), 2400);
}
document.getElementById("copy-svg").addEventListener("click", () => {
  if (st.kind === "letter") { copy(`<svg xmlns="${NS}" viewBox="-50 -50 100 100"><text y="17" text-anchor="middle" font-size="50" font-family="SymbolLang" style="font-variation-settings:'wght' ${axis(Math.round(st.p * 100))},'MORF' ${axis(Math.round(st.f * 100))}" fill="${getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#e6c84f"}">${st.ltr}</text></svg>`, "SVG copied. It needs the SymbolLang font on the page."); return; }
  if (st.kind === "emb") { copy(st.ch, "Emblems have no SVG. Copied the character."); return; }
  const colour = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#e6c84f";
  const s = svg(vbOf(st.id), path(pieces[st.id](st.p, st.f), { fill: colour })); s.removeAttribute("aria-hidden"); s.setAttribute("xmlns", NS);
  copy(s.outerHTML, "SVG copied.");
});
document.getElementById("copy-text").addEventListener("click", () => {
  if (st.kind === "letter") copy(st.ltr, "Copied " + st.ltr + ". Set wght " + axis(Math.round(st.p * 100)) + ", MORF " + axis(Math.round(st.f * 100)) + ".");
  else if (st.kind === "emb") copy(st.ch, "Copied " + st.ch + ". Set MORF " + axis(Math.round(st.f * 100)) + ".");
  else if (ORDER.includes(st.id)) copy(glyphOf(st.id), "Copied the glyph. Set wght " + axis(Math.round(st.p * 100)) + ", MORF " + axis(Math.round(st.f * 100)) + ".");
  else copy(META[st.id][0], "Patterns have no glyph. Copied the name.");
});
render(); mark();

// ---------- templates ----------
const ex = document.getElementById("examples");
function card(title, view, recipe, wide) {
  const f = el("figure", "ex" + (wide ? " wide" : "")); f.style.margin = 0;
  const v = el("div", "ex-view"); v.append(view);
  const c = el("figcaption"); c.innerHTML = "<b>" + title + ".</b> " + recipe;
  f.append(v, c); ex.append(f);
}
const wrapSvg = (vb, kids) => svg(vb, ...kids);

// (a) chapter markers
{
  const names = ["Why", "Install", "First run", "Config", "Pieces", "Joins", "Axes", "Patterns", "Emblems", "Recipes", "Limits", "Licence"];
  const v = el("div", "chap"); const holder = el("div"); const list = el("ol");
  names.forEach((n) => list.append(el("li", "", n)));
  const rng = el("div", "ctl"); rng.innerHTML = '<label for="chap-r">Chapters done <output id="chap-o">7</output></label><input id="chap-r" type="range" min="0" max="12" value="7">';
  const right = el("div"); right.append(list, rng);
  v.append(holder, right);
  const draw = (k) => { holder.replaceChildren(wrapSvg(SQ, [path(pieces.seal(k / 12, 0.2))])); [...list.children].forEach((li, i) => li.classList.toggle("done", i < k)); v.querySelector("#chap-o").textContent = k + "/12"; };
  rng.querySelector("input").addEventListener("input", (e) => draw(+e.target.value)); draw(7);
  card("Chapter markers", v, "Seal, Phase = chapters done / 12, Form 0.2. Lit circles are finished chapters. One per document, 12 at most.", true);
}
// (b) README banner
{
  const b = el("div", "banner"); const bm = el("div", "bm"); bm.append(wrapSvg(SQ, [path(pieces.kaleido(0.55, 0.5))]));
  const bt = el("div", "bt"); bt.innerHTML = "<h3>my-project</h3><p>Small tool. Does one thing. Mostly.</p>";
  const fl = el("div", "fl"); fl.append(wrapSvg(SQ, [path(pieces.flake(0.5, 0.5))]));
  b.append(bm, bt, fl);
  card("README banner", b, "Kaleido at the left, name and one line, Flake at the right, dimmed. Export the SVG, put it at the top.");
}
// (c) divider
{
  const d = el("div", "divider");
  d.append(wrapSvg("-420 -60 840 120", [path(xf(pieces.tether(0.8, 0.6), { x: -230, s: 1.8 })), path(xf(pieces.tether(0.8, 0.6), { x: 230, s: 1.8 })), path(xf(pieces.notch(0.4, 0.4), { s: 0.7 }))]));
  card("Divider", d, "Tether, Notch, Tether in a row. Same Phase and Form on both Tethers. Stretch the SVG to the column.");
}
// (d) status badges
{
  const d = el("div", "badges");
  [["draft", 0.1], ["growing", 0.35], ["review", 0.6], ["stable", 0.85], ["done", 1]].forEach(([n, p]) => {
    const bd = el("span", "badge"); bd.append(wrapSvg(SQ, [path(pieces.budA(p, 0.45))]), document.createTextNode(n)); d.append(bd);
  });
  card("Status badges", d, "Bud A, Phase = maturity: one short blade at draft, five long ones at done. Pill, mono label.");
}
// (e) note-kind tags
{
  const d = el("div", "tags");
  [["idea", "petals"], ["how-to", "fold"], ["reference", "rings"], ["concept", "kaleido"], ["log", "flake"]].forEach(([n, inner]) => {
    const t = el("div", "tag"); t.append(wrapSvg(SQ, [path(pieces.notch(0.5, 0.35)), path(xf(pieces[inner](0.5, 0.5), { s: 0.5 }))]), document.createTextNode(n)); d.append(t);
  });
  card("Note-kind tags", d, "Notch holds a second piece at half scale in its hole. The inner piece names the kind.");
}
// (f) pattern background card
{
  const c = el("div", "bgcard"); const bg = el("div", "bgsvg");
  const s = wrapSvg("-182 -130 400 260", [path(pieces.tessera(0.7, 0.5))]); s.setAttribute("preserveAspectRatio", "xMidYMid slice"); bg.append(s);
  const t = el("div", "t"); t.innerHTML = "<b>Release 0.6</b><span>Text sits on a solid panel. The pattern shows round it.</span>";
  c.append(bg, t);
  card("Pattern card", c, "Tessera at low opacity as the background, a solid panel for the text. Never put body text straight on a pattern.", true);
}
