// SymboLang playground: a layered composer on a hex lattice.
import { pieces, toD } from "../symbolang-geo.js";
import { ORDER, PATTERNS, EMB, LETTERS, NAMES, EMB_NAMES, LETTER_NAMES, COLORS, BLENDS, SIZES, SAMPLES, A, RH, newItem, newDoc, cleanDoc, encodePayload, decodePayload, History, loadPhotos, savePhotos, clamp, uid } from "../play/model.js";
import { NS, esc, ax, hasPhase, hasForm, itemLabel, localBox, maskSources, itemGroup, maskDefs, bgMarkup, latticeDefs, nearestLattice, xform, isGeo } from "../play/render.js";
import { STARTERS, surprise } from "../play/starters.js";
import { initRules } from "./ui.js";
import { exportSvg, exportPng, exportHtml, download, copyText } from "../play/export.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const cv = $("#cv"), cvbox = $("#cvbox"), statusEl = $("#status"), insp = $("#insp");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// v2 keeps its own saved compositions (the v1 page's store is never read or written from here)
const KEY2 = "symbolang.play2.v1";
function loadStore() { try { const o = JSON.parse(localStorage.getItem(KEY2) || "null"); if (o && Array.isArray(o.comps) && o.comps.length) return { cur: o.cur, comps: o.comps.map((c) => ({ id: String(c.id), name: String(c.name || "Untitled").slice(0, 60), doc: cleanDoc(c.doc) })) }; } catch {} return null; }
function saveStore(s) { try { localStorage.setItem(KEY2, JSON.stringify(s)); return true; } catch { return false; } }

// ---------- state ----------
const S = { doc: newDoc(), name: "Untitled", cur: "", comps: [], sel: null, snap: true, grid: true, photos: loadPhotos(), hist: null, photosDirty: false };
const selItem = () => S.doc.items.find((i) => i.id === S.sel) || null;
const byId = (id) => S.doc.items.find((i) => i.id === id);
const clone = (o) => JSON.parse(JSON.stringify(o));
let sayT; function say(msg) { statusEl.textContent = msg; clearTimeout(sayT); sayT = setTimeout(() => (statusEl.textContent = ""), 3200); }

// ---------- canvas scaffold ----------
cv.innerHTML = `<defs id="dfs"></defs><g id="bg"></g><rect id="grid" fill="url(#lat)" pointer-events="none"/><g id="items"></g><g id="guides" pointer-events="none"></g><g id="ov"></g>`;
const dfs = $("#dfs"), bgG = $("#bg"), gridR = $("#grid"), itemsG = $("#items"), guidesG = $("#guides"), ovG = $("#ov");
const live = { live: true, photos: S.photos };
const kPx = () => { const m = cv.getScreenCTM(); return m ? 1 / m.a : 1; };

function renderDefs() {
  dfs.innerHTML = `<g style="display:none"></g>` + latticeDefs(S.doc).replace("<pattern ", '<pattern style="stroke:var(--muted);fill:var(--muted);opacity:.11" ') + maskDefs(S.doc, live);
}
function renderCanvas() {
  const d = S.doc;
  cv.setAttribute("viewBox", `0 0 ${d.w} ${d.h}`);
  cvbox.dataset.bg = d.bg.t;
  gridR.setAttribute("width", d.w); gridR.setAttribute("height", d.h); gridR.style.display = S.grid ? "" : "none";
  renderDefs();
  bgG.innerHTML = bgMarkup(d, live);
  const srcs = maskSources(d);
  itemsG.innerHTML = d.items.map((it) => itemGroup(it, d, live, srcs)).join("");
  fit(); renderOverlay();
}
function renderItem(id) {
  const it = byId(id); if (!it) return;
  const srcs = maskSources(S.doc), old = itemsG.querySelector(`[data-id="${id}"]`);
  const t = document.createElementNS(NS, "g"); t.innerHTML = itemGroup(it, S.doc, live, srcs);
  const n = t.firstElementChild; if (old) old.replaceWith(n); else itemsG.append(n);
  if (it.maskBy || srcs.has(id)) renderDefs();
  renderOverlay();
}
function setTransform(it) {
  const g = itemsG.querySelector(`[data-id="${it.id}"] > .t`); if (g) g.setAttribute("transform", xform(it));
  const m = dfs.querySelector(`[data-m="${it.id}"]`); if (m) m.setAttribute("transform", xform(it));
  renderOverlay();
}

const stageEl = $("#cv-wrap");
function fit() {
  const d = S.doc;
  if (matchMedia("(max-width: 900px)").matches) { cvbox.style.width = "100%"; cvbox.style.height = ""; cvbox.style.aspectRatio = `${d.w} / ${d.h}`; return; }
  const cs = getComputedStyle(stageEl), aw = stageEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const ah = stageEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - ($(".keys")?.offsetHeight || 0) - 10;
  const k = Math.max(0.05, Math.min(aw / d.w, ah / d.h));
  cvbox.style.aspectRatio = ""; cvbox.style.width = Math.floor(d.w * k) + "px"; cvbox.style.height = Math.floor(d.h * k) + "px";
}
new ResizeObserver(() => { fit(); renderOverlay(); }).observe(stageEl);

// ---------- geometry helpers ----------
function toCanvas(it, lx, ly) {
  const sx = it.mx ? -1 : 1, sy = it.my ? -1 : 1, a = it.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = lx * sx, y = ly * sy;
  return [it.x + x * c - y * s, it.y + x * s + y * c];
}
function boxOf(it) {
  if (it.kind === "text") { // measure the real text if it is on screen
    const t = itemsG.querySelector(`[data-id="${it.id}"] text`);
    if (t) { try { const b = t.getBBox(); if (b.width > 0) { const w = b.width / 2; return [-w, -0.42 * it.size, w, 0.42 * it.size]; } } catch {} }
  }
  return localBox(it);
}
function corners(it) { const [a, b, c, d] = boxOf(it); return [[a, b], [c, b], [c, d], [a, d]].map(([x, y]) => toCanvas(it, x, y)); }
function ports(it, dx = 0, dy = 0) {
  const [a, b, c, d] = boxOf(it), mx = (a + c) / 2, my = (b + d) / 2;
  return [[mx, my], [a, my], [c, my], [mx, b], [mx, d]].map(([x, y]) => { const p = toCanvas(it, x, y); return [p[0] + dx, p[1] + dy]; });
}
function toDoc(e) { const pt = cv.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const p = pt.matrixTransform(cv.getScreenCTM().inverse()); return [p.x, p.y]; }

