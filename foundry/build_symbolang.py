#!/usr/bin/env python3
"""
SymbolLang 0.6 — 2-axis parametric symbol language, 24 glyphs.

Builds a variable TTF with 9 masters on a 3x3 grid over:
  wght (tag `wght`, axis label "Phase")  100..900 default 500
  MORF (tag `MORF`, axis label "Form")   100..900 default 500

Primitives (15) — mapped to ASCII letters, both axes live
  N S E W   triangles (directional)     wght: squat -> equilateral -> spike
  H         hex (node)                  wght: stroke thickness
                                        MORF: nested-ring vortex -> single hex
  D         dots (stream)               wght: fine -> bold dots | MORF: discrete -> stream (spacing)
  C         chevron (throughput)        wght: thin -> thick
                                        MORF: flat -> sharp forwardness
  A         arc (bridge)                wght: flat pipe -> full bridge rise
                                        MORF: uniform thickness -> bulged middle
  Q         quad (container)            wght: skew left -> upright -> skew right
                                        MORF: sharp corners -> rounded corners
  G         grid (lattice)              MORF: sparse -> dense dots
  M         metrics/stack (bars)        wght: flat -> tall (histogram)
                                        MORF: aligned bottoms -> audio-wave bottoms
  R         relay (converging)          wght: wide gap -> converged tips
                                        MORF: blunt -> sharp arrow heads
  B         bowtie (valve)              wght: pinched -> open height
                                        MORF: closed apex -> valve gap
  P         pulse (rings)               wght: fill | MORF: size distribution
  L         lens (ellipse rings)        wght: fill | MORF: horizontal stretch

Emblems (9) — radial arrangements, MORF-ONLY trios (wght is ignored, see no_wght)
  o-grave   emblem_bars         MORF: swirl -> radial spokes -> crossed star
  o-acute   emblem_blades       MORF: chain -> pinwheel -> open blades
  o-circum  emblem_rosette      MORF: dense overlap -> lens slivers -> loose ring
  o-diaeres emblem_corona       MORF: fine rays -> dashed rings -> inner sunburst
  o-caron   emblem_halftone     MORF: dense core -> even -> dense rim
  oe-lig    emblem_rays         MORF: long rays + solid hub -> short rays + hollow hub
  o-tilde   emblem_interfere    MORF: beat lozenges -> rhomboid lattice
  o-stroke  emblem_knot         MORF: three separate loops -> interlaced braid
  o-macron  emblem_counterpoise MORF: rising dominant -> woven parity -> falling dominant

Emblem element counts are CONSTANT across each trio, so the three MORF masters
stay point-compatible for varLib. TrueType fills NONZERO and this build has no
overlap-removal step, so any emblem whose look depends on crossing contours must
be made nonzero-safe by construction — see the wave-3 block for the two patterns
used (opposite winding, and real interlace geometry).

Usage:
  python build_symbolang.py                  # -> ./SymbolLang.ttf
  python build_symbolang.py -o out/Font.ttf  # custom output
  python build_symbolang.py --keep-masters   # don't delete the 9 master TTFs
"""

import argparse
import math
import os
import shutil
import sys
import tempfile
from dataclasses import dataclass, field
from typing import Callable

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen, TTGlyphPointPen
from fontTools.designspaceLib import (
    DesignSpaceDocument, AxisDescriptor, SourceDescriptor, InstanceDescriptor,
)
from fontTools.varLib import build as varLib_build
from fontTools.ttLib import TTFont
from fontTools.otlLib.builder import buildStatTable

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import loved_geo as LG  # python port of symbolang-geo.js (loved pieces)

VERSION_STR = "0.600"   # release 0.6: name IDs 3/5 and head.fontRevision

UPEM, ASCENT, DESCENT = 1000, 800, -200
CX, CY, ADVANCE = 500, 350, 1000
FAMILY = "SymbolLang"


# =====================================================================
# Glyph registry
# =====================================================================

@dataclass
class GlyphDef:
    char: str
    name: str
    draw: Callable
    params: dict[tuple[str, str], dict]
    hint: str = ""
    advance: int = 1000
    kern_class: str = "wide"
    point_pen: bool = False   # draw(pen) takes a TTGlyphPointPen (explicit points, no dedupe)

SYMBOL_REGISTRY: list[GlyphDef] = []

def glyph(char: str, name: str, hint: str = "", kern_class: str = "wide",
          point_pen: bool = False):
    """Decorator that registers a glyph draw function into SYMBOL_REGISTRY."""
    def decorator(fn):
        # params must be attached as fn.grid before this runs,
        # or set after decoration via draw_fn.grid = ...
        # We defer reading fn.grid until module load completes.
        SYMBOL_REGISTRY.append(GlyphDef(
            char=char, name=name, draw=fn, params={},
            hint=hint, kern_class=kern_class, point_pen=point_pen,
        ))
        return fn
    return decorator


# =====================================================================
# Primitives
# =====================================================================

POSITIONS = ("lo", "mid", "hi")

def no_morf(wght_params):
    return {(w, m): wght_params[w] for w in POSITIONS for m in POSITIONS}

def no_wght(morf_params):
    return {(w, m): morf_params[m] for w in POSITIONS for m in POSITIONS}

# --- Triangles (N, S, E, W) — wght only, no MORF variation ---

TRI_WGHT = {
    "lo":  dict(base_half=350, apex_h=180),
    "mid": dict(base_half=235, apex_h=405),
    "hi":  dict(base_half=110, apex_h=700),
}

@glyph("N", "tri_n", hint="squat -> equilateral -> spike", kern_class="narrow")
def draw_tri_n(pen, base_half, apex_h):
    by, ay = CY - apex_h / 2, CY + apex_h / 2
    pen.moveTo((CX - base_half, by))
    pen.lineTo((CX + base_half, by))
    pen.lineTo((CX, ay))
    pen.closePath()

@glyph("S", "tri_s", hint="squat -> equilateral -> spike", kern_class="narrow")
def draw_tri_s(pen, base_half, apex_h):
    ty, ay = CY + apex_h / 2, CY - apex_h / 2
    pen.moveTo((CX + base_half, ty))
    pen.lineTo((CX - base_half, ty))
    pen.lineTo((CX, ay))
    pen.closePath()

@glyph("E", "tri_e", hint="squat -> equilateral -> spike", kern_class="narrow")
def draw_tri_e(pen, base_half, apex_h):
    lx, rx = CX - apex_h / 2, CX + apex_h / 2
    pen.moveTo((lx, CY + base_half))
    pen.lineTo((lx, CY - base_half))
    pen.lineTo((rx, CY))
    pen.closePath()

@glyph("W", "tri_w", hint="squat -> equilateral -> spike", kern_class="narrow")
def draw_tri_w(pen, base_half, apex_h):
    lx, rx = CX - apex_h / 2, CX + apex_h / 2
    pen.moveTo((rx, CY - base_half))
    pen.lineTo((rx, CY + base_half))
    pen.lineTo((lx, CY))
    pen.closePath()

# Attach parameter grids for triangles
draw_tri_n.grid = no_morf(TRI_WGHT)
draw_tri_s.grid = no_morf(TRI_WGHT)
draw_tri_e.grid = no_morf(TRI_WGHT)
draw_tri_w.grid = no_morf(TRI_WGHT)

# --- Hex (H) — wght: stroke, MORF: vortex -> single ---

def _hex_pts(cx, cy, r):
    off = -math.pi / 2
    return [(cx + r*math.cos(off + math.pi/3*i),
             cy + r*math.sin(off + math.pi/3*i)) for i in range(6)]

N_RINGS = 4
HEX_RADII = {
    "lo":  [280, 210, 140,  70],
    "mid": [280, 245, 210, 175],
    "hi":  [280, 280, 280, 280],
}
HEX_STROKE = {
    ("lo",  "lo"):  15, ("lo",  "mid"): 18, ("lo",  "hi"):  22,
    ("mid", "lo"):  15, ("mid", "mid"): 38, ("mid", "hi"):  60,
    ("hi",  "lo"):  15, ("hi",  "mid"): 70, ("hi",  "hi"): 130,
}

@glyph("H", "hex", hint="wght: stroke | MORF: vortex -> single", kern_class="wide")
def draw_hex_nested(pen, radii, stroke):
    """N_RINGS concentric hex rings. At max MORF they coincide and render
    as one hex band via non-zero winding; at min MORF they fan to a vortex.
    Topology: 8 contours x 6 points = 48 points."""
    assert len(radii) == N_RINGS
    for r in radii:
        pts = _hex_pts(CX, CY, r)[::-1]   # CW outer
        pen.moveTo(pts[0])
        for p in pts[1:]: pen.lineTo(p)
        pen.closePath()
    for r in radii:
        r_in = max(r - stroke, 2)
        pts = _hex_pts(CX, CY, r_in)      # CCW inner (hole)
        pen.moveTo(pts[0])
        for p in pts[1:]: pen.lineTo(p)
        pen.closePath()

