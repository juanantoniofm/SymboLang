/* theme.js: the one colour system for every page.
 * Sets --accent, --accent-2 and --on-accent on :root, remembers the choice in
 * localStorage "symbolang.accent" (a hex), and mounts a small picker (swatches
 * plus a colour input) into [data-theme-slot], else the header nav, else the header.
 * Include in <head> (runs at once, no flash):  <script src="js/theme.js"></script>
 * Pages must colour accents with var(--accent); never a literal colour.
 */
(function () {
  "use strict";
  var KEY = "symbolang.accent";
  var DEFAULT = "#e6c84f";
  // From contract/palette.json: one accent per project, with the project name as label.
  var SWATCHES = [
    ["SymboLang", "#e6c84f"], ["Hermes", "#8fb8f0"], ["Farmine", "#ff9a5c"],
    ["Off the grid", "#b3a6e0"], ["Ear trainer", "#e8604a"], ["Claubase", "#4ecdc0"],
    ["Fumisland", "#5fbf4a"], ["Yoga", "#d98b66"], ["Books", "#9dbb9f"], ["LCARS", "#ff9c1a"]
  ];
  var root = document.documentElement;

  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hex(a) { return "#" + a.map(function (v) { return Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0"); }).join(""); }
  function lum(h) {
    var c = rgb(h).map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function hsl(h) { // hex -> [h,s,l]
    var c = rgb(h).map(function (v) { return v / 255; }), mx = Math.max.apply(0, c), mn = Math.min.apply(0, c), l = (mx + mn) / 2, d = mx - mn, s = 0, hh = 0;
    if (d) {
      s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      hh = mx === c[0] ? (c[1] - c[2]) / d + (c[1] < c[2] ? 6 : 0) : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
      hh *= 60;
    }
    return [hh, s, l];
  }
  function fromHsl(h, s, l) {
    var a = s * Math.min(l, 1 - l), f = function (n) { var k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1))); };
    return hex([f(0) * 255, f(8) * 255, f(4) * 255]);
  }
  function valid(h) { return typeof h === "string" && /^#[0-9a-f]{6}$/i.test(h); }

  function apply(h) {
    if (!valid(h)) h = DEFAULT;
    h = h.toLowerCase();
    var p = hsl(h);
    // text on accent: dark ground or white, whichever has the better contrast
    var on = (lum(h) + 0.05) / (lum("#12151a") + 0.05) >= 1.05 / (lum(h) + 0.05) ? "#12151a" : "#ffffff";
    // second accent: hue turned 150 degrees, same lightness band
    var a2 = fromHsl((p[0] + 150) % 360, Math.min(0.75, Math.max(0.45, p[1])), Math.min(0.72, Math.max(0.55, p[2])));
    root.style.setProperty("--accent", h);
    root.style.setProperty("--accent-2", a2);
    root.style.setProperty("--on-accent", on);
    root.dataset.accent = h;
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", h);
    return h;
  }
  function load() { try { var v = localStorage.getItem(KEY); return valid(v) ? v : DEFAULT; } catch (e) { return DEFAULT; } }
  function save(h) { try { localStorage.setItem(KEY, h); } catch (e) {} }

  var current = apply(load());

  function set(h, persist) {
    current = apply(h);
    if (persist !== false) save(current);
    sync();
    document.dispatchEvent(new CustomEvent("symbolang:accent", { detail: { accent: current } }));
  }
  var box, pick;
  function sync() {
    if (!box) return;
    box.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.c === current)); });
    if (pick) pick.value = current;
  }

  var CSS = ".sl-theme{display:inline-flex;align-items:center;gap:.3rem;flex-wrap:wrap}" +
    ".sl-theme button{width:1.15rem;height:1.15rem;padding:0;border-radius:50%;border:2px solid transparent;background:var(--c);cursor:pointer;box-shadow:0 0 0 1px rgba(255,255,255,.18)}" +
    ".sl-theme button[aria-pressed=true]{border-color:var(--text,#e9ecef);box-shadow:0 0 0 1px var(--ground,#12151a)}" +
    ".sl-theme button:focus-visible,.sl-theme input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}" +
    ".sl-theme input[type=color]{width:1.5rem;height:1.5rem;padding:0;border:1px solid rgba(255,255,255,.3);border-radius:50%;background:none;cursor:pointer;overflow:hidden}" +
    ".sl-theme input[type=color]::-webkit-color-swatch-wrapper{padding:0}.sl-theme input[type=color]::-webkit-color-swatch{border:0;border-radius:50%}" +
    ".sl-theme .sl-pick{font:600 .7rem/1 ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#a9b1ba);margin-left:.15rem}" +
    "@media(max-width:560px){.sl-theme .sl-more{display:none}}";

  function mount() {
    var slot = document.querySelector("[data-theme-slot]") || document.querySelector("header nav") || document.querySelector("header");
    if (!slot || document.querySelector(".sl-theme")) return;
    var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    box = document.createElement("div");
    box.className = "sl-theme"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "Accent colour");
    SWATCHES.forEach(function (s, i) {
      var b = document.createElement("button");
      b.type = "button"; b.dataset.c = s[1]; b.style.setProperty("--c", s[1]);
      b.setAttribute("aria-label", "Accent " + s[0]); b.title = s[0];
      if (i >= 5) b.className = "sl-more";
      b.addEventListener("click", function () { set(s[1]); });
      box.appendChild(b);
    });
    pick = document.createElement("input");
    pick.type = "color"; pick.value = current; pick.title = "Pick any colour"; pick.setAttribute("aria-label", "Pick any accent colour");
    pick.addEventListener("input", function () { set(pick.value); });
    box.appendChild(pick);
    slot.appendChild(box);
    sync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();

  window.SymboTheme = { set: set, get: function () { return current; }, swatches: SWATCHES };
})();
