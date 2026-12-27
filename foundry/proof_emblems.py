#!/usr/bin/env python3
"""Proof sheet for the emblem glyphs -> archive/proof/emblems.html.

Calls the draw functions directly (no compiled font, no third-party deps) and
interpolates *points* between the MORF masters exactly the way varLib will, so
the sheet shows what the variable font actually renders — including any
collapse a naive parameter interpolation would hide.

The SVG is emitted with fill-rule="nonzero" ON PURPOSE. TrueType fills nonzero
and this build has no overlap-removal step, so a proof sheet drawn evenodd would
show crossing-contour designs working when the compiled font renders them as a
blob. Do not change it. As a second, independent check this also writes
archive/proof/nonzero.html, which embeds the *compiled* TTF and lets the
browser's own TrueType rasteriser draw each emblem.

    python foundry/proof_emblems.py       (or: make proof)
"""
import os
import sys

sys.dont_write_bytecode = True  # .gitignore has no __pycache__ rule
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_symbolang as B  # noqa: E402

STEPS = (100, 300, 500, 700, 900)
_ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(_ROOT, "archive", "proof", "emblems.html")
OUT_NZ = os.path.join(_ROOT, "archive", "proof", "nonzero.html")
TTF = os.path.join(_ROOT, "public", "fonts", "SymbolLang.ttf")

# Emblems promoted from the evenodd lab drawings. For these the INTENDED figure
# is the evenodd one, so "nonzero fill == evenodd fill" is exactly the contract
# and a mismatch is a bug. The other emblems were designed as nonzero unions
# (overlapping same-direction contours merging IS their look), so the same
# comparison is meaningless for them and they are reported for information only.
EVENODD_EQUIVALENT = {"emblem_interfere", "emblem_counterpoise", "emblem_knot",
                      "emblem_fracture", "emblem_torsion", "emblem_fork"}
NZ_STEPS = (100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900)


class ContourPen:
    """Minimal segment pen: collects closed polygons as point lists."""

    def __init__(self):
        self.contours = []
        self._c = None

    def moveTo(self, pt):
        self._c = [pt]

    def lineTo(self, pt):
        self._c.append(pt)

    def closePath(self):
        self.contours.append(self._c)
        self._c = None

    endPath = closePath


def masters(g):
    """{morf_pos: contours} for one glyph, at the mid wght master."""
    out = {}
    for m in B.POSITIONS:
        pen = ContourPen()
        g.draw(pen, **g.draw.grid[("mid", m)])
        out[m] = pen.contours
    return out


def signature(contours):
    return [len(c) for c in contours]


def check(g, shapes):
    """Point compatibility across the trio. Returns (ok, point_count)."""
    sigs = {m: signature(shapes[m]) for m in B.POSITIONS}
    ok = sigs["lo"] == sigs["mid"] == sigs["hi"]
    return ok, sum(sigs["mid"]), sigs


