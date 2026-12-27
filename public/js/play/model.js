// Playground model: item shape, defaults, sanitising, history, storage, share-link codec.
export const A = 40;                 // lattice step (px)
export const RH = A * Math.sqrt(3) / 2; // lattice row height

export const ORDER = ["tether","elbow","seal","notch","budA","budB","fold","chain","chainR","petals","kaleido","rings","flake","drift"];
export const PATTERNS = ["tessera","cubes","scales","truchet","waves","currents"];
export const EMB = [..."òóôöǒœõøōŏőơ"];
export const LETTERS = [..."HDCAGRBMQNSEWPL"];
export const NAMES = { tether:"Tether", elbow:"Elbow", seal:"Seal", notch:"Notch", budA:"Bud A", budB:"Bud B", fold:"Fold", chain:"Chain round", chainR:"Chain turn", petals:"Petals", kaleido:"Kaleido", rings:"Ripples", flake:"Flake", drift:"Drift", tessera:"Tessera", cubes:"Cubes", scales:"Scales", truchet:"Truchet", waves:"Waves", currents:"Currents" };
export const EMB_NAMES = { "ò":"Bars","ó":"Blades","ô":"Rosette","ö":"Corona","ǒ":"Halftone","œ":"Rays","õ":"Interfere","ø":"Knot","ō":"Counterpoise","ŏ":"Fracture","ő":"Torsion","ơ":"Fork" };
export const LETTER_NAMES = { H:"hex", D:"dots", C:"chevron", A:"arc", G:"grid", R:"relay", B:"bowtie", M:"stack", Q:"quad", N:"north", S:"south", E:"east", W:"west", P:"pulse", L:"lens" };
export const COLORS = ["accent","accent2","ink","dim","ground","panel"];
export const BLENDS = ["normal","multiply","screen","overlay","difference"];
export const SIZES = { square: [720, 720, "Square 720"], land: [960, 600, "Landscape 960 x 600"], wide: [1200, 600, "Wide 1200 x 600"], banner: [1200, 400, "Banner 1200 x 400"], tall: [600, 800, "Tall 600 x 800"] };
export const SAMPLES = {
  s1: { src: "imgs/showcase/1-dunes.jpg", name: "Dunes", ar: 0.625 },
  s2: { src: "imgs/showcase/4-water.jpg", name: "Water", ar: 0.625 },
  s3: { src: "imgs/showcase/3-hands.jpg", name: "Violinist hands", ar: 0.625 },
  s4: { src: "imgs/play/hero-sprinter.jpg", name: "Sprinter", ar: 0.625 },
  s5: { src: "imgs/play/hero-climber.jpg", name: "Climber", ar: 0.625 },
};

export const uid = () => "i" + Math.random().toString(36).slice(2, 8);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const num = (v, d) => (Number.isFinite(+v) ? +v : d);

export const DEF_ITEM = { id: "", kind: "piece", ref: "tether", text: "", x: 0, y: 0, size: 200, rot: 0, mx: false, my: false, p: 0.5, f: 0.5, color: "accent", opacity: 1, blend: "normal", locked: false, hidden: false, maskBy: "", maskMode: "clip", ar: 1, sym: true };
export const DEF_SIZE = { piece: 220, pattern: 520, emb: 200, letter: 200, text: 72, photo: 420, panel: 360 };
export const DEF_BG = { t: "solid", c: "panel", pat: "tessera", p: 0.7, f: 0.5, op: 0.3 };

export function newItem(kind, ref, over = {}) {
  const it = { ...DEF_ITEM, id: uid(), kind, ref, size: DEF_SIZE[kind] ?? 200 };
  if (kind === "piece") { it.p = 0.6; it.f = 0.5; }
  if (kind === "text") it.text = ref || "Text";
  if (kind === "panel") { it.ar = 0.5; it.color = "ground"; }
  if (kind === "pattern") it.opacity = 0.5;
  return Object.assign(it, over);
}
export const newDoc = (size = "land") => ({ w: SIZES[size][0], h: SIZES[size][1], bg: { ...DEF_BG }, items: [] });