// ---------- overlay: selection box, handles ----------
function renderOverlay() {
  const it = selItem();
  if (!it || it.hidden) { ovG.innerHTML = ""; return; }
  const k = kPx(), cs = corners(it), [a, b, c, d] = boxOf(it);
  const ctr = toCanvas(it, (a + c) / 2, (b + d) / 2), top = toCanvas(it, (a + c) / 2, b);
  let ux = top[0] - ctr[0], uy = top[1] - ctr[1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
  const rh = [top[0] + ux * 26 * k, top[1] + uy * 26 * k], sh = cs[2];
  const pts = cs.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");
  const hnd = (cls, p, label) => `<g class="h ${cls}" data-h="${cls}" tabindex="-1" role="img" aria-label="${label}"><circle cx="${p[0]}" cy="${p[1]}" r="${16 * k}" class="hh"/><circle cx="${p[0]}" cy="${p[1]}" r="${6.5 * k}" class="hd"/></g>`;
  ovG.innerHTML = `<polygon points="${pts}" class="selbox" style="stroke-width:${1.5 * k}px;stroke-dasharray:${5 * k} ${4 * k}"/>` +
    (it.locked ? "" : `<line x1="${top[0]}" y1="${top[1]}" x2="${rh[0]}" y2="${rh[1]}" class="rotline" style="stroke-width:${1.5 * k}px"/>${hnd("rot", rh, "Rotate")}${hnd("scale", sh, "Scale")}`);
}
function drawGuide(hit) {
  const k = kPx();
  guidesG.innerHTML = hit ? `<circle cx="${hit.t[0]}" cy="${hit.t[1]}" r="${8 * k}" class="gc${hit.join ? " join" : ""}" style="stroke-width:${2 * k}px"/><circle cx="${hit.t[0]}" cy="${hit.t[1]}" r="${2.5 * k}" class="gd"/>` : "";
}

// ---------- history and persistence ----------
let pT;
function persist() { clearTimeout(pT); pT = setTimeout(doPersist, 250); }
function curComp() { return S.comps.find((c) => c.id === S.cur); }
function doPersist() {
  const c = curComp(); if (!c) return;
  c.doc = S.doc; c.name = S.name;
  const ok = saveStore({ cur: S.cur, comps: S.comps });
  if (S.photosDirty) { if (!savePhotos(S.photos)) say("That photo is too big to keep after a reload. It stays for this session."); S.photosDirty = false; }
  if (!ok) say("Could not save in this browser. Export to keep your work.");
  try { history.replaceState(null, "", "#c=" + encodePayload(S.name, S.doc)); } catch {}
}
function commit() { if (S.hist.push(S.doc)) { syncBar(); } persist(); }
let cT; function commitSoon() { clearTimeout(cT); cT = setTimeout(commit, 450); }
function restore(json) {
  S.doc = json; if (!byId(S.sel)) S.sel = null;
  renderAll(); persist();
}
const undo = () => { const d = S.hist.undo(); if (d) restore(d); else say("Nothing to undo."); };
const redo = () => { const d = S.hist.redo(); if (d) restore(d); else say("Nothing to redo."); };

// ---------- full render ----------
function renderAll() { renderCanvas(); renderLayers(); buildInspector(); syncBar(); }
function syncBar() {
  $("#b-undo").disabled = !S.hist.canUndo; $("#b-redo").disabled = !S.hist.canRedo;
  $("#b-snap").setAttribute("aria-pressed", S.snap); $("#b-grid").setAttribute("aria-pressed", S.grid);
  if ($("#name").value !== S.name) $("#name").value = S.name;
  renderComps();
}

// ---------- layers ----------
const IC = {
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeoff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" opacity=".35"/><path d="M3 3l18 18"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
  unlock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V8a4 4 0 017.5-2" opacity=".6"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  dup: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/></svg>',
  del: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>',
};
function renderLayers() {
  const ul = $("#layers"); ul.innerHTML = "";
  const items = S.doc.items;
  if (!items.length) { ul.innerHTML = `<li class="empty">Empty. Add something from the shelf.</li>`; return; }
  const srcs = maskSources(S.doc), n = items.length;
  [...items].reverse().forEach((it, k) => {
    const i = n - 1 - k, L = esc(itemLabel(it)), li = document.createElement("li");
    li.draggable = true; li.dataset.id = it.id;
    li.className = "row" + (it.id === S.sel ? " sel" : "") + (it.hidden ? " hid" : "") + (it.locked ? " lck" : "");
    const b = (a, label, icon, extra = "") => `<button type="button" class="mini ic" data-a="${a}" data-id="${it.id}" aria-label="${label} ${L}" title="${label}"${extra}>${icon}</button>`;
    li.innerHTML = `<span class="grip" aria-hidden="true" title="Drag to reorder">⠿</span>` +
      `<button type="button" class="ly" data-a="sel" data-id="${it.id}" ${it.id === S.sel ? 'aria-current="true"' : ""}>${L}${srcs.has(it.id) ? " <i>mask</i>" : ""}${it.locked ? " <i>locked</i>" : ""}</button>` +
      b("fwd", "Move up", IC.up, i === n - 1 ? " disabled" : "") + b("back", "Move down", IC.down, i === 0 ? " disabled" : "") +
      b("hide", it.hidden ? "Show" : "Hide", it.hidden ? IC.eyeoff : IC.eye, ` aria-pressed="${it.hidden}"`) +
      b("lock", it.locked ? "Unlock" : "Lock", it.locked ? IC.lock : IC.unlock, ` aria-pressed="${it.locked}"`) +
      b("dup", "Duplicate", IC.dup) + b("del", "Delete", IC.del);
    ul.append(li);
  });
}
function afterListAction(id, a) {
  const q = (x) => $(`#layers [data-id="${id}"][data-a="${x}"]`);
  const e = q(a); (e && !e.disabled ? e : q("sel"))?.focus({ preventScroll: true });
}
$("#layers").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const it = byId(b.dataset.id); if (!it) return;
  const a = b.dataset.a;
  if (a === "hide") { it.hidden = !it.hidden; renderCanvas(); renderLayers(); syncInspector(); commit(); }
  else if (a === "lock") { it.locked = !it.locked; renderCanvas(); renderLayers(); syncInspector(); commit(); }
  else if (a === "del") { const i = S.doc.items.indexOf(it); removeItem(it.id); const nx = S.doc.items[Math.min(i, S.doc.items.length - 1)]; if (nx) $(`#layers [data-id="${nx.id}"][data-a="sel"]`)?.focus({ preventScroll: true }); return; }
  else if (a === "dup") { duplicate(it.id, false); return; }
  else if (a === "fwd" || a === "back") { if (S.sel !== it.id) S.sel = it.id; reorder(a, false); afterListAction(it.id, a); return; }
  else { select(it.id); afterListAction(it.id, "sel"); return; }
  afterListAction(it.id, a);
});
// drag to reorder in the list (the list is top first)
let dragLy = null;
const lyClear = () => $$("#layers li").forEach((l) => l.classList.remove("over-top", "over-bot", "dragging"));
$("#layers").addEventListener("dragstart", (e) => {
  const li = e.target.closest?.("li.row"); if (!li) return;
  dragLy = li.dataset.id; e.dataTransfer.setData("application/x-symbolang-layer", dragLy); e.dataTransfer.effectAllowed = "move"; li.classList.add("dragging");
});
$("#layers").addEventListener("dragover", (e) => {
  if (!dragLy) return; const li = e.target.closest("li.row"); if (!li) return; e.preventDefault();
  const r = li.getBoundingClientRect(), top = e.clientY < r.top + r.height / 2;
  $$("#layers li").forEach((l) => l.classList.remove("over-top", "over-bot")); if (li.dataset.id !== dragLy) li.classList.add(top ? "over-top" : "over-bot");
});
$("#layers").addEventListener("drop", (e) => {
  if (!dragLy) return; const li = e.target.closest("li.row"); if (!li) return; e.preventDefault();
  const r = li.getBoundingClientRect(), top = e.clientY < r.top + r.height / 2, src = dragLy; dragLy = null; lyClear();
  if (li.dataset.id !== src) moveLayer(src, li.dataset.id, top);
});
$("#layers").addEventListener("dragend", () => { dragLy = null; lyClear(); });
// put `id` just above (aboveTarget) or just below the target in z-order
function moveLayer(id, targetId, above) {
  const a = S.doc.items, it = byId(id); if (!it || !byId(targetId)) return;
  a.splice(a.indexOf(it), 1); const t = a.findIndex((o) => o.id === targetId); a.splice(above ? t + 1 : t, 0, it);
  S.sel = id; renderAll(); commit();
}