draw_hex_nested.grid = {(w, m): dict(radii=HEX_RADII[m], stroke=HEX_STROKE[(w, m)])
                        for w in POSITIONS for m in POSITIONS}

# --- Dots (D) — wght only ---

N_DOTS, DOT_SIDES = 7, 10
DOTS_SPACING = {"lo": 145, "mid": 95, "hi": 55}   # MORF: discrete -> stream
DOTS_RDOT    = {"lo": 22,  "mid": 38, "hi": 55}   # wght: fine -> bold

@glyph("D", "dots", hint="wght: dot size | MORF: spacing", kern_class="narrow")
def draw_dots(pen, spacing, r_dot):
    start_x = CX - spacing * (N_DOTS - 1) / 2
    for i in range(N_DOTS):
        cx, cy = start_x + i * spacing, CY
        pen.moveTo((cx + r_dot, cy))
        for j in range(1, DOT_SIDES):
            a = 2 * math.pi * j / DOT_SIDES
            pen.lineTo((cx + r_dot*math.cos(a), cy + r_dot*math.sin(a)))
        pen.closePath()

draw_dots.grid = {(w, m): dict(spacing=DOTS_SPACING[m], r_dot=DOTS_RDOT[w])
                 for w in POSITIONS for m in POSITIONS}

# --- Chevron (C) — wght: thickness, MORF: height ---

CHEVRON_T = {"lo": 20, "mid": 60, "hi": 130}
CHEVRON_H = {"lo": 130, "mid": 225, "hi": 320}

@glyph("C", "chevron", hint="wght: thin -> thick | MORF: flat -> sharp", kern_class="medium")
def draw_chevron(pen, L, H, T):
    cx, cy = CX, CY
    ln = math.sqrt(H*H + 4*L*L)
    dy = T * ln / (2 * L)
    dx = T * ln / H
    pen.moveTo((cx - L,      cy + H))
    pen.lineTo((cx + L,      cy))
    pen.lineTo((cx - L,      cy - H))
    pen.lineTo((cx - L,      cy - H + dy))
    pen.lineTo((cx + L - dx, cy))
    pen.lineTo((cx - L,      cy + H - dy))
    pen.closePath()

draw_chevron.grid = {(w, m): dict(L=260, H=CHEVRON_H[m], T=CHEVRON_T[w])
                     for w in POSITIONS for m in POSITIONS}

# --- Arc (A) — wght: rise, MORF: bulge ---

ARC_RISE  = {"lo": 0,   "mid": 120, "hi": 280}
ARC_BULGE = {"lo": 0,   "mid": 90,  "hi": 180}

@glyph("A", "arc", hint="wght: pipe -> bridge | MORF: uniform -> bulged", kern_class="medium")
def draw_arc(pen, rise, bulge, thickness, span_half):
    y_top = CY + thickness / 2
    y_bot = CY - thickness / 2
    lx, rx, mx = CX - span_half, CX + span_half, CX
    outer_offset = rise + bulge / 2
    inner_offset = rise - bulge / 2
    c_top = (mx, y_top + 2 * outer_offset)
    c_bot = (mx, y_bot + 2 * inner_offset)
    pen.moveTo((lx, y_bot))
    pen.qCurveTo(c_bot, (rx, y_bot))
    pen.lineTo((rx, y_top))
    pen.qCurveTo(c_top, (lx, y_top))
    pen.closePath()

draw_arc.grid = {(w, m): dict(rise=ARC_RISE[w], bulge=ARC_BULGE[m],
                               thickness=50, span_half=340)
                 for w in POSITIONS for m in POSITIONS}

# --- Quad (Q) — wght: skew, MORF: corner radius ---

QUAD_SKEW   = {"lo": -22, "mid": 0,  "hi": 22}
QUAD_RADIUS = {"lo":   0, "mid": 45, "hi": 130}

@glyph("Q", "quad", hint="wght: skew | MORF: corner radius", kern_class="wide")
def draw_quad_skew(pen, skew_deg, radius, w, h):
    """Rectangle with horizontal skew and rounded corners.
    Topology: 9 on-curve + 4 off-curve = 13 points. At radius=0 multiple
    points collapse onto each corner."""
    xl, xr = CX - w/2, CX + w/2
    yb, yt = CY - h/2, CY + h/2
    r = radius
    tan_s = math.tan(math.radians(skew_deg))
    def sk(x, y):
        return (x + (y - CY) * tan_s, y)

    pen.moveTo(sk(xl + r, yt))
    pen.lineTo(sk(xr - r, yt))
    pen.qCurveTo(sk(xr, yt), sk(xr, yt - r))
    pen.lineTo(sk(xr, yb + r))
    pen.qCurveTo(sk(xr, yb), sk(xr - r, yb))
    pen.lineTo(sk(xl + r, yb))
    pen.qCurveTo(sk(xl, yb), sk(xl, yb + r))
    pen.lineTo(sk(xl, yt - r))
    pen.qCurveTo(sk(xl, yt), sk(xl + r, yt))
    pen.closePath()

draw_quad_skew.grid = {(w, m): dict(skew_deg=QUAD_SKEW[w], radius=QUAD_RADIUS[m],
                                     w=520, h=340)
                       for w in POSITIONS for m in POSITIONS}

# --- Grid (G) — MORF only: dot size ---

GRID_N, GRID_SIDES, GRID_SPACING = 4, 8, 175
GRID_R = {"lo": 18, "mid": 50, "hi": 85}

@glyph("G", "grid", hint="MORF: sparse -> dense", kern_class="narrow")
def draw_grid(pen, r_dot):
    half = (GRID_N - 1) * GRID_SPACING / 2
    for i in range(GRID_N):
        for j in range(GRID_N):
            cx = CX - half + i * GRID_SPACING
            cy = CY - half + j * GRID_SPACING
            pen.moveTo((cx + r_dot, cy))
            for k in range(1, GRID_SIDES):
                a = 2 * math.pi * k / GRID_SIDES
                pen.lineTo((cx + r_dot*math.cos(a), cy + r_dot*math.sin(a)))
            pen.closePath()

draw_grid.grid = {(w, m): dict(r_dot=GRID_R[m]) for w in POSITIONS for m in POSITIONS}

# --- Stack/Metrics (M) — wght: heights, MORF: wavy bottoms ---

STACK_N, STACK_W, STACK_GAP = 5, 75, 30
STACK_HEIGHTS = {
    "lo":  [ 60,  60,  60,  60,  60],
    "mid": [180, 160, 220, 170, 200],
    "hi":  [350, 480, 280, 520, 320],
}
STACK_BOTTOMS = {
    "lo":  [  0,   0,   0,   0,   0],
    "mid": [ 15, 100,  25,  90,  55],
    "hi":  [ 30, 200,  60, 180, 110],
}

@glyph("M", "stack", hint="wght: heights | MORF: wavy bottoms", kern_class="wide")
def draw_stack(pen, heights, bottoms):
    """heights: wght-driven per-bar length. bottoms: MORF-driven per-bar
    vertical offset above baseline (audio-wave feel at max MORF)."""
    total_w = STACK_N * STACK_W + (STACK_N - 1) * STACK_GAP
    start_x = CX - total_w / 2
    base_y = CY - 280
    for i, (h, b) in enumerate(zip(heights, bottoms)):
        lx = start_x + i * (STACK_W + STACK_GAP)
        rx = lx + STACK_W
        bot_y = base_y + b
        top_y = bot_y + h
        pen.moveTo((lx, bot_y))
        pen.lineTo((rx, bot_y))
        pen.lineTo((rx, top_y))
        pen.lineTo((lx, top_y))
        pen.closePath()

draw_stack.grid = {(w, m): dict(heights=STACK_HEIGHTS[w], bottoms=STACK_BOTTOMS[m])
                   for w in POSITIONS for m in POSITIONS}

# --- Relay (R) — wght: gap, MORF: arrow sharpness ---

RELAY_GAP  = {"lo": 400, "mid": 200, "hi":  20}
RELAY_BASE = {"lo": 190, "mid": 140, "hi":  80}

@glyph("R", "relay", hint="wght: gap | MORF: arrow sharpness", kern_class="medium")
def draw_relay(pen, L, base_half, gap):
    """Two triangles converging toward the middle. 2x3 = 6 points."""
    cx, cy = CX, CY
    pen.moveTo((cx - L, cy + base_half))
    pen.lineTo((cx - L, cy - base_half))
    pen.lineTo((cx - gap/2, cy))
    pen.closePath()
    pen.moveTo((cx + L, cy + base_half))
    pen.lineTo((cx + gap/2, cy))
    pen.lineTo((cx + L, cy - base_half))
    pen.closePath()