// ---- sanitising: anything from a share link or localStorage goes through here ----
const KINDS = ["piece", "pattern", "emb", "letter", "text", "photo", "panel"];
const okColor = (c) => COLORS.includes(c) || /^#[0-9a-f]{6}$/i.test(c);
const okRef = (kind, r) => (kind === "piece" ? ORDER.includes(r) : kind === "pattern" ? PATTERNS.includes(r) : kind === "emb" ? EMB.includes(r) : kind === "letter" ? LETTERS.includes(r) : kind === "photo" ? /^(s\d|u[a-z0-9]{1,12})$/.test(r) : true);
export function cleanItem(o) {
  if (!o || !KINDS.includes(o.kind) || !okRef(o.kind, o.ref ?? "")) return null;
  const d = DEF_ITEM, it = { ...d };
  it.kind = o.kind; it.ref = String(o.ref ?? "").slice(0, 120);
  it.id = /^[a-z0-9]{2,12}$/.test(o.id || "") ? o.id : uid();
  it.text = String(o.text ?? "").slice(0, 120);
  it.x = clamp(num(o.x, 0), -5000, 5000); it.y = clamp(num(o.y, 0), -5000, 5000);
  it.size = clamp(num(o.size, d.size), 6, 4000); it.rot = clamp(num(o.rot, 0), -3600, 3600);
  it.mx = !!o.mx; it.my = !!o.my;
  it.p = clamp(num(o.p, 0.5), 0, 1); it.f = clamp(num(o.f, 0.5), 0, 1);
  it.color = okColor(String(o.color)) ? String(o.color) : "accent";
  it.opacity = clamp(num(o.opacity, 1), 0, 1);
  it.blend = BLENDS.includes(o.blend) ? o.blend : "normal";
  it.locked = !!o.locked; it.hidden = !!o.hidden;
  it.maskBy = /^[a-z0-9]{2,12}$/.test(o.maskBy || "") ? o.maskBy : "";
  it.maskMode = o.maskMode === "luma" ? "luma" : "clip";
  it.ar = clamp(num(o.ar, 1), 0.05, 20); it.sym = o.sym !== false;
  return it;
}
export function cleanDoc(d) {
  const doc = newDoc();
  if (!d || typeof d !== "object") return doc;
  doc.w = clamp(Math.round(num(d.w, 960)), 100, 4000); doc.h = clamp(Math.round(num(d.h, 600)), 100, 4000);
  const b = d.bg || {};
  doc.bg = { t: ["none", "solid", "tint", "pattern"].includes(b.t) ? b.t : "solid", c: okColor(String(b.c)) ? String(b.c) : "panel", pat: PATTERNS.includes(b.pat) ? b.pat : "tessera", p: clamp(num(b.p, 0.7), 0, 1), f: clamp(num(b.f, 0.5), 0, 1), op: clamp(num(b.op, 0.3), 0, 1) };
  doc.items = (Array.isArray(d.items) ? d.items : []).slice(0, 200).map(cleanItem).filter(Boolean);
  const ids = new Set(doc.items.map((i) => i.id));
  doc.items.forEach((i) => { if (i.maskBy && (!ids.has(i.maskBy) || i.maskBy === i.id)) i.maskBy = ""; });
  return doc;
}

// ---- share link ----
const r2 = (v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v);
const b64e = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64d = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));
export function encodePayload(name, doc) {
  const items = doc.items.map((it) => { const o = {}; for (const k in it) if (k === "id" || k === "kind" || k === "ref" || it[k] !== DEF_ITEM[k]) o[k] = r2(it[k]); return o; });
  return b64e(JSON.stringify({ n: name, d: { ...doc, items } }));
}
export function decodePayload(str) {
  try { const o = JSON.parse(b64d(str)); return { name: String(o.n || "Shared").slice(0, 60), doc: cleanDoc(o.d) }; } catch { return null; }
}

// ---- history ----
export class History {
  constructor(doc) { this.reset(doc); }
  reset(doc) { this.stack = [JSON.stringify(doc)]; this.i = 0; }
  push(doc) { const s = JSON.stringify(doc); if (s === this.stack[this.i]) return false; this.stack.length = this.i + 1; this.stack.push(s); if (this.stack.length > 120) this.stack.shift(); this.i = this.stack.length - 1; return true; }
  undo() { if (this.i > 0) { this.i--; return JSON.parse(this.stack[this.i]); } return null; }
  redo() { if (this.i < this.stack.length - 1) { this.i++; return JSON.parse(this.stack[this.i]); } return null; }
  get canUndo() { return this.i > 0; }
  get canRedo() { return this.i < this.stack.length - 1; }
}

// ---- storage ----
const KEY = "symbolang.play.v1", PKEY = "symbolang.play.photos.v1";
const readStore = (key) => {
  try {
    const o = JSON.parse(localStorage.getItem(key) || "null");
    if (o && Array.isArray(o.comps) && o.comps.length) return { cur: o.cur, comps: o.comps.map((c) => ({ id: String(c.id), name: String(c.name || "Untitled").slice(0, 60), doc: cleanDoc(c.doc) })) };
  } catch {}
  return null;
};
// Two compositions are the same when name and content match; item ids are random, so compare without them.
const sameKey = (c) => { const ids = c.doc.items.map((i) => i.id); return JSON.stringify([c.name, { ...c.doc, items: c.doc.items.map((i) => ({ ...i, id: "", maskBy: ids.indexOf(i.maskBy) })) }]); };
export function mergeStores(main, extra) {
  if (!main) return extra;
  const seen = new Set(main.comps.map(sameKey)), ids = new Set(main.comps.map((c) => c.id)), comps = [...main.comps];
  for (const c of extra?.comps || []) {
    const k = sameKey(c); if (seen.has(k)) continue;
    seen.add(k); const id = ids.has(c.id) ? uid() : c.id; ids.add(id); comps.push({ ...c, id });
  }
  return { cur: main.cur, comps };
}
// One-time move of what an earlier second playground page kept under its own keys. A legacy key is removed only after its content is safely written.
const LEGACY = "symbolang.play2.v1", LEGACY_PREFS = "symbolang.play2.prefs";
export const PREFS_KEY = "symbolang.play.prefs.v1";
export function migrateLegacy() {
  try {
    const old = readStore(LEGACY);
    if (old && saveStore(mergeStores(readStore(KEY), old))) localStorage.removeItem(LEGACY);
    const p = localStorage.getItem(LEGACY_PREFS);
    if (p !== null) { if (localStorage.getItem(PREFS_KEY) === null) localStorage.setItem(PREFS_KEY, p.replace('"_v1"', '"_classic"')); localStorage.removeItem(LEGACY_PREFS); }
  } catch {}
}
export function loadStore() { return readStore(KEY); }
export function saveStore(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
export function loadPhotos() { try { return JSON.parse(localStorage.getItem(PKEY) || "{}") || {}; } catch { return {}; } }
export function savePhotos(p) { try { localStorage.setItem(PKEY, JSON.stringify(p)); return true; } catch { return false; } }
