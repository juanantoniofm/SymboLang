/*
 * <sym-mark>: a soft watermark or background made of one SymboLang piece.
 * No dependencies. One plain module script:
 *
 *   <script type="module" src="js/sym-mark.js"></script>
 *   <section style="position:relative; isolation:isolate">
 *     <sym-mark piece="petals" phase="0.5" form="0.5" bind="scroll"
 *               opacity="0.1" size="640px" tone="accent"></sym-mark>
 *     ...content...
 *   </section>
 *
 * Attributes (all optional, all live: change one and the mark redraws)
 *   piece      id from the "pieces" object of symbolang-geo.js: tether elbow seal notch
 *              budA budB fold chain chainR petals kaleido rings flake drift tessera
 *              cubes scales truchet waves currents.            default: flake
 *   phase      base Phase, 0..1.                               default: 0.5
 *   form       base Form, 0..1.                                default: 0.5
 *   bind       scroll | pointer | none.                        default: none
 *                scroll:  Phase follows how far the element has travelled through the
 *                         viewport. The sweep happens in the middle 60 percent of the
 *                         trip, so the mark moves while you can see it. Flat at the edges.
 *                pointer: Phase follows pointer x, Form follows pointer y.
 *   bind-form  scroll | pointer | none. Drives Form the same way. default: none
 *   range      how far a binding moves the value around its base, 0..1.   default: 0.8
 *   loop       boolean. Breathes slowly on top of everything else.
 *   opacity    0..1.                                           default: 0.1
 *   size       any CSS length, sets the width.                 default: 480px
 *   tone       accent | text | #hex.                           default: accent
 *                accent = var(--accent, #e6c84f), text = currentColor
 *
 * Layout: the host is absolutely positioned, centred on its parent, behind the content
 * (z-index -1), pointer-events none, aria-hidden. Give the parent position:relative and
 * isolation:isolate. To move a mark, override top/left/right/bottom/transform in CSS:
 * the defaults have zero specificity.
 * prefers-reduced-motion: no scroll, pointer or loop motion. Static at the base values.
 * Cost: one shared rAF loop, redraws only marks on screen, only when their value changed.
 */
import { pieces, toD } from "./symbolang-geo.js";

const NS = "http://www.w3.org/2000/svg";
const PATTERNS = new Set(["tessera", "cubes", "scales", "truchet", "waves", "currents"]);
const BINDS = new Set(["scroll", "pointer", "none"]);

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };

// Sweep that happens in the middle 60 percent of the trip (0.2..0.8), flat outside.
const sweep = (t) => smooth(0.2, 0.8, t);

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const pointer = { x: 0.5, y: 0.5 };

const css = document.createElement("style");
css.textContent = `
:where(sym-mark) {
  display: block; position: absolute; left: 50%; top: 50%;
  transform: translate(-50%, -50%);
  width: var(--sym-size, 480px); max-width: none;
  z-index: -1; pointer-events: none; contain: layout paint style;
}
:where(sym-mark) > svg { display: block; width: 100%; height: auto; overflow: visible; }
`;
document.head.prepend(css);

const live = new Set();      // marks whose host is near the viewport
const all = new Set();
let queued = false, looping = 0;

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(frame);
}

function frame(now) {
  queued = false;
  const vh = innerHeight;
  for (const m of live) m.tick(now, vh);
  if (looping > 0 && !reduced.matches) schedule();
}

const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const m = e.target;
    if (e.isIntersecting) { live.add(m); m.dirty = true; }
    else live.delete(m);
  }
  schedule();
}, { rootMargin: "120px 0px" });

addEventListener("scroll", schedule, { passive: true });
addEventListener("resize", () => { for (const m of all) m.dirty = true; schedule(); }, { passive: true });
addEventListener("pointermove", (e) => {
  pointer.x = e.clientX / innerWidth;
  pointer.y = e.clientY / innerHeight;
  for (const m of live) if (m.usesPointer) m.dirty = true;
  schedule();
}, { passive: true });
reduced.addEventListener("change", () => { for (const m of all) m.dirty = true; schedule(); });

class SymMark extends HTMLElement {
  static observedAttributes = ["piece", "phase", "form", "bind", "bind-form", "range", "loop", "opacity", "size", "tone"];