// ---------- selection ----------
function select(id, focus) {
  S.sel = id; renderOverlay(); renderLayers(); buildInspector();
  if (focus) itemsG.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true });
}

// ---------- add / delete / order ----------
function freeSpot() {
  const d = S.doc, cx = d.w / 2, cy = d.h / 2, cand = [];
  for (let j = -3; j <= 3; j++) for (let i = -4; i <= 4; i++) cand.push([i, j]);
  cand.sort((p, q) => p[0] ** 2 + p[1] ** 2 - q[0] ** 2 - q[1] ** 2);
  for (const [i, j] of cand) {
    const x = cx + i * A * 2, y = cy + j * RH * 2;
    if (!d.items.some((o) => Math.hypot(o.x - x, o.y - y) < 30)) return [x, y];
  }
  return [cx, cy];
}
function addItem(kind, ref, over = {}, at) {
  const [x, y] = at || freeSpot();
  const it = newItem(kind, ref, { x, y, ...over });
  const maxS = Math.min(S.doc.w, S.doc.h);
  if (it.kind !== "photo" && it.kind !== "pattern" && it.size > maxS * 0.8) it.size = Math.round(maxS * 0.6);
  S.doc.items.push(it); S.sel = it.id; renderAll(); commit();
  itemsG.querySelector(`[data-id="${it.id}"]`)?.focus({ preventScroll: true });
  return it;
}
function removeItem(id) {
  S.doc.items = S.doc.items.filter((i) => i.id !== id);
  S.doc.items.forEach((i) => { if (i.maskBy === id) i.maskBy = ""; });
  if (S.sel === id) S.sel = null; renderAll(); commit();
}
function duplicate(id = S.sel, focusCanvas = true) {
  const it = byId(id); if (!it) return;
  const c = { ...clone(it), id: uid(), x: it.x + A / 2, y: it.y + RH, locked: false };
  const i = S.doc.items.indexOf(it); S.doc.items.splice(i + 1, 0, c); S.sel = c.id; renderAll(); commit();
  if (focusCanvas) itemsG.querySelector(`[data-id="${c.id}"]`)?.focus({ preventScroll: true }); else $(`#layers [data-id="${c.id}"][data-a="sel"]`)?.focus({ preventScroll: true });
}
function reorder(how, focusCanvas = true) {
  const it = selItem(); if (!it) return; const a = S.doc.items, i = a.indexOf(it);
  const j = how === "fwd" ? Math.min(a.length - 1, i + 1) : how === "back" ? Math.max(0, i - 1) : how === "front" ? a.length - 1 : 0;
  if (j === i) return; a.splice(i, 1); a.splice(j, 0, it); renderAll(); commit();
  if (focusCanvas) itemsG.querySelector(`[data-id="${it.id}"]`)?.focus({ preventScroll: true }); else $(`#layers [data-id="${it.id}"][data-a="sel"]`)?.focus({ preventScroll: true });
}

