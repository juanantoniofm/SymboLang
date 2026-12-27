// Starter compositions (the six old templates) and "Surprise me".
import { newItem, newDoc, SIZES, ORDER, PATTERNS, EMB, LETTERS, A, RH } from "./model.js";

const I = (kind, ref, o) => newItem(kind, ref, o);
const T = (text, x, y, size, color = "ink", o = {}) => I("text", text, { text, x, y, size, color, sym: false, ...o });
function doc(size, items, bg) { const d = newDoc(size); d.items = items; if (bg) Object.assign(d.bg, bg); return d; }

// The four logos the old composer shipped with, as letter stacks (old canvas 360 x 210, scaled 2.5).
const old = (id, name, rows) => ({ id, name, make: () => doc("land", rows.map(([ch, w, m, size, color, x, y]) => I("letter", ch, { x: 30 + x * 2.5, y: 37 + y * 2.5, size: size * 2.5, p: (w - 100) / 800, f: (m - 100) / 800, color }))) });
export const STARTERS = [
  old("resilient-link", "Resilient Link", [["H", 800, 900, 100, "ink", 65, 105], ["A", 700, 700, 100, "accent", 180, 105], ["H", 800, 900, 100, "ink", 295, 105]]),
  old("observable-gateway", "Observable Gateway", [["H", 700, 900, 140, "ink", 180, 105], ["G", 500, 700, 52, "accent", 180, 105], ["D", 600, 800, 130, "ink", 180, 105]]),
  old("optimized-node", "Optimized Node", [["D", 500, 300, 80, "ink", 50, 105], ["H", 600, 500, 90, "ink", 160, 105], ["C", 800, 800, 76, "accent", 255, 100], ["C", 900, 900, 96, "accent", 310, 105]]),
  old("precise-intercept", "Precise Intercept", [["H", 900, 900, 160, "ink", 180, 105], ["R", 900, 900, 80, "ink", 180, 105], ["D", 900, 900, 36, "accent", 180, 105]]),
  { id: "chapters", name: "Chapter markers", make: () => doc("square", [
    I("piece", "seal", { x: 360, y: 330, size: 520, p: 7 / 12, f: 0.2 }),
    T("7 of 12 chapters done", 360, 640, 34, "dim"),
  ]) },
  { id: "banner", name: "README banner", make: () => doc("banner", [
    I("piece", "kaleido", { x: 190, y: 200, size: 290, p: 0.55, f: 0.5 }),
    T("my-project", 660, 180, 96, "ink"),
    T("Small tool. Does one thing. Mostly.", 660, 276, 30, "dim"),
    I("piece", "flake", { x: 1070, y: 200, size: 230, color: "dim", opacity: 0.5 }),
  ]) },
  { id: "divider", name: "Divider", make: () => { const d = doc("wide", [
    I("piece", "tether", { x: 290, y: 120, size: 340, p: 0.8, f: 0.6 }),
    I("piece", "tether", { x: 910, y: 120, size: 340, p: 0.8, f: 0.6 }),
    I("piece", "notch", { x: 600, y: 120, size: 150, p: 0.4, f: 0.4 }),
  ], { t: "none" }); d.h = 240; return d; } },
  { id: "badges", name: "Status badges", make: () => {
    const items = [];
    [["draft", 0.1], ["growing", 0.35], ["review", 0.6], ["stable", 0.85], ["done", 1]].forEach(([n, p], i) => {
      const x = 100 + i * 200; items.push(I("piece", "budA", { x, y: 120, size: 150, p, f: 0.45 }), T(n, x, 240, 26, "dim"));
    });
    const d = doc("land", items); d.w = 1000; d.h = 300; return d;
  } },
  { id: "tags", name: "Note-kind tags", make: () => {
    const items = [];
    [["idea", "petals"], ["how-to", "fold"], ["reference", "rings"], ["concept", "kaleido"], ["log", "flake"]].forEach(([n, inner], i) => {
      const x = 100 + i * 200;
      items.push(I("piece", "notch", { x, y: 130, size: 170, p: 0.5, f: 0.35 }), I("piece", inner, { x, y: 130, size: 85, color: "accent2" }), T(n, x, 268, 26, "dim"));
    });
    const d = doc("land", items); d.w = 1000; d.h = 340; return d;
  } },
  { id: "card", name: "Pattern card", make: () => doc("land", [
    I("pattern", "tessera", { x: 480, y: 300, size: 1000, p: 0.7, f: 0.5, opacity: 0.45 }),
    I("panel", "", { x: 480, y: 300, size: 600, ar: 0.5, color: "ground" }),
    T("Release 0.6", 480, 270, 64, "ink"),
    T("Text sits on a solid panel.", 480, 335, 26, "dim"),
    T("The pattern shows round it.", 480, 372, 26, "dim"),
  ]) },
];

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const snapA = (v) => Math.round(v * 20) / 20;

export function surprise(base) {
  const d = newDoc(); d.w = base.w; d.h = base.h;
  const bgs = [{ t: "solid", c: "panel" }, { t: "tint", c: "accent", op: 0.14 }, { t: "pattern", c: "dim", pat: pick(PATTERNS), p: rnd(0.3, 0.9), f: rnd(0.2, 0.8), op: 0.12 }, { t: "solid", c: "ground" }];
  Object.assign(d.bg, pick(bgs));
  const cx = d.w / 2, cy = d.h / 2, S = Math.min(d.w, d.h);
  const lat = (i, j) => [cx + i * A * 2 + (((j % 2) + 2) % 2) * A, cy + j * RH * 2];
  const hero = I("piece", pick(ORDER), { x: cx, y: cy, size: Math.round(S * rnd(0.5, 0.7)), p: snapA(rnd(0.2, 1)), f: snapA(rnd(0.1, 0.9)), rot: pick([0, 0, 60, 120, 180]) });
  d.items.push(hero);
  const tones = ["accent2", "ink", "dim", "accent"];
  const n = 2 + Math.floor(Math.random() * 3);
  for (let k = 0; k < n; k++) {
    const side = k % 2 ? 1 : -1, [x, y] = lat(side * (2 + Math.floor(Math.random() * 3)), Math.floor(rnd(-2, 3)));
    const x2 = Math.min(d.w - 60, Math.max(60, x)), y2 = Math.min(d.h - 60, Math.max(60, y));
    const kind = pick(["piece", "piece", "emb", "letter"]);
    const ref = kind === "piece" ? pick(ORDER) : kind === "emb" ? pick(EMB) : pick(LETTERS);
    d.items.push(I(kind, ref, { x: x2, y: y2, size: Math.round(S * rnd(0.16, 0.3)), p: snapA(rnd(0.2, 1)), f: snapA(rnd(0.1, 0.9)), rot: pick([0, 60, 120, 240, 300]), color: pick(tones), opacity: pick([1, 1, 0.8, 0.55]), mx: Math.random() < 0.25 }));
  }
  if (Math.random() < 0.5) d.items.push(I("pattern", pick(PATTERNS), { x: cx, y: cy, size: Math.round(d.w * 1.05), p: rnd(0.3, 0.9), f: rnd(0.2, 0.8), color: "dim", opacity: 0.18 }));
  // pattern sits behind the hero
  d.items.sort((a, b) => (b.kind === "pattern") - (a.kind === "pattern"));
  return d;
}