  constructor() {
    super();
    this.dirty = true;
    this.lastKey = "";
    this.svg = null;
    this.path = null;
    this.vb = "";
  }

  connectedCallback() {
    this.setAttribute("aria-hidden", "true");
    if (!this.svg) {
      this.svg = document.createElementNS(NS, "svg");
      this.svg.setAttribute("aria-hidden", "true");
      this.svg.setAttribute("focusable", "false");
      this.path = document.createElementNS(NS, "path");
      this.path.setAttribute("fill", "currentColor");
      this.path.setAttribute("fill-rule", "nonzero");
      this.svg.append(this.path);
      this.append(this.svg);
    }
    this.applyStatic();
    all.add(this);
    io.observe(this);
    this.syncLoop();
  }

  disconnectedCallback() {
    all.delete(this);
    live.delete(this);
    io.unobserve(this);
    if (this.looping) { this.looping = false; looping--; }
  }

  attributeChangedCallback() {
    if (!this.isConnected || !this.svg) return; // upgrade: connectedCallback does the first pass
    this.applyStatic();
    this.syncLoop();
    this.dirty = true;
    schedule();
  }

  get usesPointer() {
    return this.getAttribute("bind") === "pointer" || this.getAttribute("bind-form") === "pointer";
  }

  syncLoop() {
    const want = this.hasAttribute("loop");
    if (want && !this.looping) { this.looping = true; looping++; }
    if (!want && this.looping) { this.looping = false; looping--; }
  }

  applyStatic() {
    const tone = (this.getAttribute("tone") || "accent").trim();
    this.style.color = tone === "accent" ? "var(--accent, #e6c84f)"
      : tone === "text" ? "currentColor"
      : tone;
    if (tone === "text") this.style.removeProperty("color");
    const size = this.getAttribute("size");
    if (size) this.style.setProperty("--sym-size", size); else this.style.removeProperty("--sym-size");
    this.svg.style.opacity = String(clamp(num(this.getAttribute("opacity"), 0.1)));
    const id = this.getAttribute("piece") || "flake";
    const vb = PATTERNS.has(id) ? "-200 -130 400 260" : "-100 -100 200 200";
    if (vb !== this.vb) { this.vb = vb; this.svg.setAttribute("viewBox", vb); this.lastKey = ""; }
  }

  value(kind, base, now, vh) {
    const bindAttr = kind === "p" ? "bind" : "bind-form";
    let bind = this.getAttribute(bindAttr) || (kind === "p" ? "none" : "none");
    if (!BINDS.has(bind)) bind = "none";
    const range = clamp(num(this.getAttribute("range"), 0.8));
    let v = base;
    if (!reduced.matches) {
      if (bind === "scroll") {
        const r = this.rect || (this.rect = this.getBoundingClientRect());
        const t = clamp((vh - r.top) / (vh + r.height));
        v += (sweep(t) - 0.5) * range;
      } else if (bind === "pointer") {
        v += ((kind === "p" ? pointer.x : pointer.y) - 0.5) * range;
      }
      if (this.hasAttribute("loop")) {
        v += 0.1 * Math.sin(now / (kind === "p" ? 2600 : 3700));
      }
    }
    return clamp(v);
  }

  tick(now, vh) {
    // The scroll bind needs the live rect; the loop and pointer binds only need a redraw.
    this.rect = this.getBoundingClientRect();
    const fn = pieces[this.getAttribute("piece") || "flake"];
    if (!fn) return;
    const p = this.value("p", clamp(num(this.getAttribute("phase"), 0.5)), now, vh);
    const f = this.value("f", clamp(num(this.getAttribute("form"), 0.5)), now, vh);
    // Quantise: no redraw when nothing visible changed.
    const key = `${this.getAttribute("piece") || "flake"}|${Math.round(p * 400)}|${Math.round(f * 400)}`;
    if (key === this.lastKey && !this.dirty) return;
    this.lastKey = key;
    this.dirty = false;
    this.path.setAttribute("d", toD(fn(p, f)));
  }
}

if (!customElements.get("sym-mark")) customElements.define("sym-mark", SymMark);
export { SymMark };