// ---------- pointer interaction ----------
let drag = null;
cv.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  const h = e.target.closest("[data-h]"), g = e.target.closest(".it");
  const it = selItem();
  if (h && it && !it.locked) {
    const [px, py] = toDoc(e); cv.setPointerCapture(e.pointerId);
    drag = { mode: h.dataset.h, id: it.id, c: [it.x, it.y], a0: Math.atan2(py - it.y, px - it.x), r0: it.rot, d0: Math.hypot(px - it.x, py - it.y) || 1, s0: it.size, moved: false };
    e.preventDefault();
  } else if (g) {
    const t = byId(g.dataset.id); if (!t) return;
    if (S.sel !== t.id) select(t.id);
    if (t.locked) return;
    const [px, py] = toDoc(e); cv.setPointerCapture(e.pointerId);
    drag = { mode: "move", id: t.id, p0: [px, py], x0: t.x, y0: t.y, moved: false };
  } else { if (S.sel) select(null); }
});
cv.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const it = byId(drag.id); if (!it) return;
  const [px, py] = toDoc(e); drag.moved = true;
  if (drag.mode === "move") {
    let dx = px - drag.p0[0], dy = py - drag.p0[1], hit = null;
    if (S.snap && !e.altKey) {
      const k = kPx(), thr = 11 * k, mine = ports(it, drag.x0 - it.x + dx, drag.y0 - it.y + dy), targets = [];
      S.doc.items.forEach((o) => { if (o.id !== it.id && !o.hidden) ports(o).forEach((p) => targets.push(p)); });
      mine.forEach((P) => {
        const L = nearestLattice(S.doc, P[0], P[1]); if (L.d < thr && (!hit || L.d < hit.d)) hit = { d: L.d, t: [L.x, L.y], P, join: false };
        targets.forEach((T) => { const d = Math.hypot(T[0] - P[0], T[1] - P[1]) - 4 * k; if (d < thr && (!hit || d < hit.d)) hit = { d, t: T, P, join: true }; });
      });
      if (hit) { dx += hit.t[0] - hit.P[0]; dy += hit.t[1] - hit.P[1]; }
    }
    it.x = drag.x0 + dx; it.y = drag.y0 + dy; setTransform(it); drawGuide(hit);
    syncNums(it);
  } else if (drag.mode === "rot") {
    let r = drag.r0 + (Math.atan2(py - drag.c[1], px - drag.c[0]) - drag.a0) * 180 / Math.PI;
    r = e.shiftKey ? Math.round(r / 60) * 60 : Math.round(r);
    it.rot = ((r + 540) % 360) - 180; setTransform(it); syncNums(it);
  } else if (drag.mode === "scale") {
    it.size = Math.round(clamp(drag.s0 * Math.hypot(px - drag.c[0], py - drag.c[1]) / drag.d0, 8, 2400)); setTransform2(it); syncNums(it);
  }
});
function setTransform2(it) { renderItem(it.id); } // size changes the art itself
function endDrag() { if (!drag) return; const m = drag.moved; drag = null; guidesG.innerHTML = ""; if (m) commit(); }
cv.addEventListener("pointerup", endDrag); cv.addEventListener("pointercancel", endDrag);

// drop from the shelf
cv.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("application/x-symbolang")) e.preventDefault(); });
cv.addEventListener("drop", (e) => {
  const raw = e.dataTransfer.getData("application/x-symbolang"); if (!raw) return; e.preventDefault();
  let [x, y] = toDoc(e); if (S.snap) { const L = nearestLattice(S.doc, x, y); x = L.x; y = L.y; }
  try { const o = JSON.parse(raw); addShelf(o.kind, o.ref, [x, y]); } catch {}
});

// ---------- keyboard ----------
document.addEventListener("keydown", (e) => {
  const t = e.target, typing = t.matches?.("textarea, select, input:not([type=range]):not([type=checkbox]):not([type=color]):not([type=file])");
  if (typing) return;
  const mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase();
  if (mod && key === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && key === "y") { e.preventDefault(); redo(); return; }
  if (mod && key === "d") { e.preventDefault(); duplicate(); return; }
  if (mod || e.altKey) return;
  if (key === "escape") { $$("details.menu[open]").forEach((d) => (d.open = false)); closeShelf(); if (S.sel) select(null); return; }
  const it = selItem(); if (!it) return;
  const inCanvas = t === document.body || cv.contains(t) || $("#layers").contains(t);
  if (!inCanvas) return;
  if (key === "delete" || key === "backspace") {
    e.preventDefault(); const i = S.doc.items.indexOf(it), inList = $("#layers").contains(t); removeItem(it.id);
    if (inList) { const nx = S.doc.items[Math.min(i, S.doc.items.length - 1)]; if (nx) $(`#layers [data-id="${nx.id}"][data-a="sel"]`)?.focus({ preventScroll: true }); }
    return;
  }
  const fc = !$("#layers").contains(t);
  if (key === "pageup") { e.preventDefault(); reorder("fwd", fc); return; }
  if (key === "pagedown") { e.preventDefault(); reorder("back", fc); return; }
  if (key === "home") { e.preventDefault(); reorder("front", fc); return; }
  if (key === "end") { e.preventDefault(); reorder("bottom", fc); return; }
  if (key === "[") { reorder("back", !$("#layers").contains(t)); return; }
  if (key === "]") { reorder("fwd", !$("#layers").contains(t)); return; }
  if (key === "}") { reorder("front", !$("#layers").contains(t)); return; }
  if (key === "{") { reorder("bottom", !$("#layers").contains(t)); return; }
  if (key === "r") { if (!it.locked) { it.rot = (((it.rot + 60 + 180) % 360) + 360) % 360 - 180; setTransform(it); syncNums(it); commitSoon(); } return; }
  const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
  if (arrows) {
    e.preventDefault(); if (it.locked) { say("Locked."); return; }
    it.x += arrows[0] * (e.shiftKey ? A : 1); it.y += arrows[1] * (e.shiftKey ? RH * 2 : 1);
    setTransform(it); syncNums(it); commitSoon();
  }
});
cv.addEventListener("focusin", (e) => { const g = e.target.closest?.(".it"); if (g && S.sel !== g.dataset.id) select(g.dataset.id); });

