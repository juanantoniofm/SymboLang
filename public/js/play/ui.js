// The rule-driven "Surprise me" bar, the Why panel and the contact sheet. Talks to the composer through a small hook object.
import { generate } from "./gen.js";
import { measure } from "./measure.js";
import { checkRule, validateLibrary } from "./rules.js";
import { resolveColors, docSvg, esc } from "./render.js";
import { SAMPLES, PREFS_KEY as PKEY } from "./model.js";

const $ = (s, r = document) => r.querySelector(s);
const load = () => { try { return JSON.parse(localStorage.getItem(PKEY) || "{}") || {}; } catch { return {}; } };
const fmt = (v) => (v === null || v === undefined ? "–" : !Number.isFinite(v) ? (v > 0 ? "∞" : "-∞") : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2));
const want = (r) => (Number.isFinite(r.lo) && Number.isFinite(r.hi) ? `${fmt(r.lo)} to ${fmt(r.hi)}` : Number.isFinite(r.lo) ? `≥ ${fmt(r.lo)}` : Number.isFinite(r.hi) ? `≤ ${fmt(r.hi)}` : "");

export function initRules(hook) {
  const prefs = { ruleset: "poster", k: "", avoid: 0, lock: false, pins: [], bans: [], ...load() };
  const save = () => { try { localStorage.setItem(PKEY, JSON.stringify(prefs)); } catch {} };
  let lib = null, last = null, busy = null;
  const ready = fetch("js/play/rules.json").then((r) => r.json()).then((j) => {
    const errs = validateLibrary(j); if (errs.length) { console.error("rules.json:", errs); hook.say("rules.json has errors: " + errs[0]); }
    lib = j; build(); return j;
  });

  // ---- controls ----
  const set = $("#r-set"), kIn = $("#r-k"), avoid = $("#r-avoid"), seedIn = $("#r-seed"), lock = $("#r-lock"), chips = $("#r-chips");
  function build() {
    set.innerHTML = lib.rulesets.map((s) => `<option value="${s.id}" title="${esc(s.desc)}">${esc(s.name)}</option>`).join("") + `<option value="_classic">Classic (no rules)</option>`;
    if (!lib.rulesets.some((s) => s.id === prefs.ruleset) && prefs.ruleset !== "_classic") prefs.ruleset = lib.rulesets[0].id;
    set.value = prefs.ruleset; kIn.value = prefs.k; avoid.value = prefs.avoid; $("#r-avoid-o").textContent = prefs.avoid + "%"; lock.checked = !!prefs.lock;
    renderChips();
  }
  const cur = () => (prefs.ruleset === "_classic" ? null : lib.rulesets.find((s) => s.id === prefs.ruleset));
  function renderChips() {
    const rs = cur(), inSet = new Set([...(rs?.rules || []), ...(rs?.base || [])]);
    chips.innerHTML = lib.rules.map((r) => {
      const st = prefs.pins.includes(r.id) ? "pin" : prefs.bans.includes(r.id) ? "ban" : "auto", base = rs?.base.includes(r.id);
      return `<button type="button" class="chip ${st}${inSet.has(r.id) ? "" : " off"}${base ? " base" : ""}" data-r="${r.id}" aria-pressed="${st !== "auto"}" title="${esc(r.meaning)}${base ? " (base rule of this ruleset)" : inSet.has(r.id) ? "" : " (not in this ruleset: pinning it adds it)"}">${st === "pin" ? "● " : st === "ban" ? "✕ " : ""}${esc(r.name)}</button>`;
    }).join("");
  }
  chips.addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; cycle(b.dataset.r); });
  function cycle(id) {
    const pin = prefs.pins.includes(id), ban = prefs.bans.includes(id);
    prefs.pins = prefs.pins.filter((x) => x !== id); prefs.bans = prefs.bans.filter((x) => x !== id);
    if (!pin && !ban) prefs.pins.push(id); else if (pin) prefs.bans.push(id);
    save(); renderChips(); renderWhy();
  }
  set.addEventListener("change", () => { prefs.ruleset = set.value; save(); renderChips(); });
  kIn.addEventListener("change", () => { prefs.k = kIn.value ? Math.max(1, Math.min(8, +kIn.value | 0)) : ""; kIn.value = prefs.k; save(); });
  avoid.addEventListener("input", () => { prefs.avoid = +avoid.value; $("#r-avoid-o").textContent = avoid.value + "%"; save(); });
  lock.addEventListener("change", () => { prefs.lock = lock.checked; save(); });
  $("#r-go").addEventListener("click", () => surprise());

  // ---- generation ----
  const palette = () => resolveColors();
  function opts(seed, over = {}) {
    const d = hook.getDoc(), o = { ruleset: prefs.ruleset, seed, size: { w: d.w, h: d.h }, palette: palette(), pins: prefs.pins, bans: prefs.bans, avoid: prefs.avoid / 100 };
    if (prefs.k) o.k = prefs.k;
    // a pinned rule that the ruleset does not list is still allowed: it joins the pool
    const rs = cur(); if (rs) { const extra = prefs.pins.filter((id) => !rs.rules.includes(id) && !rs.base.includes(id)); if (extra.length) o.rules = [...rs.rules, ...extra]; }
    return Object.assign(o, over);
  }
  const newSeed = () => Math.floor(Math.random() * 1e9);
  // generating blocks the page for a second or two: show it first, then work
  let working = false;
  const paint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
  async function surprise() {
    if (working) return;
    const btns = [$("#b-surprise"), $("#r-go")].filter(Boolean), labels = btns.map((b) => b.textContent);
    working = true; document.body.classList.add("busy"); document.body.setAttribute("aria-busy", "true");
    btns.forEach((b) => { b.disabled = true; b.textContent = "Working…"; });
    try { await paint(); await run(); }
    finally {
      working = false; document.body.classList.remove("busy"); document.body.removeAttribute("aria-busy");
      btns.forEach((b, i) => { b.disabled = false; b.textContent = labels[i]; });
    }
  }
  async function run() {
    await ready;
    if (prefs.ruleset === "_classic") { const doc = hook.classic(); hook.replaceDoc(doc, "Classic Surprise. Measured, not rule-driven."); last = { doc, ruleset: "_classic", seed: null, followed: [], base: [], avoided: [], report: reportFor(doc, []) }; renderWhy(); return; }
    const t0 = performance.now();
    let seed = lock.checked && /^\d+$/.test(seedIn.value) ? +seedIn.value : newSeed(); seedIn.value = String(seed);
    const r = generate(lib, opts(seed)); last = r;
    hook.replaceDoc(r.doc, `${r.followed.length} rules, seed ${seed}, ${Math.round(performance.now() - t0)} ms. Undo goes back.`);
    renderWhy();
  }
  function reportFor(doc, followed) {
    const M = measure(doc, palette());
    return lib.rules.map((r) => ({ ...checkRule(r, M), name: r.name, status: followed.includes(r.id) ? "followed" : "free" }));
  }

  // ---- why panel ----
  const whyBody = $("#why-body"), whySum = $("#why-sum"), why = $("#why"), rbar = $("#rbar"), rulesB = $("#b-rules");
  // both stay shut until asked for, and remember it
  why.open = !!prefs.whyOpen; why.addEventListener("toggle", () => { prefs.whyOpen = why.open; save(); });
  const showRules = (on) => { rbar.hidden = !on; rulesB.setAttribute("aria-expanded", String(on)); };
  showRules(!!prefs.rulesOpen); rulesB.addEventListener("click", () => { prefs.rulesOpen = rbar.hidden; showRules(prefs.rulesOpen); save(); });
  const by = () => Object.fromEntries(lib.rules.map((r) => [r.id, r]));
  const STAT = { base: "base", followed: "followed", avoided: "skipped on purpose", free: "not chosen" };
  function row(x, R) {
    const state = x.state === "na" ? "n/a" : x.state === "error" ? "error" : null, pct = Math.round((x.sat || 0) * 100), pinned = prefs.pins.includes(x.id), banned = prefs.bans.includes(x.id);
    const p = x.params && Object.keys(x.params).length ? Object.entries(x.params).map(([k, v]) => `${k} ${typeof v === "number" ? +v.toFixed(2) : v}`).join(", ") : "";
    return `<li class="wr ${x.status} ${x.sat >= 0.95 ? "ok" : x.sat >= 0.5 ? "mid" : "bad"}" data-r="${x.id}">
      <div class="wt"><b>${esc(x.name)}</b> <span class="tag">${STAT[x.status]}</span>${x.unmet ? `<span class="tag unmet" title="You pinned this rule. After many tries no candidate met it.">could not satisfy</span>` : ""}</div>
      <div class="wv">${state ? `<i>${state}: no layer matches</i>` : `measured <b>${fmt(x.value)}</b> want ${want(x)} <span class="bar"><i style="width:${pct}%"></i></span>`}</div>
      <div class="wm">${esc(R[x.id]?.meaning || "")}</div>
      ${p ? `<div class="wp">${esc(p)}</div>` : ""}
      <div class="wb"><button type="button" class="mini" data-keep="${x.id}" aria-pressed="${pinned}">${pinned ? "kept" : "keep rule"}</button><button type="button" class="mini" data-drop="${x.id}" aria-pressed="${banned}">${banned ? "dropped" : "drop rule"}</button></div>
    </li>`;
  }
  function renderWhy() {
    if (!lib) return;
    if (!last) { whyBody.innerHTML = `<p class="hint">Press Surprise me. The rules it followed, and what they measure, show here.</p>`; whySum.textContent = "not run yet"; return; }
    const R = by(), rep = last.report, grp = (s) => rep.filter((x) => s.includes(x.status));
    const inPlay = grp(["followed", "avoided"]), base = grp(["base"]), free = grp(["free"]);
    const met = rep.filter((x) => (x.status === "followed" || x.status === "base") && x.sat >= 0.95).length, n = rep.filter((x) => x.status === "followed" || x.status === "base").length;
    whySum.textContent = last.seed != null ? `${met} of ${n} met${last.unsatisfied?.length ? ` · ${last.unsatisfied.length} kept not satisfied` : ""}` : "none (classic)";
    const chosen = free.filter((x) => x.state === "ok" && x.sat >= 0.95);
    whyBody.innerHTML = `${last.seed != null ? `<p class="hint">Seed ${last.seed}</p>` : ""}${inPlay.length ? `<h3>Chosen rules</h3><ul class="wl">${inPlay.map((x) => row(x, R)).join("")}</ul>` : ""}
      ${base.length ? `<details><summary>Base rules (${base.filter((x) => x.sat >= 0.95).length}/${base.length} met)</summary><ul class="wl">${base.map((x) => row(x, R)).join("")}</ul></details>` : ""}
      <details ${last.ruleset === "_classic" ? "open" : ""}><summary>Other rules measured here${chosen.length ? ` (${chosen.length} met by accident)` : ""}</summary><ul class="wl">${free.map((x) => row(x, R)).join("")}</ul></details>
      <p class="hint">Keep: always follow this rule. Drop: never follow it. Rules not chosen are still measured, so you can see what the composition does by accident. Edits to layers re-measure live.</p>`;
  }
  whyBody.addEventListener("click", (e) => {
    const k = e.target.closest("[data-keep]"), d = e.target.closest("[data-drop]"); if (!k && !d) return;
    const id = (k || d).dataset[k ? "keep" : "drop"], pin = prefs.pins.includes(id), ban = prefs.bans.includes(id);
    prefs.pins = prefs.pins.filter((x) => x !== id); prefs.bans = prefs.bans.filter((x) => x !== id);
    if (k && !pin) prefs.pins.push(id); if (d && !ban) prefs.bans.push(id);
    save(); renderChips(); renderWhy();
  });

  // live: re-measure after layer edits (the canvas group changes), same params as when it was generated
  let t = null;
  const itemsG = document.getElementById("items");
  if (itemsG) new MutationObserver(() => { clearTimeout(t); t = setTimeout(remeasure, 500); }).observe(itemsG, { childList: true, subtree: true, attributes: true, attributeFilter: ["transform", "style", "mask"] });
  function remeasure() {
    if (!lib || !last) return; const R = by(), M = measure(hook.getDoc(), palette());
    last.report = last.report.map((x) => { const rule = R[x.id], c = checkRule(rule, M, x.params); return { ...x, ...c, name: x.name, status: x.status, params: x.params }; });
    renderWhy();
  }

  // ---- contact sheet: twelve candidates, click one to load it ----
  const dlg = $("#r-dlg"), grid = $("#r-sheet-grid");
  $("#r-sheet").addEventListener("click", async () => {
    await ready; const n = 12, res = palette(), base = newSeed(); grid.innerHTML = ""; $("#r-dlg-t").textContent = "Contact sheet: " + (cur()?.name || "Classic"); $("#r-dlg-s").textContent = "click one to load it"; dlg.showModal();
    const items = [];
    for (let i = 0; i < n; i++) {
      $("#r-dlg-s").textContent = `making ${i + 1} of ${n}…`;
      await paint();
      const seed = base + i, r = prefs.ruleset === "_classic" ? { doc: hook.classic(), seed: null, followed: [], base: [], avoided: [], report: reportFor(hook.classic(), []), score: 0 } : generate(lib, opts(seed, { candidates: 12 }));
      const cell = document.createElement("button"); cell.type = "button"; cell.className = "cell";
      cell.innerHTML = `<div class="th">${docSvg(r.doc, { res, fontUrl: "", photoHref: (ref) => SAMPLES[ref]?.src || "" })}</div><span>${r.seed ?? "classic"} · ${r.followed.filter((id) => !r.base.includes(id)).map((id) => by()[id].name).join(", ") || "base only"}</span>`;
      cell.addEventListener("click", () => { last = r; if (r.seed != null) seedIn.value = String(r.seed); hook.replaceDoc(r.doc, "Loaded from the sheet."); renderWhy(); dlg.close(); });
      grid.append(cell); items.push(r);
    }
    $("#r-dlg-s").textContent = "click one to load it";
  });
  $("#r-dlg-x").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  return { surprise, ready, get lib() { return lib; }, get last() { return last; }, prefs, generateWith: (o) => generate(lib, opts(o.seed ?? newSeed(), o)), setPrefs: (o) => { Object.assign(prefs, o); save(); build(); } };
}