draw_relay.grid = {(w, m): dict(L=320, base_half=RELAY_BASE[m], gap=RELAY_GAP[w])
                   for w in POSITIONS for m in POSITIONS}

# --- Bowtie (B) — wght: height, MORF: valve gap ---

BOWTIE_H   = {"lo":  80, "mid": 180, "hi": 280}
BOWTIE_GAP = {"lo":   0, "mid":  60, "hi": 150}

@glyph("B", "bowtie", hint="wght: openness | MORF: valve gap", kern_class="medium")
def draw_bowtie(pen, L, h, gap):
    """Two triangles meeting near the middle. gap=0 -> shared apex
    (classic hourglass). gap>0 -> valve opening in the middle. 6 points."""
    cx, cy = CX, CY
    pen.moveTo((cx - L, cy + h))
    pen.lineTo((cx - L, cy - h))
    pen.lineTo((cx - gap/2, cy))
    pen.closePath()
    pen.moveTo((cx + L, cy + h))
    pen.lineTo((cx + gap/2, cy))
    pen.lineTo((cx + L, cy - h))
    pen.closePath()

draw_bowtie.grid = {(w, m): dict(L=280, h=BOWTIE_H[w], gap=BOWTIE_GAP[m])
                    for w in POSITIONS for m in POSITIONS}

# --- Pulse (P) — wght: fill, MORF: size distribution ---

PULSE_N, PULSE_SIDES = 7, 12
PULSE_BASE_R = 35          # base radius when all circles equal

# Size multipliers: smooth gradient edge→center, symmetric
# MORF lo = center dominant, MORF hi = edges dominant (inverted)
PULSE_SCALE = {
    "lo":  [0.50, 0.65, 0.85, 1.80, 0.85, 0.65, 0.50],
    "mid": [1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00],
    "hi":  [1.80, 0.85, 0.65, 0.50, 0.65, 0.85, 1.80],
}

PULSE_HOLE = {"lo": 0.80, "mid": 0.50, "hi": 0.10}

@glyph("P", "pulse", hint="wght: fill | MORF: size distribution", kern_class="wide")
def draw_pulse(pen, scales, hole_ratio):
    """7 circles as rings with adaptive spacing.
    Centers close together when circles shrink, spread when they grow.
    Topology: 7 circles x 2 contours x PULSE_SIDES points = 168 points."""
    # Compute adaptive positions: each gap = sum of adjacent radii + small pad
    radii = [PULSE_BASE_R * s for s in scales]
    pad = 6  # minimum gap between circle edges
    positions = [0.0]
    for i in range(1, PULSE_N):
        positions.append(positions[-1] + radii[i-1] + radii[i] + pad)
    # Center the whole row
    total = positions[-1]
    offset = CX - total / 2
    for i in range(PULSE_N):
        cx = offset + positions[i]
        cy = CY
        r_out = radii[i]
        r_in = max(r_out * hole_ratio, 2)

        pen.moveTo((cx + r_out, cy))
        for j in range(1, PULSE_SIDES):
            a = 2 * math.pi * j / PULSE_SIDES
            pen.lineTo((cx + r_out * math.cos(a), cy + r_out * math.sin(a)))
        pen.closePath()

        pen.moveTo((cx + r_in, cy))
        for j in range(PULSE_SIDES - 1, 0, -1):
            a = 2 * math.pi * j / PULSE_SIDES
            pen.lineTo((cx + r_in * math.cos(a), cy + r_in * math.sin(a)))
        pen.closePath()

draw_pulse.grid = {(w, m): dict(scales=PULSE_SCALE[m], hole_ratio=PULSE_HOLE[w])
                   for w in POSITIONS for m in POSITIONS}

# --- Lens (L) — wght: fill, MORF: horizontal stretch distribution ---

LENS_N, LENS_SIDES = 7, 12
LENS_BASE_R = 35           # base radius (used for both rx and ry at mid)

# Horizontal width multipliers — same gradient as Pulse
# MORF lo = center stretched wide, edges squeezed narrow
# MORF hi = edges stretched wide, center squeezed narrow
LENS_WX = {
    "lo":  [0.50, 0.65, 0.85, 1.80, 0.85, 0.65, 0.50],
    "mid": [1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00],
    "hi":  [1.80, 0.85, 0.65, 0.50, 0.65, 0.85, 1.80],
}

LENS_HOLE = {"lo": 0.80, "mid": 0.50, "hi": 0.10}

@glyph("L", "lens", hint="wght: fill | MORF: horizontal stretch", kern_class="wide")
def draw_lens(pen, wx_scales, hole_ratio):
    """7 ellipses as rings with adaptive spacing. Height constant, width varies.
    Topology: 7 x 2 contours x LENS_SIDES points = 168 points."""
    # Adaptive positions based on horizontal radii
    rx_list = [LENS_BASE_R * s for s in wx_scales]
    pad = 6
    positions = [0.0]
    for i in range(1, LENS_N):
        positions.append(positions[-1] + rx_list[i-1] + rx_list[i] + pad)
    total = positions[-1]
    offset = CX - total / 2
    for i in range(LENS_N):
        cx = offset + positions[i]
        cy = CY
        rx_out = rx_list[i]
        ry_out = LENS_BASE_R  # constant height
        rx_in = max(rx_out * hole_ratio, 2)
        ry_in = max(ry_out * hole_ratio, 2)

        # Outer contour (CW)
        pen.moveTo((cx + rx_out, cy))
        for j in range(1, LENS_SIDES):
            a = 2 * math.pi * j / LENS_SIDES
            pen.lineTo((cx + rx_out * math.cos(a), cy + ry_out * math.sin(a)))
        pen.closePath()

        # Inner contour (CCW — winding hole)
        pen.moveTo((cx + rx_in, cy))
        for j in range(LENS_SIDES - 1, 0, -1):
            a = 2 * math.pi * j / LENS_SIDES
            pen.lineTo((cx + rx_in * math.cos(a), cy + ry_in * math.sin(a)))
        pen.closePath()

draw_lens.grid = {(w, m): dict(wx_scales=LENS_WX[m], hole_ratio=LENS_HOLE[w])
                  for w in POSITIONS for m in POSITIONS}


# =====================================================================
# Emblems — radial arrangements. MORF-only trios (wght is ignored).
# Every trio keeps a constant element count; only coordinates move.
# =====================================================================

def _poly(pen, pts, reverse=False):
    """Emit one closed polygon. reverse=True flips the winding (holes)."""
    seq = pts[::-1] if reverse else pts
    pen.moveTo(seq[0])
    for p in seq[1:]:
        pen.lineTo(p)
    pen.closePath()


def _bar(pen, a_in, r_in, a_out, r_out, half_w):
    """A 4-point quad running from polar (a_in, r_in) to (a_out, r_out),
    half_w thick, ends square to the bar's own direction."""
    x0, y0 = CX + r_in * math.cos(a_in),  CY + r_in * math.sin(a_in)
    x1, y1 = CX + r_out * math.cos(a_out), CY + r_out * math.sin(a_out)
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy) or 1.0
    px, py = -dy / L * half_w, dx / L * half_w
    _poly(pen, [(x0 + px, y0 + py), (x1 + px, y1 + py),
                (x1 - px, y1 - py), (x0 - px, y0 - py)])


def _ellipse(pen, cx, cy, rx, ry, sides, rot=0.0, reverse=False):
    """Polygonal ellipse, rx along the `rot` direction, ry across it."""
    ca, sa = math.cos(rot), math.sin(rot)
    pts = []
    for i in range(sides):
        a = 2 * math.pi * i / sides
        x, y = rx * math.cos(a), ry * math.sin(a)
        pts.append((cx + x * ca - y * sa, cy + x * sa + y * ca))
    _poly(pen, pts, reverse=reverse)


# --- 01 bars — swirl -> spokes -> star crossing ---

BARS_N = 24
BARS_MORF = {
    "lo":  dict(r_in=150, r_out=320, half_w=13, twist=-0.42),
    "mid": dict(r_in=140, r_out=330, half_w=15, twist=0.00),
    "hi":  dict(r_in=90,  r_out=330, half_w=12, twist=1.15),
}

@glyph("ò", "emblem_bars", hint="MORF: swirl -> radial spokes -> crossed star",
       kern_class="wide")
def draw_emblem_bars(pen, r_in, r_out, half_w, twist):
    """24 thin radial bars; `twist` shears the outer end tangentially.
    Topology: 24 contours x 4 points = 96 points."""
    for i in range(BARS_N):
        a = 2 * math.pi * i / BARS_N
        _bar(pen, a, r_in, a + twist, r_out, half_w)

