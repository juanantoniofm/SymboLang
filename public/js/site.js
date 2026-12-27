// Plain module import. Only file:// needs the Blob workaround (browsers block module imports there).
let geo;
try { geo = await import("./symbolang-geo.js"); }
catch {
  const src = await (await fetch(new URL("./symbolang-geo.js", import.meta.url))).text();
  geo = await import(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
}
const { pieces, toD } = geo;

const NS = "http://www.w3.org/2000/svg";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const g = { p: 0.5, f: 0.5 };
const axis = (v) => Math.round(100 + (v / 100) * 800);

const path = (polys) => {
  const e = document.createElementNS(NS, "path");
  e.setAttribute("fill", "currentColor");
  e.setAttribute("fill-rule", "nonzero");
  e.setAttribute("d", toD(polys));
  return e;
};

function mount(host, label, vb, children) {
  host.replaceChildren();
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", vb);
  s.setAttribute("role", "img");
  s.setAttribute("aria-label", label);
  children.forEach((c) => s.append(c));
  host.append(s);
}

// Every [data-piece] host draws one piece. data-live="global" follows the two sliders.
const hosts = [...document.querySelectorAll("[data-piece]")];
function drawHost(h, p, f) {
  const id = h.dataset.piece;
  const wide = h.dataset.wide !== undefined;
  const vb = h.dataset.vb || (wide ? "-200 -130 400 260"  : "-100 -100 200 200");
  mount(h, h.dataset.label || id, vb, [path(pieces[id](p, f))]);
}
function drawLive() {
  hosts.filter((h) => h.dataset.live === "global").forEach((h) => drawHost(h, g.p, g.f));
}
hosts.filter((h) => h.dataset.live !== "global").forEach((h) => drawHost(h, +(h.dataset.p ?? 0.5), +(h.dataset.f ?? 0.5)));

// chapter markers: six Seals, chapter k lights 2k of the 12 circles
const chapters = document.getElementById("chapters");
if (chapters) {
  for (let k = 1; k <= 6; k++) {
    const li = document.createElement("li");
    const h = document.createElement("div");
    mount(h, "Chapter " + k + " of 6", "-100 -100 200 200", [path(pieces.seal(k / 6, 0.2))]);
    const n = document.createElement("span"); n.textContent = k;
    li.append(h, n); chapters.append(li);
  }
}

// emblems: twelve real font characters, one Form slider moves all (MORF axis)
const EMB = "òóôöǒœõøōŏőơ";
const emblems = document.getElementById("emblems");
if (emblems) {
  [...EMB].forEach((ch) => {
    const d = document.createElement("div");
    d.className = "emb sym"; d.textContent = ch; d.setAttribute("role", "listitem");
    d.setAttribute("aria-label", "Emblem " + ch);
    emblems.append(d);
  });
  const ef = document.getElementById("emb-form"), eo = document.getElementById("emb-form-out");
  const setEmb = () => { emblems.style.setProperty("--morf", axis(ef.value)); eo.textContent = axis(ef.value); };
  ef.addEventListener("input", setEmb); setEmb();
}

// sliders
const outP = document.getElementById("out-phase"), outF = document.getElementById("out-form");
const sP = document.getElementById("phase"), sF = document.getElementById("form");
function syncSliders() {
  if (!sP) return;
  sP.value = Math.round(g.p * 100); sF.value = Math.round(g.f * 100);
  outP.textContent = axis(sP.value); outF.textContent = axis(sF.value);
}
[sP, sF].forEach((s) => s && s.addEventListener("input", () => {
  g.p = sP.value / 100; g.f = sF.value / 100; heroDrive = false;
  syncSliders(); drawLive(); drawHero();
}));

// hero: pointer steers Phase (x) and Form (y); idle it breathes unless motion is reduced
const hero = document.getElementById("hero-mark");
const hp = document.getElementById("hero-phase"), hpOut = document.getElementById("hero-phase-out");
let heroDrive = !reduced, hv = { p: 0.55, f: 0.5 };
function drawHero() { drawHost(hero, hv.p, hv.f); hp.value = Math.round(hv.p * 100); hpOut.textContent = axis(hv.p * 100); }
hp.addEventListener("input", () => { heroDrive = false; hv.p = hp.value / 100; drawHero(); });
hero.addEventListener("pointermove", (e) => {
  const r = hero.getBoundingClientRect();
  heroDrive = false;
  hv.p = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  hv.f = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
  drawHero();
});
drawHero(); syncSliders(); drawLive();
let t0 = performance.now(), raf = 0;
function tick(t) {
  if (heroDrive) {
    const s = (t - t0) / 1000;
    hv.p = 0.5 + 0.45 * Math.sin(s * 0.5);
    hv.f = 0.5 + 0.3 * Math.sin(s * 0.31 + 1);
    drawHero();
  }
  raf = requestAnimationFrame(tick);
}
if (!reduced) raf = requestAnimationFrame(tick);
document.addEventListener("visibilitychange", () => { cancelAnimationFrame(raf); if (!document.hidden && !reduced) raf = requestAnimationFrame(tick); });