// ---------- inspector ----------
const SW = [["accent", "Accent"], ["accent2", "Accent 2"], ["ink", "Ink"], ["dim", "Dim"]];
const swatches = (name, keys) => keys.map(([k, l]) => `<button type="button" class="sw" data-sw="${name}" data-c="${k}" style="--c:var(${{ accent: "--accent", accent2: "--accent-2", ink: "--text", dim: "--muted", ground: "--ground", panel: "--panel" }[k]})" aria-label="${l}" title="${l}" aria-pressed="false"></button>`).join("");
const range = (k, label, min = 0, max = 100, step = 1) => `<div class="fld" data-when="${k}"><label for="r-${k}">${label} <output id="o-${k}"></output></label><input id="r-${k}" type="range" data-k="${k}" min="${min}" max="${max}" step="${step}"></div>`;
const numf = (k, label, min, max) => `<div class="fld half" data-when="${k}"><label for="n-${k}">${label}</label><input id="n-${k}" type="number" data-k="${k}" min="${min}" max="${max}" step="1"></div>`;
function buildInspector() {
  const it = selItem();
  const bgOpts = (v) => [["none", "None"], ["solid", "Solid"], ["tint", "Accent tint"], ["pattern", "Pattern"]].map(([k, l]) => `<option value="${k}"${v === k ? " selected" : ""}>${l}</option>`).join("");
  let html = "";
  if (it) {
    html += `<div class="panel" id="pn-sel"><h2>Selected <b>${esc(itemLabel(it))}</b></h2>
      ${range("p", "Phase")}${range("f", "Form")}
      <div class="two">${numf("size", "Size", 8, 2400)}${numf("rot", "Rotation", -180, 180)}</div>
      <div class="two">${numf("x", "X", -5000, 5000)}${numf("y", "Y", -5000, 5000)}</div>
      ${range("ar", "Height", 5, 300)}
      <div class="fld" data-when="text"><label for="i-text">Text</label><input id="i-text" type="text" data-k="text" maxlength="120"><label class="chk" for="c-sym"><input id="c-sym" type="checkbox" data-k="sym"> Set in the SymboLang font</label></div>
      <div class="btns"><button type="button" data-act="mx">Mirror left/right</button><button type="button" data-act="my">Mirror up/down</button><button type="button" data-act="r60">Turn 60</button><button type="button" data-act="reset">Reset layer</button></div>
      <div class="fld" data-when="color"><span class="lbl" id="l-col">Colour</span><div class="sws" role="group" aria-labelledby="l-col">${swatches("color", SW)}<input type="color" data-k="custom" aria-label="Custom colour" title="Custom colour"></div></div>
      ${range("opacity", "Opacity")}
      <div class="two"><div class="fld"><label for="s-blend">Blend</label><select id="s-blend" data-k="blend">${BLENDS.map((b) => `<option>${b}</option>`).join("")}</select></div>
      <div class="fld"><label for="s-mask">Masked by</label><select id="s-mask" data-k="maskBy"></select></div></div>
      <div class="fld" data-when="maskMode"><label for="s-mm">Mask mode</label><select id="s-mm" data-k="maskMode"><option value="clip">Clip (shape only)</option><option value="luma">Luminosity (shape and its tone)</option></select></div>
      <div class="btns"><button type="button" data-act="front">To front</button><button type="button" data-act="fwd">Forward</button><button type="button" data-act="back">Backward</button><button type="button" data-act="bottom">To back</button></div>
      <div class="btns"><button type="button" data-act="lock" aria-pressed="false">Lock</button><button type="button" data-act="hide" aria-pressed="false">Hide</button><button type="button" data-act="swap">Swap</button><button type="button" data-act="dup">Duplicate</button><button type="button" data-act="del" class="danger">Delete</button></div></div>`;
  } else html += `<div class="panel"><h2>Selected</h2><p class="hint">Nothing selected. Click an item, or add one from the shelf.</p></div>`;
  html += `<div class="panel" id="pn-cv"><h2>Canvas</h2>
    <div class="fld"><label for="s-size">Size</label><select id="s-size" data-bg="size">${Object.entries(SIZES).map(([k, v]) => `<option value="${k}">${v[2]}</option>`).join("")}<option value="custom">Custom</option></select></div>
    <div class="fld"><label for="s-bgt">Background</label><select id="s-bgt" data-bg="t">${bgOpts(S.doc.bg.t)}</select></div>
    <div class="fld" data-bgwhen="c"><span class="lbl" id="l-bgc">Background colour</span><div class="sws" role="group" aria-labelledby="l-bgc">${swatches("bgc", [...SW, ["ground", "Ground"], ["panel", "Panel"]])}<input type="color" data-bg="custom" aria-label="Custom background colour"></div></div>
    <div class="fld" data-bgwhen="pat"><label for="s-bgp">Pattern</label><select id="s-bgp" data-bg="pat">${PATTERNS.map((p) => `<option value="${p}">${NAMES[p]}</option>`).join("")}</select></div>
    <div class="fld" data-bgwhen="p"><label for="r-bgp">Phase <output id="o-bgp"></output></label><input id="r-bgp" type="range" data-bg="p" min="0" max="100"></div>
    <div class="fld" data-bgwhen="f"><label for="r-bgf">Form <output id="o-bgf"></output></label><input id="r-bgf" type="range" data-bg="f" min="0" max="100"></div>
    <div class="fld" data-bgwhen="op"><label for="r-bgo">Strength <output id="o-bgo"></output></label><input id="r-bgo" type="range" data-bg="op" min="0" max="100"></div></div>`;
  insp.innerHTML = html; syncInspector();
}
function syncNums(it) { for (const k of ["size", "rot", "x", "y"]) { const e = $("#n-" + k); if (e && e !== document.activeElement) e.value = Math.round(it[k]); } }
function syncInspector() {
  const it = selItem(), d = S.doc;
  if (it) {
    const show = { p: hasPhase(it) && it.kind !== "photo" && it.kind !== "panel", f: hasForm(it) && it.kind !== "photo" && it.kind !== "panel", size: true, rot: true, x: true, y: true, ar: it.kind === "photo" || it.kind === "panel", text: it.kind === "text", color: it.kind !== "photo", opacity: true, maskMode: !!it.maskBy };
    $$("#pn-sel [data-when]").forEach((r) => (r.hidden = !show[r.dataset.when]));
    const setR = (k, v, out) => { const e = $(`#r-${k}`); if (e) { e.value = v; const o = $(`#o-${k}`); if (o) o.textContent = out; } };
    setR("p", Math.round(it.p * 100), ax(it.p)); setR("f", Math.round(it.f * 100), ax(it.f));
    setR("opacity", Math.round(it.opacity * 100), Math.round(it.opacity * 100) + "%"); setR("ar", Math.round(it.ar * 100), Math.round(it.ar * 100) + "%");
    syncNums(it);
    const tx = $("#i-text"); if (tx && tx !== document.activeElement) tx.value = it.text;
    const cs2 = $("#c-sym"); if (cs2) cs2.checked = it.sym;
    $$('[data-sw="color"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.c === it.color)));
    const cu = $('[data-k="custom"]'); if (cu) cu.value = it.color[0] === "#" ? it.color : "#e6c84f";
    $("#s-blend").value = it.blend; $("#s-mm").value = it.maskMode;
    const ms = $("#s-mask");
    ms.innerHTML = `<option value="">None</option>` + d.items.filter((o) => o.id !== it.id && o.maskBy !== it.id).map((o) => `<option value="${o.id}">${esc(itemLabel(o))}</option>`).join(""); ms.value = it.maskBy;
    $('[data-act="lock"]').setAttribute("aria-pressed", it.locked); $('[data-act="lock"]').textContent = it.locked ? "Unlock" : "Lock";
    $('[data-act="hide"]').setAttribute("aria-pressed", it.hidden); $('[data-act="hide"]').textContent = it.hidden ? "Show" : "Hide";
  }
  const sz = Object.entries(SIZES).find(([, v]) => v[0] === d.w && v[1] === d.h); $("#s-size").value = sz ? sz[0] : "custom";
  const bg = d.bg, w = { c: bg.t !== "none", pat: bg.t === "pattern", p: bg.t === "pattern", f: bg.t === "pattern", op: bg.t === "tint" || bg.t === "pattern" };
  $$("[data-bgwhen]").forEach((r) => (r.hidden = !w[r.dataset.bgwhen]));
  $("#s-bgt").value = bg.t; $("#s-bgp").value = bg.pat;
  $("#r-bgp").value = Math.round(bg.p * 100); $("#o-bgp").textContent = ax(bg.p);
  $("#r-bgf").value = Math.round(bg.f * 100); $("#o-bgf").textContent = ax(bg.f);
  $("#r-bgo").value = Math.round(bg.op * 100); $("#o-bgo").textContent = Math.round(bg.op * 100) + "%";
  $$('[data-sw="bgc"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.c === bg.c)));
  const bu = $('[data-bg="custom"]'); if (bu) bu.value = bg.c[0] === "#" ? bg.c : "#1b2027";
}
function applyField(el, final) {
  const it = selItem(), k = el.dataset.k; if (!it) return;
  const v = el.type === "range" || el.type === "number" ? +el.value : el.value;
  if (k === "p") it.p = v / 100; else if (k === "f") it.f = v / 100;
  else if (k === "size") { if (!Number.isFinite(v)) return; it.size = clamp(v, 8, 2400); }
  else if (k === "rot") { if (!Number.isFinite(v)) return; it.rot = clamp(v, -180, 180); }
  else if (k === "x" || k === "y") { if (!Number.isFinite(v) || el.value === "") return; it[k] = clamp(v, -5000, 5000); }
  else if (k === "opacity") it.opacity = v / 100; else if (k === "ar") it.ar = v / 100;
  else if (k === "text") it.text = String(v).slice(0, 120);
  else if (k === "sym") it.sym = el.checked;
  else if (k === "custom") it.color = v;
  else if (k === "blend") it.blend = v; else if (k === "maskBy") it.maskBy = v; else if (k === "maskMode") it.maskMode = v;
  if (k === "maskBy" || k === "maskMode" || k === "text" || k === "sym") { renderCanvas(); renderLayers(); } else renderItem(it.id);
  if (k === "maskBy") syncInspector(); else { syncInspector(); }
  if (k === "text") renderLayers();
  if (final) commit(); else persist();
}
insp.addEventListener("input", (e) => {
  const el = e.target;
  if (el.dataset.k) applyField(el, false);
  else if (el.dataset.bg) applyBg(el, false);
});
insp.addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.k) applyField(el, true);
  else if (el.dataset.bg) applyBg(el, true);
});
insp.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const it = selItem();
  if (b.dataset.sw === "color" && it) { it.color = b.dataset.c; renderItem(it.id); syncInspector(); commit(); return; }
  if (b.dataset.sw === "bgc") { S.doc.bg.c = b.dataset.c; renderCanvas(); syncInspector(); commit(); return; }
  const a = b.dataset.act; if (!a || !it) return;
  if (a === "mx") { it.mx = !it.mx; setTransform(it); commit(); }
  else if (a === "my") { it.my = !it.my; setTransform(it); commit(); }
  else if (a === "r60") { it.rot = (((it.rot + 60 + 180) % 360) + 360) % 360 - 180; setTransform(it); syncNums(it); commit(); }
  else if (a === "reset") { const d = newItem(it.kind, it.ref, { x: it.x, y: it.y }); Object.assign(it, { size: d.size, rot: 0, mx: false, my: false, p: d.p, f: d.f, opacity: d.opacity, blend: "normal", color: d.color, ar: d.ar }); renderCanvas(); renderLayers(); buildInspector(); commit(); }
  else if (a === "lock") { it.locked = !it.locked; renderCanvas(); renderLayers(); syncInspector(); commit(); }
  else if (a === "hide") { it.hidden = !it.hidden; renderCanvas(); renderLayers(); syncInspector(); commit(); }
  else if (a === "swap") startSwap(it.id);
  else if (a === "dup") duplicate(); else if (a === "del") removeItem(it.id); else reorder(a);
});
function applyBg(el, final) {
  const k = el.dataset.bg, bg = S.doc.bg;
  if (k === "size") { if (el.value === "custom") return; const s = SIZES[el.value]; S.doc.w = s[0]; S.doc.h = s[1]; }
  else if (k === "t") bg.t = el.value; else if (k === "pat") bg.pat = el.value; else if (k === "custom") bg.c = el.value;
  else bg[k] = +el.value / 100;
  renderCanvas(); if (el.dataset.bg === "t" || k === "size") { buildInspector(); } else syncInspector();
  if (final) commit(); else persist();
}