draw_emblem_bars.grid = no_wght(BARS_MORF)


# --- 02 blades — overlapping chain -> pinwheel -> open spokes ---

BLADES_N = 12
BLADES_MORF = {
    "lo":  dict(rc=205, length=290, half_w=36, tilt=1.25),
    "mid": dict(rc=190, length=290, half_w=40, tilt=0.70),
    "hi":  dict(rc=175, length=300, half_w=34, tilt=0.12),
}

@glyph("ó", "emblem_blades", hint="MORF: chain -> pinwheel -> open blades",
       kern_class="wide")
def draw_emblem_blades(pen, rc, length, half_w, tilt):
    """12 thick rectangles on a ring, each rotated `tilt` about its own centre
    (tilt 0 = purely radial). Topology: 12 contours x 4 points = 48 points."""
    hl = length / 2
    for i in range(BLADES_N):
        a = 2 * math.pi * i / BLADES_N
        cx, cy = CX + rc * math.cos(a), CY + rc * math.sin(a)
        ang = a + tilt
        ux, uy = math.cos(ang), math.sin(ang)
        vx, vy = -uy, ux
        _poly(pen, [
            (cx + ux * hl + vx * half_w, cy + uy * hl + vy * half_w),
            (cx - ux * hl + vx * half_w, cy - uy * hl + vy * half_w),
            (cx - ux * hl - vx * half_w, cy - uy * hl - vy * half_w),
            (cx + ux * hl - vx * half_w, cy + uy * hl - vy * half_w),
        ])

draw_emblem_blades.grid = no_wght(BLADES_MORF)


# --- 05 rosette — dense overlap -> lens slivers -> loose ring ---

ROSETTE_N, ROSETTE_SIDES = 12, 12
ROSETTE_MORF = {
    "lo":  dict(ring_r=180, rx=150, ry=95),
    "mid": dict(ring_r=185, rx=140, ry=42),
    "hi":  dict(ring_r=215, rx=105, ry=105),
}

@glyph("ô", "emblem_rosette", hint="MORF: dense overlap -> lens slivers -> loose ring",
       kern_class="wide")
def draw_emblem_rosette(pen, ring_r, rx, ry):
    """12 ellipses with centres on a ring; rx is radial, ry tangential, so
    squashing ry turns the circles into petals without changing point count.
    Topology: 12 contours x 12 points = 144 points."""
    for i in range(ROSETTE_N):
        a = 2 * math.pi * i / ROSETTE_N
        _ellipse(pen, CX + ring_r * math.cos(a), CY + ring_r * math.sin(a),
                 rx, ry, ROSETTE_SIDES, rot=a)

draw_emblem_rosette.grid = no_wght(ROSETTE_MORF)


# --- 06 corona — fine rays -> dashed rings -> inner sunburst ---

CORONA_COUNTS = (24, 20, 28)      # dashes per ring, inner -> outer
# per state: one (r_in, r_out, half_w) per ring
CORONA_MORF = {
    "lo":  [(70, 150,  5), (165, 245,  6), (258, 320,  7)],
    "mid": [(75, 145,  5), (160, 250, 20), (262, 322, 22)],
    "hi":  [(30, 168, 26), (185, 245, 14), (278, 312,  8)],
}

@glyph("ö", "emblem_corona", hint="MORF: fine rays -> dashed rings -> inner sunburst",
       kern_class="wide")
def draw_emblem_corona(pen, rings):
    """3 concentric rings of radial dashes (24/20/28).
    Topology: 72 contours x 4 points = 288 points."""
    for count, (r_in, r_out, half_w) in zip(CORONA_COUNTS, rings):
        for i in range(count):
            a = 2 * math.pi * i / count
            _bar(pen, a, r_in, a, r_out, half_w)

draw_emblem_corona.grid = no_wght({m: dict(rings=v) for m, v in CORONA_MORF.items()})


# --- 07 halftone — radial dot halftone ---

HALFTONE_COUNTS = (6, 12, 18)
HALFTONE_RADII  = (108, 205, 292)
HALFTONE_SIDES  = 8
HALFTONE_MORF = {          # dot radius per ring, inner -> outer
    "lo":  [50, 30, 14],
    "mid": [28, 28, 28],
    "hi":  [6,  22, 40],
}

@glyph("ǒ", "emblem_halftone", hint="MORF: dense core -> even -> dense rim",
       kern_class="wide")
def draw_emblem_halftone(pen, dot_r):
    """36 dots on 3 concentric rings; dot radius is a function of ring index.
    Topology: 36 contours x 8 points = 288 points."""
    for count, ring_r, r in zip(HALFTONE_COUNTS, HALFTONE_RADII, dot_r):
        for i in range(count):
            a = 2 * math.pi * i / count
            _ellipse(pen, CX + ring_r * math.cos(a), CY + ring_r * math.sin(a),
                     r, r, HALFTONE_SIDES)

draw_emblem_halftone.grid = no_wght({m: dict(dot_r=v) for m, v in HALFTONE_MORF.items()})


# --- 09 rays — long lines on a solid hub -> short lines on a hollow hub ---

RAYS_N, RAYS_HUB_SIDES = 16, 12
# No rotation term: the half-step (11.25 deg) it would have been safe to use
# bought nothing visually and left the rays reading as unevenly clumped pairs at
# small sizes, so the trio is a pure length/hub morph and stays cleanly 16-fold.
RAYS_MORF = {
    "lo":  dict(r_in=62,  r_out=330, half_w=12, hub_r=72, hub_hole=3),
    "mid": dict(r_in=145, r_out=330, half_w=13, hub_r=76, hub_hole=44),
    "hi":  dict(r_in=175, r_out=325, half_w=11, hub_r=80, hub_hole=58),
}

@glyph("œ", "emblem_rays", hint="MORF: long rays, solid hub -> short rays, hollow hub",
       kern_class="wide")
def draw_emblem_rays(pen, r_in, r_out, half_w, hub_r, hub_hole):
    """16 radial rays plus a centre hub ring.
    Topology: 16 x 4 + 2 x 12 = 88 points."""
    for i in range(RAYS_N):
        a = 2 * math.pi * i / RAYS_N
        _bar(pen, a, r_in, a, r_out, half_w)
    _ellipse(pen, CX, CY, hub_r, hub_r, RAYS_HUB_SIDES)                      # outer
    _ellipse(pen, CX, CY, hub_hole, hub_hole, RAYS_HUB_SIDES, reverse=True)  # hole

draw_emblem_rays.grid = no_wght(RAYS_MORF)


# =====================================================================
# Emblems, wave 3 family 1 — promoted from foundry/lab/emblem-lab.html.
#
# All three lab concepts were authored with fill-rule="evenodd" and their look
# depends on contours crossing. TrueType fills NONZERO and this build has no
# overlap-removal step (skia-pathops would change the point count per master and
# destroy varLib point compatibility). Each one is therefore restructured to be
# nonzero-safe BY CONSTRUCTION, at constant point count across its trio.
# =====================================================================

# --- Interfere (õ) — two rulings at a beat ---
# Nonzero strategy: OPPOSITE WINDING, same as Counterpoise. Ruling A is wound
# +1 and ruling B -1, so each ruling is filled on its own (winding -1 is just as
# nonzero as +1) while every A-over-B crossing sums to exactly 0 and opens as a
# hole. That is precisely the lab's evenodd render, at the lab's own 56 points,
# with both rulings left full length. It works because bars within one ruling
# are parallel and never overlap each other -- the ONLY overlaps in the glyph
# are A-against-B, which is the pair we want to cancel.

INTF_NA, INTF_NB = 7, 7
INTF_R = 320
INTF_PITCH_A = 92
INTF_TA = 15

INTF_MORF = {
    "lo":  dict(shear=0.18, pitch_b=106, tb=15),
    "mid": dict(shear=0.50, pitch_b=102, tb=17),
    "hi":  dict(shear=0.95, pitch_b=98,  tb=20),
}


@glyph("õ", "emblem_interfere",
       hint="MORF: beat lozenges -> rhomboid lattice", kern_class="wide")