def lerp(a, b, t):
    return [[(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
             for p, q in zip(ca, cb)]
            for ca, cb in zip(a, b)]


def at_morf(shapes, v):
    if v <= 500:
        return lerp(shapes["lo"], shapes["mid"], (v - 100) / 400.0)
    return lerp(shapes["mid"], shapes["hi"], (v - 500) / 400.0)


def _ttf_contours(glyphset, name):
    pen = ContourPen()
    glyphset[name].draw(pen)
    return pen.contours


def _scan_fill(contours, rows=500):
    """Exact scanline walk: (evenodd area, area where nonzero disagrees).

    No winding normalisation - this reads the contour directions exactly as they
    are shipped, which is the whole point: normalising by nesting depth would
    erase the deliberate opposite winding that Interfere and Counterpoise use.
    """
    edges = [(c[i], c[(i + 1) % len(c)])
             for c in contours for i in range(len(c))]
    ys = [p[1] for c in contours for p in c]
    ylo, yhi = min(ys) - 1, max(ys) + 1
    dy = (yhi - ylo) / rows
    eo_area = dis_area = 0.0
    for k in range(rows):
        y = ylo + (k + 0.5) * dy
        xs = []
        for (px, py), (qx, qy) in edges:
            if py != qy and min(py, qy) <= y < max(py, qy):
                xs.append((px + (y - py) * (qx - px) / (qy - py),
                           1 if qy > py else -1))
        if not xs:
            continue
        xs.sort()
        w = par = 0
        for i in range(len(xs) - 1):
            w += xs[i][1]
            par ^= 1
            seg = xs[i + 1][0] - xs[i][0]
            if par == 1:
                eo_area += seg * dy
            if (w != 0) != (par == 1):
                dis_area += seg * dy
    return eo_area, dis_area


def check_nonzero(emblems):
    """Gate: every evenodd-derived emblem must fill identically under nonzero.

    TrueType fills nonzero and this build has no overlap-removal step, so a
    design ported straight from evenodd art can compile cleanly and still
    render as a blob. This is the check that catches it, on the COMPILED font.
    """
    if not os.path.exists(TTF):
        print("  (no compiled TTF - run `make fondue`, then `make proof` again)")
        return 0
    try:
        from fontTools.ttLib import TTFont
        from fontTools.varLib import instancer
    except ImportError:
        print("  (fontTools unavailable - skipping nonzero gate)")
        return 0

    names = [g.name for g in emblems if g.name in EVENODD_EQUIVALENT]
    worst = {n: 0.0 for n in names}
    for v in NZ_STEPS:
        inst = instancer.instantiateVariableFont(
            TTFont(TTF), {"MORF": v, "wght": 500}, inplace=False)
        gs = inst.getGlyphSet()
        for n in names:
            eo, dis = _scan_fill(_ttf_contours(gs, n))
            if eo:
                worst[n] = max(worst[n], dis / eo)
    bad = 0
    for n in names:
        ok = worst[n] <= 1e-6
        bad += 0 if ok else 1
        print(f"  {n:18} nonzero vs evenodd: {worst[n] * 100:7.4f}%  "
              f"{'MATCH' if ok else 'MISMATCH - would render wrong'}")
    return bad


def write_nonzero_sheet(emblems):
    """Second check: the COMPILED font, rasterised nonzero by the browser."""
    import base64
    if not os.path.exists(TTF):
        print("  (no compiled TTF yet - run `make fondue` for the nonzero sheet)")
        return
    with open(TTF, "rb") as f:
        b64 = base64.b64encode(f.read()).decode()
    rows = []
    for g in emblems:
        cells = "".join(
            f'<td><div class=c><span class=g style="font-variation-settings:'
            f"'MORF' {v}\">{g.char}</span></div><div class=cap>{v}</div></td>"
            for v in STEPS)
        small = "".join(
            f'<td><div class=c><span class=s style="font-variation-settings:'
            f"'MORF' {v}\">{g.char}</span></div><div class=cap>{v}@40</div></td>"
            for v in STEPS)
        rows.append(f"<h2>{g.name} &mdash; U+{ord(g.char):04X}</h2>"
                    f"<table><tr>{cells}</tr><tr>{small}</tr></table>")
    html = f"""<!doctype html><meta charset="utf-8"><title>nonzero check</title>
<style>
@font-face {{ font-family:SL; src:url(data:font/ttf;base64,{b64}) format("truetype"); }}
body {{ background:#111; color:#ccc; font:12px ui-monospace,monospace; padding:18px; }}
h1 {{ font-size:14px; }} h2 {{ font-size:12px; color:#8cf; margin:18px 0 4px; }}
.c {{ background:#000; border-radius:5px; padding:4px; display:inline-block; }}
.g {{ font-family:SL; font-size:88px; line-height:1.02; color:#fff; display:block; }}
.s {{ font-family:SL; font-size:38px; line-height:1.02; color:#fff; display:block; }}
.cap {{ color:#666; font-size:10px; text-align:center; }} td {{ padding:4px; }}
</style>
<h1>Compiled TTF &mdash; rasterised NONZERO by the browser's TrueType engine</h1>
{''.join(rows)}
"""
    with open(OUT_NZ, "w") as f:
        f.write(html)
    print(f"wrote {os.path.normpath(OUT_NZ)} (compiled-font nonzero check)")


def svg(contours):
    # font y-up -> svg y-down; glyph lives around (CX, CY) with r ~330
    d = []
    for c in contours:
        d.append("M " + " L ".join(f"{x:.1f} {700 - y:.1f}" for x, y in c) + " Z")
    return (f'<svg viewBox="150 20 700 700" xmlns="http://www.w3.org/2000/svg">'
            f'<path fill-rule="nonzero" d="{" ".join(d)}"/></svg>')


def main():
    emblems = [g for g in B.SYMBOL_REGISTRY if g.name.startswith("emblem_")]
    if not emblems:
        print("no emblem glyphs found", file=sys.stderr)
        return 1

    rows, failures = [], 0
    for g in emblems:
        shapes = masters(g)
        ok, npts, sigs = check(g, shapes)
        status = "OK" if ok else "INCOMPATIBLE"
        if not ok:
            failures += 1
            print(f"  {g.name:18} {status}  {sigs}", file=sys.stderr)
        else:
            print(f"  {g.name:18} {status}  {len(shapes['mid'])} contours, "
                  f"{npts} points/master")
        cells = "".join(f'<figure>{svg(at_morf(shapes, v))}'
                        f'<figcaption>MORF {v}</figcaption></figure>'
                        for v in STEPS)
        rows.append(f'<section><h2>{g.name} <small>&ldquo;{g.char}&rdquo; '
                    f'&middot; {g.hint} &middot; {npts} pts &middot; {status}'
                    f'</small></h2><div class="row">{cells}</div></section>')

    html = f"""<!doctype html><meta charset="utf-8">
<title>SymbolLang emblem proof</title>
<style>
  body {{ background:#111; color:#eee; font:14px/1.5 ui-monospace,monospace;
          margin:0; padding:32px; }}
  h1 {{ font-size:18px; letter-spacing:.1em; text-transform:uppercase; }}
  h2 {{ font-size:14px; font-weight:600; margin:32px 0 8px; }}
  h2 small {{ font-weight:400; color:#888; }}
  .row {{ display:grid; grid-template-columns:repeat(5,1fr); gap:12px; }}
  figure {{ margin:0; background:#1b1b1b; border-radius:6px; padding:8px; }}
  svg {{ width:100%; display:block; fill:#f5f5f5; }}
  figcaption {{ text-align:center; color:#777; font-size:11px; padding-top:6px; }}
</style>
<h1>Emblem proof &mdash; point-interpolated across MORF</h1>
{''.join(rows)}
"""
    os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
    with open(OUT, "w") as f:
        f.write(html)
    print(f"wrote {os.path.normpath(OUT)}")
    write_nonzero_sheet(emblems)
    print("nonzero gate (compiled font, "
          f"{len(NZ_STEPS)} MORF samples):")
    failures += check_nonzero(emblems)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