// ---------- shelf ----------
const svgThumb = (id, wide) => { const p = pieces[id](0.6, 0.5); return `<svg viewBox="${wide ? "-200 -130 400 260" : "-100 -100 200 200"}" aria-hidden="true"><path d="${toD(p)}" fill="currentColor"/></svg>`; };
function shelfBtn(kind, ref, label, content, cls = "") { return `<button type="button" class="sh ${cls}" draggable="true" data-kind="${kind}" data-ref="${esc(ref)}" aria-label="Add ${esc(label)}" title="${esc(label)}">${content}</button>`; }
$("#sh-pieces").innerHTML = ORDER.map((id) => shelfBtn("piece", id, NAMES[id], svgThumb(id))).join("");
$("#sh-patterns").innerHTML = PATTERNS.map((id) => shelfBtn("pattern", id, "pattern " + NAMES[id], svgThumb(id, true), "wide")).join("");
$("#sh-emb").innerHTML = EMB.map((c) => shelfBtn("emb", c, "emblem " + EMB_NAMES[c], `<span class="sym">${c}</span>`)).join("");
$("#sh-letters").innerHTML = LETTERS.map((c) => shelfBtn("letter", c, "letter " + c + " " + LETTER_NAMES[c], `<span class="sym">${c}</span>`)).join("");
$$(".cnt").forEach((e) => { e.textContent = "(" + $("#" + e.dataset.n).children.length + ")"; });
$("#sh-photos").innerHTML = Object.entries(SAMPLES).map(([k, s]) => `<button type="button" class="sh photo" draggable="true" data-kind="photo" data-ref="${k}" aria-label="Add sample photo ${s.name}" title="${s.name}"><img src="${s.src}" alt="" loading="lazy"></button>`).join("");
// ---------- swap: the next shelf pick replaces this layer's symbol, keeping its place and style ----------
function startSwap(id) {
  S.swap = S.swap === id ? null : id;
  if (S.swap) { S.sel = id; renderOverlay(); buildInspector(); tab("add"); if (narrow()) openShelf(); say("Pick a symbol on the shelf to swap it in. Esc cancels."); }
  else say("Swap cancelled.");
  document.body.classList.toggle("swapping", !!S.swap); renderLayers();
}
function endSwap() { S.swap = null; document.body.classList.remove("swapping"); }
function swapSymbol(kind, ref) {
  const it = byId(S.swap); endSwap(); if (!it) { renderLayers(); return; }
  const d = newItem(kind, ref);
  Object.assign(it, { kind, ref, text: d.text, ar: kind === "photo" ? (SAMPLES[ref] ? SAMPLES[ref].ar : 0.625) : d.ar });
  S.sel = it.id; renderAll(); commit(); say("Swapped. Undo goes back.");
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.swap) { e.preventDefault(); startSwap(S.swap); } }, true);
function addShelf(kind, ref, at) {
  if (kind === "photo") { const s = SAMPLES[ref]; return addItem("photo", ref, { size: Math.min(420, Math.round(S.doc.w * 0.6)), ar: s ? s.ar : 0.625 }, at); }
  return addItem(kind, ref, {}, at);
}
$("#p-add").addEventListener("click", (e) => { const b = e.target.closest(".sh"); if (b) { if (S.swap) swapSymbol(b.dataset.kind, b.dataset.ref); else addShelf(b.dataset.kind, b.dataset.ref); if (narrow()) closeShelf(); } });
$("#p-add").addEventListener("dragstart", (e) => { const b = e.target.closest(".sh"); if (!b) return; e.dataTransfer.setData("application/x-symbolang", JSON.stringify({ kind: b.dataset.kind, ref: b.dataset.ref })); e.dataTransfer.effectAllowed = "copy"; });
$("#f-text").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#in-text").value.trim() || "Text"; addItem("text", v, { text: v }); $("#in-text").value = ""; if (narrow()) closeShelf(); });
$("#add-panel").addEventListener("click", () => { addItem("panel", "", {}); if (narrow()) closeShelf(); });
$("#in-photo").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const url = URL.createObjectURL(f), img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    const ref = "u" + Math.random().toString(36).slice(2, 8); S.photos[ref] = c.toDataURL("image/jpeg", 0.85); S.photosDirty = true;
    addItem("photo", ref, { size: Math.min(420, Math.round(S.doc.w * 0.6)), ar: c.height / c.width });
    say("Photo added. It stays on this computer.");
  } catch { say("Could not read that file as an image."); }
  if (narrow()) closeShelf();
});
// tabs
function tab(which) {
  ["add", "saved"].forEach((k) => { $("#t-" + k).setAttribute("aria-selected", String(k === which)); $("#p-" + k).hidden = k !== which; });
}
$("#t-add").addEventListener("click", () => tab("add")); $("#t-saved").addEventListener("click", () => tab("saved"));
// drawer on narrow screens
const narrow = () => matchMedia("(max-width: 900px)").matches;
function openShelf() { $("#shelf").classList.add("open"); $("#scrim").hidden = false; $("#b-shelf").setAttribute("aria-expanded", "true"); $("#t-add").focus(); }
function closeShelf() { $("#shelf").classList.remove("open"); $("#scrim").hidden = true; $("#b-shelf").setAttribute("aria-expanded", "false"); }
$("#b-shelf").addEventListener("click", () => ($("#shelf").classList.contains("open") ? closeShelf() : openShelf()));
$("#b-shelf-close").addEventListener("click", () => { closeShelf(); $("#b-shelf").focus(); }); $("#scrim").addEventListener("click", closeShelf);