def draw_emblem_interfere(pen, shear, pitch_b, tb):
    """Two rulings of 7 bars each, both clipped to the disc: A horizontal and
    wound +1, B sheared and wound -1, so the crossings cancel to winding 0 and
    read as holes under nonzero.
    Topology: 14 contours x 4 points = 56 points."""
    for i in range(INTF_NA):
        y = (i - (INTF_NA - 1) / 2) * INTF_PITCH_A
        xh = math.sqrt(max(INTF_R ** 2 - (abs(y) + INTF_TA) ** 2, 0.0))
        _poly(pen, [(CX - xh, CY + y - INTF_TA), (CX + xh, CY + y - INTF_TA),
                    (CX + xh, CY + y + INTF_TA), (CX - xh, CY + y + INTF_TA)])
    for j in range(INTF_NB):
        yb = (j - (INTF_NB - 1) / 2) * pitch_b
        # centreline y = yb + shear*x, clipped to the disc of radius INTF_R
        qa = 1.0 + shear * shear
        qb = 2.0 * shear * yb
        qc = yb * yb - (INTF_R - tb) ** 2
        disc = qb * qb - 4 * qa * qc
        if disc <= 0.0:                      # bar misses the disc entirely
            x0 = x1 = -qb / (2 * qa)
        else:
            rt = math.sqrt(disc)
            x0, x1 = (-qb - rt) / (2 * qa), (-qb + rt) / (2 * qa)
        y0, y1 = yb + shear * x0, yb + shear * x1
        _poly(pen, [(CX + x0, CY + y0 - tb), (CX + x1, CY + y1 - tb),
                    (CX + x1, CY + y1 + tb), (CX + x0, CY + y0 + tb)],
              reverse=True)                  # wound -1: cancels against ruling A

draw_emblem_interfere.grid = no_wght(INTF_MORF)


# --- Counterpoise (ō) — two contrary triangles trading dominance ---
# Nonzero strategy: OPPOSITE WINDING. Both shapes are annular bands, so winding
# one ring +1 and the other -1 leaves each band filled on its own (nonzero) while
# their overlaps sum to exactly 0 and open as the woven hexagram holes. This
# reproduces the lab's evenodd render exactly, at the same 18 points.

CPOISE_WALL, CPOISE_CORE_R = 40, 46
CPOISE_MORF = {
    "lo":  dict(r_up=328, r_dn=150),
    "mid": dict(r_up=239, r_dn=239),
    "hi":  dict(r_up=150, r_dn=328),
}


def _cpoise_tri(pen, r, up, reverse):
    base = math.pi / 2 if up else -math.pi / 2
    _poly(pen, [(CX + r * math.cos(base + 2 * math.pi * i / 3),
                 CY + r * math.sin(base + 2 * math.pi * i / 3))
                for i in range(3)], reverse=reverse)


@glyph("ō", "emblem_counterpoise",
       hint="MORF: rising dominant -> woven parity -> falling dominant",
       kern_class="wide")
def draw_emblem_counterpoise(pen, r_up, r_dn):
    """Two equilateral triangle rings, contrary, plus a fixed core.
    The rising ring is wound +1 and the falling ring -1; where the two bands
    cross the winding cancels to 0, which is what gives the woven hexagram at
    parity without any boolean op.
    Topology: 4 triangles + 1 hexagon = 4*3 + 6 = 18 points."""
    _cpoise_tri(pen, r_up, True, False)                    # +1  outer
    _cpoise_tri(pen, r_up - CPOISE_WALL, True, True)       # -1  hole
    _cpoise_tri(pen, r_dn, False, True)                    # -1  outer
    _cpoise_tri(pen, r_dn - CPOISE_WALL, False, False)     # +1  hole
    _ellipse(pen, CX, CY, CPOISE_CORE_R, CPOISE_CORE_R, 6)  # +1  core

draw_emblem_counterpoise.grid = no_wght(CPOISE_MORF)


# --- Knot (ø) — three loops sliding into each other ---
# Nonzero strategy: REAL INTERLACE. The opposite-winding trick used by
# Counterpoise and Interfere cannot work here: it needs s_i + s_j = 0 for EVERY
# pair, and for three families that forces s = 0. So the over/under is built as
# actual geometry -- each ring is cut into 2 arcs whose gaps sit exactly on the
# span where it passes UNDER its neighbour, leaving no contour overlapping any
# other. Ring k goes over ring k+1 and under ring k-1, a Borromean assignment.
#
# TRAVEL IS CAPPED ON PURPOSE. Past roughly t=0.60 of the way from lo to the
# lab's hi, each ring pair starts crossing at FOUR points instead of two (the
# loops begin to thread through each other), which would need four gaps per ring
# and cannot share a topology with the two-gap lo/mid states. hi therefore stops
# inside the two-crossing regime: the rings still genuinely overlap and the
# braid is real, it just does not travel as far as the lab drawing.

KNOT_RINGS, KNOT_SAMPLES = 3, 9
KNOT_MARGIN = 0.16                 # angular padding either side of an overlap
# Each arc is DRAWN as a chord polygon sitting inside the true ellipse, so the
# drawn band reaches further in than the ideal one. The coverage test below
# inflates the other ring's band by this much to compensate; without it the
# rings weld together along thin slivers the gap never reached.
KNOT_PAD = 10
# The lo state has no overlap at all, so it has no gap span of its own. Leaving
# it at zero width is what an earlier pass did and it fails HALFWAY to mid: the
# rings begin to touch around there while the interpolated gap is still only
# half open. lo therefore carries most of the mid gap already, so the gap is
# always ahead of the overlap across the whole axis.
KNOT_LO_GAP = 0.85
KNOT_MORF = {                      # t = 0.00 / 0.32 / 0.58 of the lab travel
    "lo":  dict(off=172, hh=150, hw=76,  wall=20),
    "mid": dict(off=135, hh=176, hw=95,  wall=20),
    "hi":  dict(off=105, hh=196, hw=110, wall=20),
}


def _knot_frame(k, off):
    phi = math.pi / 2 + 2 * math.pi * k / KNOT_RINGS
    u = (math.cos(phi), math.sin(phi))            # long axis, radial
    v = (-math.sin(phi), math.cos(phi))           # short axis
    return (CX + off * u[0], CY + off * u[1]), u, v


def _knot_pt(c, u, v, a, b, t):
    ca, sb = a * math.cos(t), b * math.sin(t)
    return (c[0] + u[0] * ca + v[0] * sb, c[1] + u[1] * ca + v[1] * sb)


def _knot_gaps(k, m, off, hh, hw, wall, steps=1440):
    """Angular spans on ring k whose BAND is covered by ring m's band.

    Testing the band (5 radial samples) rather than just the centreline is what
    makes the gap actually clear the other ring: a centreline crossing leaves
    slivers of the two bands still overlapping either side of it, and under
    nonzero those slivers fill in and weld the rings together.
    """
    ck, uk, vk = _knot_frame(k, off)
    cm, um, vm = _knot_frame(m, off)
    a_o, b_o = hh, hw
    a_i, b_i = hh - wall, hw - wall

    def covered(t):
        for f in (0.0, 0.25, 0.5, 0.75, 1.0):
            a, b = a_i + (a_o - a_i) * f, b_i + (b_o - b_i) * f
            px, py = _knot_pt(ck, uk, vk, a, b, t)
            dx, dy = px - cm[0], py - cm[1]
            du = dx * um[0] + dy * um[1]
            dv = dx * vm[0] + dy * vm[1]
            if math.hypot(du / (a_o + KNOT_PAD), dv / (b_o + KNOT_PAD)) <= 1.0 and \
               math.hypot(du / max(a_i - KNOT_PAD, 1.0),
                          dv / max(b_i - KNOT_PAD, 1.0)) >= 1.0:
                return True
        return False

    hit = [covered(2 * math.pi * i / steps) for i in range(steps)]
    if not any(hit) or all(hit):
        return []
    start = next(i for i in range(steps) if hit[i] and not hit[i - 1])
    order = [(start + j) % steps for j in range(steps)]
    runs, j = [], 0
    while j < steps:
        if hit[order[j]]:
            s = j
            while j < steps and hit[order[j]]:
                j += 1
            a0 = 2 * math.pi * order[s] / steps
            runs.append((a0 - KNOT_MARGIN,
                         a0 + 2 * math.pi * (j - 1 - s) / steps + KNOT_MARGIN))
        else:
            j += 1
    return runs


@glyph("ø", "emblem_knot", hint="MORF: three separate loops -> interlaced braid",
       kern_class="wide")