// ---------- saved compositions ----------
function renderComps() {
  $("#comps").innerHTML = S.comps.map((c) => `<li><button type="button" data-id="${c.id}" ${c.id === S.cur ? 'aria-current="true"' : ""}>${esc(c.id === S.cur ? S.name : c.name)} <span class="muted">${(c.id === S.cur ? S.doc : c.doc).items.length} items</span></button></li>`).join("");
}
$("#comps").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) openComp(b.dataset.id); });
function openComp(id) {
  const c = S.comps.find((x) => x.id === id); if (!c) return; doPersistNow();
  S.cur = id; S.name = c.name; S.doc = clone(c.doc); S.sel = null; S.hist = new History(S.doc); renderAll(); persist();
}
function doPersistNow() { clearTimeout(pT); doPersist(); }
function newComp(name, doc) {
  doPersistNow(); const c = { id: uid(), name, doc }; S.comps.push(c); S.cur = c.id; S.name = name; S.doc = doc; S.sel = null; S.hist = new History(S.doc); renderAll(); persist(); return c;
}
$("#c-new").addEventListener("click", () => { newComp("Untitled " + (S.comps.length + 1), newDoc()); say("New composition."); });
$("#c-dup").addEventListener("click", () => { newComp(S.name + " copy", clone(S.doc)); say("Duplicated."); });
$("#c-del").addEventListener("click", () => {
  if (S.comps.length <= 1) { S.doc = newDoc(); S.name = "Untitled"; S.sel = null; S.hist = new History(S.doc); renderAll(); persist(); say("Cleared. You always keep one composition."); return; }
  const i = S.comps.findIndex((c) => c.id === S.cur); S.comps.splice(i, 1); const n = S.comps[Math.max(0, i - 1)]; S.cur = ""; openComp(n.id); say("Deleted.");
});
$("#name").addEventListener("input", (e) => { S.name = e.target.value.slice(0, 60) || "Untitled"; renderComps(); persist(); });

// ---------- toolbar ----------
$("#b-undo").addEventListener("click", undo); $("#b-redo").addEventListener("click", redo);
$("#b-snap").addEventListener("click", () => { S.snap = !S.snap; syncBar(); say(S.snap ? "Snap on." : "Snap off."); });
$("#b-grid").addEventListener("click", () => { S.grid = !S.grid; gridR.style.display = S.grid ? "" : "none"; syncBar(); });
function replaceDoc(doc, msg) { S.doc = doc; S.sel = null; renderAll(); commit(); if (msg) say(msg); }
$("#pop-start").innerHTML = STARTERS.map((s) => `<button type="button" data-st="${s.id}">${s.name}</button>`).join("");
$("#pop-start").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const s = STARTERS.find((x) => x.id === b.dataset.st); replaceDoc(s.make(), s.name + " loaded. Undo brings your last one back."); $("#m-start").open = false; });
const rules = initRules({ getDoc: () => S.doc, getName: () => S.name, replaceDoc, say, classic: () => surprise(S.doc) });
$("#b-surprise").addEventListener("click", () => rules.surprise());
$("#b-clear").addEventListener("click", () => { const d = newDoc(); d.w = S.doc.w; d.h = S.doc.h; d.bg = { ...S.doc.bg }; replaceDoc(d, "Cleared. Undo brings it back."); });
$("#b-share").addEventListener("click", async () => { doPersistNow(); await copyText(location.href); say("Link copied. It holds the whole composition, not your photos."); });
// menus: fixed popups so the scrolling toolbar cannot clip them
$$("details.menu").forEach((d) => d.addEventListener("toggle", () => {
  if (!d.open) return; $$("details.menu[open]").forEach((o) => o !== d && (o.open = false));
  const r = d.querySelector("summary").getBoundingClientRect(), p = d.querySelector(".pop");
  p.style.top = r.bottom + 4 + "px"; p.style.left = Math.max(8, Math.min(r.left, innerWidth - 220)) + "px";
}));
document.addEventListener("pointerdown", (e) => { if (!e.target.closest("details.menu")) $$("details.menu[open]").forEach((d) => (d.open = false)); });
$("#m-export .pop").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return; $("#m-export").open = false; doPersistNow();
  const base = "symbolang-" + (S.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "composition");
  try {
    if (b.dataset.ex === "svg") { download(base + ".svg", new Blob([await exportSvg(S.doc, S.photos)], { type: "image/svg+xml" })); say("SVG saved."); }
    else if (b.dataset.ex === "png") { download(base + "@2x.png", await exportPng(S.doc, S.photos, 2)); say("PNG saved (2x)."); }
    else if (b.dataset.ex === "copy-svg") { await copyText(await exportSvg(S.doc, S.photos)); say("SVG copied."); }
    else if (b.dataset.ex === "copy-html") { await copyText(await exportHtml(S.doc, S.photos)); say("HTML and CSS copied."); }
  } catch (err) { say("Export failed: " + err.message); }
});

// ---------- boot ----------
document.addEventListener("symbolang:accent", () => renderOverlay());
addEventListener("resize", renderOverlay);
function boot() {
  const st = loadStore();
  if (st) { S.comps = st.comps; S.cur = S.comps.some((c) => c.id === st.cur) ? st.cur : S.comps[0].id; }
  else { const c = { id: uid(), name: "Untitled", doc: STARTERS.find((s) => s.id === "banner").make() }; S.comps = [c]; S.cur = c.id; }
  let cc = curComp(); S.name = cc.name; S.doc = clone(cc.doc);
  const m = /^#c=([\w-]+)$/.exec(location.hash);
  if (m) {
    const sh = decodePayload(m[1]);
    if (sh && JSON.stringify(sh.doc) !== JSON.stringify(cleanDoc(S.doc))) {
      const c = { id: uid(), name: sh.name, doc: sh.doc }; S.comps.push(c); S.cur = c.id; S.name = c.name; S.doc = clone(c.doc);
    }
  }
  S.hist = new History(S.doc);
  // brand-new visitors: Escape back to an empty canvas with a clear
  renderAll(); persist();
  window.__play = { S, rules, exportSvg, exportPng, addItem, select, undo, redo };
}
boot();