def draw_emblem_knot(pen, off, hh, hw, wall):
    """3 elongated rings on their own centres, each cut into 2 arcs so the braid
    is real geometry rather than an evenodd artifact.
    Topology: 3 rings x 2 arcs x (9 outer + 9 inner) = 6 contours, 108 points."""
    for k in range(KNOT_RINGS):
        c, u, v = _knot_frame(k, off)
        over = (k + 1) % KNOT_RINGS
        gaps = _knot_gaps(k, over, off, hh, hw, wall)
        if len(gaps) != 2:
            # No overlap in this state (lo). Borrow the mid state's gap spans
            # collapsed to zero width, so the arc split sits at the same
            # parameter and lo -> mid reads as a gap opening in place.
            ref = KNOT_MORF["mid"]
            gaps = _knot_gaps(k, over, ref["off"], ref["hh"], ref["hw"],
                              ref["wall"])
            if len(gaps) != 2:
                gaps = [(0.5 * math.pi, 0.5 * math.pi),
                        (1.5 * math.pi, 1.5 * math.pi)]
            gaps = [(((g0 + g1) / 2) - (g1 - g0) / 2 * KNOT_LO_GAP,
                     ((g0 + g1) / 2) + (g1 - g0) / 2 * KNOT_LO_GAP)
                    for g0, g1 in gaps]
        gaps.sort(key=lambda g: g[0] % (2 * math.pi))
        (s0, e0), (s1, e1) = gaps
        for t0, t1 in ((e0, s1), (e1, s0 + 2 * math.pi)):
            pts = [_knot_pt(c, u, v, hh, hw,
                            t0 + (t1 - t0) * i / (KNOT_SAMPLES - 1))
                   for i in range(KNOT_SAMPLES)]
            pts += [_knot_pt(c, u, v, hh - wall, hw - wall,
                             t1 - (t1 - t0) * i / (KNOT_SAMPLES - 1))
                    for i in range(KNOT_SAMPLES)]
            _poly(pen, pts)

draw_emblem_knot.grid = no_wght(KNOT_MORF)


# =====================================================================
# Emblems, wave 3 family 2 — promoted from foundry/lab/emblem-lab.html
# with the adjustments the user asked for. All three are nonzero-safe the
# easy way: no contour ever overlaps another, so nonzero and evenodd agree
# trivially. The gate in proof_emblems.py covers them, which matters here
# because both Fracture and Fork move geometry apart and could newly collide.
# =====================================================================

# --- Fracture (ŏ) — one body breaking into sectors ---
# Lab geometry kept (hexagon cut into 6 shards, 18 points). Adjustment: hi
# pushes the shards substantially further out than the lab drawing, per
# "increase the separation in HI a bit more". Held back from the point where
# the six stop reading as one broken body.

FRACTURE_N, FRACTURE_R = 6, 300
FRACTURE_MORF = {
    "lo":  dict(shrink=0.985, push=4),     # solid hexagon, hairline cracks
    "mid": dict(shrink=0.900, push=30),
    # hi opens a central void of radius ~91 against the lab drawing's ~53, which
    # is as far as the shards travel before the outer corners leave the r<=330
    # frame. Held there deliberately: further out they stop reading as one body.
    "hi":  dict(shrink=0.820, push=60),
}


@glyph("ŏ", "emblem_fracture",
       hint="MORF: solid hexagon -> cracked -> six shards, open void",
       kern_class="wide")
def draw_emblem_fracture(pen, shrink, push):
    """The hexagon cut into 6 shards (centre + two adjacent vertices), each
    shrunk about its OWN centroid and pushed radially out. Nothing ever splits
    or merges: the same six triangles throughout, the cracks only widen.
    Topology: 6 contours x 3 points = 18 points."""
    for k in range(FRACTURE_N):
        a0 = 2 * math.pi * k / FRACTURE_N
        a1 = 2 * math.pi * (k + 1) / FRACTURE_N
        tri = [(0.0, 0.0),
               (FRACTURE_R * math.cos(a0), FRACTURE_R * math.sin(a0)),
               (FRACTURE_R * math.cos(a1), FRACTURE_R * math.sin(a1))]
        gx = sum(p[0] for p in tri) / 3.0
        gy = sum(p[1] for p in tri) / 3.0
        gl = math.hypot(gx, gy) or 1.0
        ox, oy = push * gx / gl, push * gy / gl
        _poly(pen, [(CX + gx + shrink * (px - gx) + ox,
                     CY + gy + shrink * (py - gy) + oy) for px, py in tri])

draw_emblem_fracture.grid = no_wght(FRACTURE_MORF)


# --- Torsion (ő) — which way the system winds ---
# Lab structure kept: 6 tapered 5-node blades, and the five radii are IDENTICAL
# in all three states so only the tangential offset moves, which is what makes
# the trio interpolate without dragging anything toward the centre. Adjustment:
# both end states hook considerably harder than the lab drawing, per "the end
# states need more torsion, more chirality". The two ends stay deliberately
# unequal so mid keeps a slight left lean rather than degenerating into rays.

TORSION_N = 6
TORSION_R = (62, 132, 200, 264, 322)      # identical in every state
TORSION_W = (13, 19, 21, 17, 8)           # tapered, fine at the tip
TORSION_MORF = {                           # tangential offset, radians
    "lo":  dict(twist=(0.0,  0.32,  0.66,  1.02,  1.40)),
    "mid": dict(twist=(0.0,  0.06,  0.13,  0.21,  0.30)),
    "hi":  dict(twist=(0.0, -0.28, -0.58, -0.94, -1.30)),
}


@glyph("ő", "emblem_torsion", hint="MORF: hooked anticlockwise -> lean -> hooked clockwise",
       kern_class="wide")
def draw_emblem_torsion(pen, twist):
    """6 tapered blades. At any given radius two neighbouring blades are exactly
    360/6 apart in angle whatever the twist, so however hard the blades hook they
    can never reach each other -- no overlap at any state or in between.
    Topology: 6 contours x 10 points = 60 points."""
    for k in range(TORSION_N):
        base = 2 * math.pi * k / TORSION_N
        side_a, side_b = [], []
        for r, w, off in zip(TORSION_R, TORSION_W, twist):
            phi = base + off
            cx, cy = r * math.cos(phi), r * math.sin(phi)
            tx, ty = -math.sin(phi), math.cos(phi)
            side_a.append((CX + cx + w * tx, CY + cy + w * ty))
            side_b.append((CX + cx - w * tx, CY + cy - w * ty))
        _poly(pen, side_a + side_b[::-1])

draw_emblem_torsion.grid = no_wght(TORSION_MORF)


# --- Fork (ơ) — one path becomes many ---
# REDRAWN, not ported. Two problems with the lab arm: the two limbs' inner edges
# crossed over each other near the top, and the limb weights made the joint
# ambiguous, so it read as a broken arm rather than a V. Each arm is now a clean
# mitred Y of constant weight, symmetric about its own axis, with one
# unambiguous vertex and no crossing edges anywhere.
#
# The TRUNK IS DELIBERATELY KEPT. A first pass dropped it for a pure chevron,
# which looks fine wide open but collapses at the tight end: three narrow Vs
# with no trunk read as six radiating strokes, not as three arms branching. The
# trunk is what makes "one path becomes many" legible at lo, and it is what
# carries the family at 44px.
#
# The trio is RE-KEYED one step, per "the proposed HI should be the MID": mid is
# now an open Y like the lab's hi, lo is a tighter bundle on a long trunk, and
# the new hi splays each V until the tips of neighbouring arms nearly meet, so
# the whole reads as a ring of Vs. Half-angles are evenly spaced 20/42/64 deg.

FORK_N = 3
FORK_R0 = 24                       # trunk base radius, clear of the centre
FORK_MORF = {
    "lo":  dict(r_fork=170, limb=155, half_angle=0.349, weight=30),   # 20 deg
    "mid": dict(r_fork=110, limb=210, half_angle=0.733, weight=30),   # 42 deg
    "hi":  dict(r_fork=44,  limb=265, half_angle=1.117, weight=30),   # 64 deg
}


@glyph("ơ", "emblem_fork", hint="MORF: tight fork on a long trunk -> open Y -> ring of splayed Vs",
       kern_class="wide")
def draw_emblem_fork(pen, r_fork, limb, half_angle, weight):
    """3 Y arms radiating from the centre: a trunk that forks into two limbs.
    The outline walks trunk -> limb A outer -> tip A -> limb A inner -> crotch
    mitre -> limb B inner -> tip B -> limb B outer -> trunk, which is a simple
    closed polygon at every half-angle in the trio.
    Topology: 3 contours x 9 points = 27 points."""
    hw = weight / 2.0
    ca, sa = math.cos(half_angle), math.sin(half_angle)
    # where the trunk's side edge meets the limb's outer edge
    shoulder = r_fork - hw * sa + hw * (1.0 - ca) * ca / sa
    crotch = r_fork + hw / sa                  # inner mitre, on the axis
    ax, ay = r_fork + limb * ca, limb * sa     # limb A tip centre
    for k in range(FORK_N):
        base = math.pi / 2 + 2 * math.pi * k / FORK_N
        ux, uy = math.cos(base), math.sin(base)
        vx, vy = -math.sin(base), math.cos(base)

        def g(x, y):                           # arm-local -> font coordinates
            return (CX + x * ux + y * vx, CY + x * uy + y * vy)

        _poly(pen, [
            g(FORK_R0, hw),                    # trunk base, +side
            g(shoulder, hw),                   # trunk meets limb A outer
            g(ax - hw * sa, ay + hw * ca),     # tip A, outer
            g(ax + hw * sa, ay - hw * ca),     # tip A, inner
            g(crotch, 0.0),                    # crotch mitre
            g(ax + hw * sa, -ay + hw * ca),    # tip B, inner
            g(ax - hw * sa, -ay - hw * ca),    # tip B, outer
            g(shoulder, -hw),                  # trunk meets limb B outer
            g(FORK_R0, -hw),                   # trunk base, -side
        ])

draw_emblem_fork.grid = no_wght(FORK_MORF)


# =====================================================================
# Loved pieces (round 5) — 14 glyphs ported from symbolang-geo.js
# =====================================================================
#
# Geometry lives in foundry/loved_geo.py (pure python port of the JS contract).
# Each piece is fn(p, f), p = (wght-100)/800 (Phase), f = (MORF-100)/800 (Form).
# Unlike the older glyphs these do NOT use 3x3 named grids: how many masters a
# piece needs per axis depends on how nonlinear it is, so each piece declares its
# own master positions (p_div, f_div: positions are k/div). Masters a piece does
# not use are left EMPTY in that master font; varLib reads an empty glyph in a
# non-default master as "missing" (sparse master) and builds that glyph from the
# masters it does have. Old glyphs therefore still ship from their 3x3 only.
#
# Mapping: geo box -100..100 (y down) -> font: x = CX + 3.3 x, y = CY - 3.3 y.
# The y flip mirrors every contour, so winding is fixed per piece (outer = clockwise,
# the TrueType convention); holes keep opposite winding. TrueType fills NONZERO and
# there is no overlap removal, so overlaps stay as drawn (OVERLAP_SIMPLE is set).

LOVED_SCALE = 3.3
LOVED_PUA0 = 0xE100
_LOVED_REV: dict[str, bool] = {}
_LOVED_SIGNS: dict[str, list[int]] = {}


def _area(c):
    return 0.5 * sum(c[i][0] * c[(i + 1) % len(c)][1] - c[(i + 1) % len(c)][0] * c[i][1]
                     for i in range(len(c)))


def _loved_contours(piece, p, f):
    """Font-space contours (x, y, on) for piece at (p, f), winding normalised."""
    def mapped(pp, ff):
        return [[(CX + LOVED_SCALE * x, CY - LOVED_SCALE * y, on) for x, y, on in c]
                for c in LG.PIECES[piece](pp, ff)]
    if piece not in _LOVED_REV:
        ref = mapped(0.5, 0.5)
        first = next(c for c in ref if abs(_area(c)) > 1)
        _LOVED_REV[piece] = _area(first) > 0          # want clockwise = negative (y up)
        ref = [c[::-1] for c in ref] if _LOVED_REV[piece] else ref
        _LOVED_SIGNS[piece] = [0 if abs(_area(c)) < 2 else (1 if _area(c) > 0 else -1) for c in ref]
    cs = mapped(p, f)
    if _LOVED_REV[piece]:
        cs = [c[::-1] for c in cs]
    for i, c in enumerate(cs):                        # a flipped contour interpolates through nothing
        a, ref_sign = _area(c), _LOVED_SIGNS[piece][i]
        if abs(a) > 2 and ref_sign and (a > 0) != (ref_sign > 0):
            raise ValueError(f"{piece}: contour {i} flips winding at p={p:.3f} f={f:.3f}")
    return cs


def _draw_loved(pen, piece, p, f):
    for c in _loved_contours(piece, p, f):
        pen.beginPath()
        for x, y, on in c:
            pen.addPoint((math.floor(x + 0.5), math.floor(y + 0.5)), "line" if on else None)
        pen.endPath()


def _loved(piece, name, hint, p_div, f_div, kern_class="wide"):
    """Register one loved piece. p_div/f_div: masters at k/div along that axis."""
    idx = len([g for g in SYMBOL_REGISTRY if g.name.startswith("sym_")])

    def draw(pen, p, f):
        _draw_loved(pen, piece, p, f)
    draw.__name__ = f"draw_sym_{piece}"
    glyph(chr(LOVED_PUA0 + idx), f"sym_{piece}", hint=hint, kern_class=kern_class,
          point_pen=True)(draw)
    draw.grid = {(pi / p_div, fj / f_div): dict(p=pi / p_div, f=fj / f_div)
                 for pi in range(p_div + 1) for fj in range(f_div + 1)}
    return draw


#        piece    glyph name hint                                                   p  f
draw_sym_tether  = _loved("tether",  "sym_tether",  "Phase: slack -> taut | Form: fat ropes -> hair threads",     2,  2)
draw_sym_elbow   = _loved("elbow",   "sym_elbow",   "Phase: square -> round | Form: square cut -> bevel -> point", 8,  2)
draw_sym_seal    = _loved("seal",    "sym_seal",    "Phase: 0..12 lit circles | Form: jump -> smooth trail",      12, 2)
draw_sym_notch   = _loved("notch",   "sym_notch",   "Phase: bite depth | Form: small teeth -> six-point star",    2,  2)
draw_sym_budA    = _loved("budA",    "sym_budA",    "Phase: one blade -> five | Form: closed -> wide open",       24, 8)
draw_sym_budB    = _loved("budB",    "sym_budB",    "Phase: one leaf -> five | Form: straight -> arched",         24, 2)
draw_sym_fold    = _loved("fold",    "sym_fold",    "Phase: the turn, aligned at both ends | Form: hex -> circle", 8,  2)
draw_sym_chain   = _loved("chain",   "sym_chain",   "Phase: apart -> clasped | Form: hex rings -> round rings",   2,  2)
draw_sym_chainR  = _loved("chainR",  "sym_chainR",  "Phase: apart -> clasped | Form: twist, aligned at both ends", 2,  8)
draw_sym_petals  = _loved("petals",  "sym_petals",  "Phase: petal length | Form: rhombus -> lens",                2,  2)
draw_sym_kaleido = _loved("kaleido", "sym_kaleido", "Phase: flat -> edge-on -> flat | Form: rhombus -> lens",     8,  2)
draw_sym_rings   = _loved("rings",   "sym_rings",   "Phase: close -> spread | Form: hexagon -> circle",           2,  2)
draw_sym_flake   = _loved("flake",   "sym_flake",   "Phase: small hexes grow | Form: hex -> circle",              2,  2)
draw_sym_drift   = _loved("drift",   "sym_drift",   "Phase: scattered -> settled | Form: polygon -> circle",      8,  2)


# =====================================================================
# Finalize registry — copy .grid into GlyphDef.params
# =====================================================================

_POSF = {"lo": 0.0, "mid": 0.5, "hi": 1.0}
for _gdef in SYMBOL_REGISTRY:
    # Old glyphs key their grid by ("lo"|"mid"|"hi", ...); masters are located by
    # float position p, f in 0..1 (wght = 100 + 800 p, MORF = 100 + 800 f).
    _gdef.params = {
        (_POSF.get(k[0], k[0]), _POSF.get(k[1], k[1])): v
        for k, v in _gdef.draw.grid.items()
    }

# Master positions: the union of every glyph's positions, per axis.
P_POS = sorted({k[0] for g in SYMBOL_REGISTRY for k in g.params})
F_POS = sorted({k[1] for g in SYMBOL_REGISTRY for k in g.params})


def draw_notdef(pen):
    pen.moveTo((100, 0));   pen.lineTo((900, 0))
    pen.lineTo((900, 700)); pen.lineTo((100, 700))
    pen.closePath()
    pen.moveTo((200, 100)); pen.lineTo((200, 600))
    pen.lineTo((800, 600)); pen.lineTo((800, 100))
    pen.closePath()


# =====================================================================
# Build
# =====================================================================

def _axis_val(pos):
    """Float position 0..1 -> axis value 100..900 (kept exact enough for k/24)."""
    return round(100 + 800 * pos, 3)


def _base_pos(pos):
    return pos in (0.0, 0.5, 1.0)


def build_master(p_pos, f_pos, style_name, out_path):
    fb = FontBuilder(UPEM, isTTF=True)
    glyph_order = [".notdef"] + [g.name for g in SYMBOL_REGISTRY]
    fb.setupGlyphOrder(glyph_order)
    fb.setupCharacterMap({ord(g.char): g.name for g in SYMBOL_REGISTRY})

    glyphs = {}
    np_ = TTGlyphPen(None)
    if _base_pos(p_pos) and _base_pos(f_pos):
        draw_notdef(np_)
    glyphs[".notdef"] = np_.glyph()
    for g in SYMBOL_REGISTRY:
        params = g.params.get((p_pos, f_pos))
        pen = TTGlyphPointPen(None) if g.point_pen else TTGlyphPen(None)
        if params is not None:          # not in this glyph's master set -> empty (sparse)
            g.draw(pen, **params)
        gl = pen.glyph()
        if g.point_pen and gl.numberOfContours:
            gl.flags[0] |= 0x40         # OVERLAP_SIMPLE: contours overlap on purpose
        glyphs[g.name] = gl
    fb.setupGlyf(glyphs)

    # lsb must equal glyph xMin: with lsb 0 FreeType/Chrome shift every glyph so its
    # ink starts at x=0 (head.flags bit 1 is not set), i.e. left-flush, not centred.
    def _lsb(gl):
        return gl.xMin if gl.numberOfContours else 0
    advances = {g.name: (g.advance, _lsb(glyphs[g.name])) for g in SYMBOL_REGISTRY}
    advances[".notdef"] = (1000, _lsb(glyphs[".notdef"]))
    fb.setupHorizontalMetrics(advances)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT)
    fb.setupNameTable({
        "familyName": FAMILY,
        "styleName":  style_name,
        "psName":     f"{FAMILY}-{style_name.replace(' ', '')}",
    })
    fb.setupOS2(
        sTypoAscender=ASCENT, sTypoDescender=DESCENT,
        usWinAscent=ASCENT, usWinDescent=-DESCENT,
        usWeightClass=max(1, min(1000, round(_axis_val(p_pos)))),
        fsSelection=0x40 if (p_pos == 0.5 and f_pos == 0.5) else 0,
    )
    fb.setupPost()
    fb.save(out_path)
    return out_path


def build_variable_font(out_path, masters_dir, keep_masters=False):
    os.makedirs(masters_dir, exist_ok=True)

    master_paths = {}
    for pp in P_POS:
        for fp in F_POS:
            style = f"W{round(_axis_val(pp))}-F{round(_axis_val(fp))}"
            path = os.path.join(masters_dir, f"m-p{round(_axis_val(pp))}-f{round(_axis_val(fp))}.ttf")
            master_paths[(pp, fp)] = build_master(pp, fp, style, path)
    print(f"  masters: {len(master_paths)} ({len(P_POS)} Phase x {len(F_POS)} Form positions)")

    doc = DesignSpaceDocument()

    axis_w = AxisDescriptor()
    axis_w.tag, axis_w.name = "wght", "Phase"
    axis_w.labelNames = {"en": "Phase"}
    axis_w.minimum, axis_w.default, axis_w.maximum = 100, 500, 900
    doc.addAxis(axis_w)

    axis_m = AxisDescriptor()
    axis_m.tag, axis_m.name = "MORF", "Form"
    axis_m.labelNames = {"en": "Form"}
    axis_m.minimum, axis_m.default, axis_m.maximum = 100, 500, 900
    doc.addAxis(axis_m)

    for pp in P_POS:
        for fp in F_POS:
            s = SourceDescriptor()
            s.path = master_paths[(pp, fp)]
            s.name = f"master_p{pp:.4f}_f{fp:.4f}"
            s.familyName = FAMILY
            s.styleName = f"W{round(_axis_val(pp))}-F{round(_axis_val(fp))}"
            s.location = {"Phase": _axis_val(pp), "Form": _axis_val(fp)}
            doc.addSource(s)

    PHASES = [("Min", 100), ("Low", 300), ("Mid", 500), ("High", 700), ("Max", 900)]
    for style, w in PHASES:
        inst = InstanceDescriptor()
        inst.familyName = FAMILY
        inst.styleName = style
        inst.postScriptFontName = f"{FAMILY}-{style}"
        inst.location = {"Phase": w, "Form": 500}
        doc.addInstance(inst)

    varfont, _, _ = varLib_build(doc)

    # Mark regular, restore name table entries varLib strips
    os2 = varfont["OS/2"]
    os2.fsSelection = (os2.fsSelection & ~0x41) | 0x40
    varfont["head"].macStyle = 0

    # --- STAT table (§1.1) ---
    buildStatTable(varfont, axes=[
        dict(tag="wght", name="Phase", values=[
            dict(value=100, name="Min"),
            dict(value=300, name="Low"),
            dict(value=500, name="Mid", flags=0x2),  # elidable
            dict(value=700, name="High"),
            dict(value=900, name="Max"),
        ]),
        dict(tag="MORF", name="Form", values=[
            dict(value=100, name="Diffuse"),
            dict(value=200, name="Scattered"),
            dict(value=300, name="Open"),
            dict(value=400, name="Relaxed"),
            dict(value=500, name="Balanced", flags=0x2),
            dict(value=600, name="Gathered"),
            dict(value=700, name="Focused"),
            dict(value=800, name="Tight"),
            dict(value=900, name="Unified"),
        ]),
    ], elidedFallbackName="Mid")

    # --- GPOS class-based kerning (§1.2) ---
    kern_classes = {"narrow": [], "medium": [], "wide": []}
    for g in SYMBOL_REGISTRY:
        kern_classes[g.kern_class].append(g.name)

    # Pair matrix: (left_class, right_class) -> kern value
    KERN_VALS = {
        ("narrow", "narrow"): -180, ("narrow", "medium"): -140, ("narrow", "wide"): -100,
        ("medium", "narrow"): -100, ("medium", "medium"):  -60, ("medium", "wide"):    0,
        ("wide",   "narrow"):  -60, ("wide",   "medium"):    0, ("wide",   "wide"):    0,
    }

    from fontTools.feaLib.builder import addOpenTypeFeaturesFromString

    # Generate kern feature code
    fea_lines = []
    for cls_name, glyphs in kern_classes.items():
        if glyphs:
            fea_lines.append(f"@kern_{cls_name} = [{' '.join(glyphs)}];")
    fea_lines.append("feature kern {")
    for (lc, rc), val in KERN_VALS.items():
        if val != 0:
            fea_lines.append(f"  pos @kern_{lc} @kern_{rc} {val};")
    fea_lines.append("} kern;")
    fea_code = "\n".join(fea_lines)
    addOpenTypeFeaturesFromString(varfont, fea_code)

    VERSION  = f"Version {VERSION_STR}"
    FULLNAME = f"{FAMILY} Mid"
    PSNAME   = f"{FAMILY}-Mid"
    UNIQUEID = f"{VERSION_STR};NONE;{PSNAME}"
    varfont["head"].fontRevision = float(VERSION_STR)
    for nid, val in [(3, UNIQUEID), (4, FULLNAME), (5, VERSION),
                     (16, FAMILY), (17, "Mid"), (25, FAMILY)]:
        varfont["name"].setName(val, nid, 1, 0, 0)
        varfont["name"].setName(val, nid, 3, 1, 0x409)

    os.makedirs(os.path.dirname(os.path.abspath(out_path)) or ".", exist_ok=True)
    varfont.save(out_path)

    if not keep_masters:
        shutil.rmtree(masters_dir, ignore_errors=True)

    return out_path


def main():
    ap = argparse.ArgumentParser(description="Build the SymbolLang 0.6 variable font.")
    ap.add_argument("-o", "--output", default="fonts/SymbolLang.ttf",
                    help="output .ttf path (default: ./fonts/SymbolLang.ttf)")
    ap.add_argument("--masters-dir", default=None,
                    help="where to write the 9 intermediate master TTFs "
                         "(default: a temp directory, cleaned up after build)")
    ap.add_argument("--keep-masters", action="store_true",
                    help="keep the intermediate master TTFs after building")
    args = ap.parse_args()

    masters_dir = args.masters_dir or tempfile.mkdtemp(prefix="symbolang_masters_")
    print(f"Building SymbolLang 0.6 -> {args.output}")
    print(f"Masters dir: {masters_dir} (keep={args.keep_masters or bool(args.masters_dir)})")

    keep = args.keep_masters or bool(args.masters_dir)
    build_variable_font(args.output, masters_dir, keep_masters=keep)

    vf = TTFont(args.output)
    print("\nAxes:")
    for a in vf["fvar"].axes:
        lbl = vf["name"].getDebugName(a.axisNameID)
        print(f"  {a.axisTag}  {lbl!r:<8}  {a.minValue} / {a.defaultValue} / {a.maxValue}")
    print(f"Instances: {len(vf['fvar'].instances)} named")
    print(f"Glyphs ({len(vf.getGlyphOrder())-1}): {vf.getGlyphOrder()[1:]}")
    print(f"Size: {os.path.getsize(args.output)} bytes")


if __name__ == "__main__":
    sys.exit(main())
