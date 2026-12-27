# SymbolLang — Spec

## Project

Variable TTF font. 41 glyphs: 15 symbolic primitives mapped to ASCII letters, 12 emblems mapped to Latin-1/Latin-Extended precomposed characters, and 14 "loved pieces" in the Private Use Area (U+E100..). Two axes: `wght`/"Phase" (100–900) and `MORF`/"Form" (100–900). **Two axes only: weight is not an axis**; stroke thickness is fixed per glyph. Old glyphs: 9 masters on a 3×3 grid. Loved pieces: per-glyph master sets (see below). Built with fontTools `FontBuilder` + `varLib.build`.

## Version History

| Version | Notes |
|---------|-------|
| v4 | Static, single weight |
| v5 | Variable font, dual-axis |
| v5.2 | Stable 12 primitives |
| v5.3 | +Bowtie (B), 13 primitives |
| v6 | Registry refactor, STAT table, GPOS kerning |
| v6.1 | +6 emblems (MORF-only trios), 21 glyphs |
| v6.2 | +3 lab emblems (Interfere, Knot, Counterpoise), 24 glyphs, font version 5.001 |
| v6.3 | +3 lab emblems (Fracture, Torsion, Fork), 27 glyphs, font version 5.002 |
| **v6.4** | **Current.** +14 loved pieces (U+E100..U+E10D), 41 glyphs, font version 5.003. Sparse per-glyph masters. hmtx lsb now equals glyph xMin (see Known Issue 11) |

## Build

Script: `foundry/build_symbolang.py`

```
python build_symbolang.py                          # -> ./fonts/SymbolLang.ttf
python build_symbolang.py -o path/Font.ttf         # custom output
python build_symbolang.py --keep-masters           # keep 9 master TTFs
make fondue                                        # standard build target
make proof                                         # emblem proof sheet -> archive/proof/emblems.html
python foundry/proof_loved.py                      # loved pieces proof -> archive/proof/loved.html (font embedded)
```

### Architecture

Glyph registration uses `@glyph()` decorator → `SYMBOL_REGISTRY` list of `GlyphDef` dataclasses. Single touch point per glyph: draw function + parameter grid + metadata (`char`, `name`, `hint`, `advance`, `kern_class`).

Parameter grids are attached after the function as `draw_fn.grid`, a dict keyed by all 9 `(wght_pos, morf_pos)` pairs. Two helpers build degenerate grids: `no_morf(wght_params)` for wght-only glyphs and `no_wght(morf_params)` for MORF-only glyphs.

## Axes

| Tag | Label | Range | Default |
|-----|-------|-------|---------|
| wght | Phase | 100–900 | 500 |
| MORF | Form | 100–900 | 500 |

### STAT Named Stops

**Phase (wght):** Min(100), Low(300), Mid(500), High(700), Max(900)

**Form (MORF):** Diffuse(100), Scattered(200), Open(300), Relaxed(400), Balanced(500), Gathered(600), Focused(700), Tight(800), Unified(900)

## Glyphs (27)

| Char | Name | Phase controls | Form controls | Kern class |
|------|------|---------------|---------------|------------|
| N/S/E/W | tri_n/s/e/w | squat→spike | — | narrow |
| H | hex | stroke width (no effect at Form 100) | vortex→single, and stroke weight | wide |
| D | dots | fine→bold dots | loose→tight spacing | narrow |
| C | chevron | thin→thick | flat→sharp | medium |
| A | arc | pipe→bridge | uniform→bulged | medium |
| Q | quad | skew L→R | sharp→rounded | wide |
| G | grid | — | fine→bold dots (4×4 count and spacing are fixed) | narrow |
| M | stack | flat→tall | aligned→wavy | wide |
| R | relay | wide gap→converged | blunt→sharp | medium |
| B | bowtie | pinched→open | closed→valve gap | medium |
| P | pulse | thin rings→filled | center-dominant↔equal↔edge-dominant | wide |
| L | lens | thin rings→filled | center-wide↔circular↔edge-wide | wide |

**Axis liveness.** This table is the source of truth for the website's specimen
copy, so "—" means the axis genuinely drives no geometry, not merely that it is
uninteresting. Verified against the parameter grids in `build_symbolang.py`:
N/S/E/W ignore Form (`no_morf`); G ignores Phase; all 12 emblems ignore Phase
(`no_wght`). Every other primitive is live on both axes. One soft case: H is
live on Phase only above Form 100 — see Known Issue 1.

### Emblems (12) — MORF-only trios

Radially symmetric arrangements of simple elements. These **ignore the Phase axis
entirely**: the three MORF masters are replicated across all three wght positions via
`no_wght()`, so an emblem looks identical at Phase 100 and Phase 900. Element counts
(bars, blades, dots, rings) are constant across each trio — only coordinates, sizes and
angles move — which is what keeps the three masters point-compatible for `varLib`.

| Char | Name | Phase controls | Form controls | Kern class |
|------|------|---------------|---------------|------------|
| ò U+00F2 | emblem_bars | — | swirl→radial spokes→crossed star | wide |
| ó U+00F3 | emblem_blades | — | overlapping chain→pinwheel→open blades | wide |
| ô U+00F4 | emblem_rosette | — | dense overlap→lens slivers→loose ring | wide |
| ö U+00F6 | emblem_corona | — | fine rays→dashed rings→inner sunburst | wide |
| ǒ U+01D2 | emblem_halftone | — | dense core→even→dense rim | wide |
| œ U+0153 | emblem_rays | — | long rays + solid hub→short rays + hollow hub | wide |
| õ U+00F5 | emblem_interfere | — | beat lozenges→rhomboid lattice | wide |
| ø U+00F8 | emblem_knot | — | three separate loops→interlaced braid | wide |
| ō U+014D | emblem_counterpoise | — | rising dominant→woven parity→falling dominant | wide |
| ŏ U+014F | emblem_fracture | — | solid hexagon→cracked→six shards, open void | wide |
| ő U+0151 | emblem_torsion | — | hooked anticlockwise→lean→hooked clockwise | wide |
| ơ U+01A1 | emblem_fork | — | tight fork on a long trunk→open Y→ring of splayed Vs | wide |

The last six were promoted from `foundry/lab/emblem-lab.html`.

Point budget per master: bars 96, blades 48, rosette 144, corona 288, halftone 288,
rays 88, interfere 56, knot 108, counterpoise 18, fracture 18, torsion 60,
fork 27 (1239 total).

## Loved pieces (14) — round 5

Source of truth: `public/js/symbolang-geo.mjs` (contract). Python port: `foundry/loved_geo.py`
(`PIECES`, fn(p, f) -> contours of `(x, y, on)`), registered in `build_symbolang.py` through
`_loved()` with `@glyph(..., point_pen=True)`. p = (wght−100)/800, f = (MORF−100)/800.
Geo box −100..100 (y down) → font `x = 500 + 3.3 x`, `y = 350 − 3.3 y`. Winding is fixed per
piece after the flip (outer clockwise, holes opposite); the build raises if any contour flips
winding at any master. Contours overlap on purpose (nonzero fill, no overlap removal);
the OVERLAP_SIMPLE flag is set on every loved glyph.

**Sparse masters.** Global master positions are the union of every glyph's positions
(25 Phase × 9 Form = 225 master fonts). A glyph is drawn only in its own master set; elsewhere
it is an empty glyph, which varLib reads as "missing" and builds from the masters present.
Old glyphs still ship from their 3×3 only. Each loved piece declares `p_div, f_div`: masters at k/div.

| Char | Glyph | Phase | Form | Phase masters | Form masters | Points |
|------|-------|-------|------|---------------|--------------|--------|
| U+E100 | sym_tether | slack → taut | fat ropes → hair threads | 3 | 3 | 246 |
| U+E101 | sym_elbow | square → round | square cut → bevel → point | 9 | 3 | 22 |
| U+E102 | sym_seal | 0..12 circles lit (ramps between counts) | jump → smooth trail | 13 (k/12) | 3 | 96 |
| U+E103 | sym_notch | bite depth | small teeth → six-point star | 3 | 3 | 24 |
| U+E104 | sym_budA | one blade → five | closed → wide open | 25 (k/24) | 9 | 20 |
| U+E105 | sym_budB | one leaf → five | straight → arched | 25 (k/24) | 3 | 110 |
| U+E106 | sym_fold | the turn, aligned at both ends | hex → circle | 9 | 3 | 216 |
| U+E107 | sym_chain | apart → clasped | hex rings → round rings | 3 | 3 | 288 |
| U+E108 | sym_chainR | apart → clasped | twist, aligned at both ends | 3 | 9 | 288 |
| U+E109 | sym_petals | petal length | rhombus → lens | 3 | 3 | 128 |
| U+E10A | sym_kaleido | flat → edge-on → flat | rhombus → lens | 9 | 3 | 128 |
| U+E10B | sym_rings | close → spread | hexagon → circle | 3 | 3 | 72 |
| U+E10C | sym_flake | small hexes grow | hex → circle | 3 | 3 | **756** |
| U+E10D | sym_drift | scattered → settled | polygon → circle | 9 | 3 | 120 |

Codepoints are a technical default (PUA, in the order the contract lists the pieces); rename freely.
Kern class: wide. No ligatures: `//tether`-style names would need Latin lowercase glyphs the font does not have.

**Why more than 3 masters.** Linear interpolation of 3 masters per axis collapses anything
that rotates or switches on at a threshold. Measured (raster XOR against the geometry, worst
case over a fine test grid, 3 → chosen masters): fold 31% → 2%, kaleido 45% → 3%, chainR (Form)
58% → 3%, drift 33% → 3%, budA/budB (Phase) 200% → ≤7%. Linear and exact on 3×3: tether, notch,
chain, petals, rings, flake. Elbow: 3 masters are fine on raster, 9 chosen to follow the kink at R = 18.

**Deliberate deviations from the JS.** (1) rings and flake draw hex↔circle as 6 on-curve + 6
off-curve points (control placed so the curve passes the JS edge-midpoint sample; still exactly
linear in Form); the JS uses 24 polyline samples. (2) seal circles are 8 off-curve points
(quadratic circle, 0.15% error) instead of a 20-gon. (3) Seal's lit count is a step function in
Phase; a font cannot step between masters, so between counts k/12 the next circle grows
smoothly. At Phase = k/12 it is exactly the geometry. (4) budA/budB Phase masters sit on k/24,
not on the exact clamp thresholds (0.23, 0.38, 0.46, 0.62, 0.85); the error is a few font units.

**Budget.** SPEC's 400 points per glyph per master holds for 13 of 14. **sym_flake is 756**
(7 rings × 2 contours × 12 + 49 hexes × 12). With 12 points per round shape that is the floor
without losing the hex corners. Per-glyph gvar data (bytes): tether 3442, elbow 466, seal 7354,
notch 214, budA 11890, budB 13014, fold 7942, chain 2614, chainR 7080, petals 1750, kaleido 4950,
rings 902, flake 9000, drift 6176. Font file: 19.4 KB → 101 KB (TTF, uncompressed).

## GPOS Kerning

Static class-based kerning. Three width classes:

| Left \ Right | Narrow | Medium | Wide |
|-------------|--------|--------|------|
| Narrow | -180 | -140 | -100 |
| Medium | -100 | -60 | 0 |
| Wide | -60 | 0 | 0 |

## Compositions

| Name | Formula | Axis coords |
|------|---------|-------------|
| Span | A·H·H | Arc(700,600) + Hex(800,900) |
| Stream | D·H | Dots(700,500) + Hex(100,900) |
| Ingress | E·H | Tri(500,500) + Hex(200,900) |
| Intercept | R·D | Relay(500,700) + accent dot |
| Observe | Q·G | Quad(500,800) + Grid(300) |
| Accelerate | C·C | Chevron(300,500)→(800,800) |

## Known Issues

1. **Hex stroke floor at low MORF** — innermost ring stroke clamped to 15 to prevent inversion. Brittle if new masters added. Consequence worth knowing: `HEX_STROKE` is 15 at every Phase position when Form is at 100, so **Phase drives nothing on H at Form 100** — a user sweeping Phase there sees a completely static glyph. Deliberate, but it reads as a dead control on a specimen page.
2. **Quad coincident points at radius=0** — renders fine but theoretically fragile for hinters.
3. **Stack bottoms hand-authored** — aesthetic choice, not algorithmic.
4. **Emblems are inert on the Phase axis** — deliberate (they are MORF-only trios), but
   a user sweeping Phase with an emblem on screen sees nothing happen. If Phase should
   ever drive them, each emblem needs a real 3×3 grid, not `no_wght()`.
5. **Emblem overlap relies on non-zero winding** — at low MORF, `emblem_blades` and
   `emblem_rosette` elements overlap heavily and `emblem_corona`'s inner ring self-overlaps
   at the centre. Correct in every renderer that honours non-zero fill, but the outlines
   are not booleaned, so a naive overlap-removal pass would change the silhouette.
6. **TrueType fills NONZERO and this build has no overlap-removal step.** This is
   the trap for whoever adds the next emblem. `skia-pathops` / `removeOverlaps`
   cannot be used here: they produce a different point count per master, which
   destroys varLib point compatibility, and there is no `cu2qu`/boolean stage in
   the pipeline. So any design whose look depends on contours crossing — anything
   authored `fill-rule="evenodd"`, which is most of the lab concepts — must be made
   nonzero-safe **by construction, at constant point count**. Two patterns are in
   use and both are exact:
   - **Opposite winding** (`emblem_counterpoise`, `emblem_interfere`): wind one
     shape family +1 and the other −1. Each family fills on its own (−1 is just as
     nonzero as +1) while every overlap between the two sums to 0 and opens as a
     hole — identical to the evenodd render, at zero extra points. Only valid when
     shapes *within* a family never overlap each other, and only for two families:
     three families would need `s_i + s_j = 0` for every pair, which is impossible.
   - **Real interlace** (`emblem_knot`): build the over/under as actual geometry.
     Each ring is cut into arcs with gaps sitting on the crossings where it passes
     under, so no two contours overlap at all.
   A naive port of an evenodd concept will compile fine and fill as a solid blob.
   `make proof` now gates on this: it instantiates the **compiled** font at 11 MORF
   values and scanline-compares true nonzero fill against evenodd fill for every
   emblem in `EVENODD_EQUIVALENT`, failing on any disagreement. It reads contour
   directions exactly as shipped — do NOT normalise winding by nesting depth when
   checking these, as that erases the deliberate opposite winding and reports false
   failures. `make proof` also writes `archive/proof/nonzero.html`, which embeds the
   compiled font so the browser's own TrueType rasteriser draws each emblem.
   The gate is what caught `emblem_knot` welding into a clover at 11% of its area.
7. **`emblem_knot` travel is capped below the lab drawing.** Past roughly 60% of
   the way from lo to the lab's hi state, each ring pair starts crossing at **four**
   points instead of two — the loops begin to thread through each other. Four
   crossings need four gaps per ring, which cannot share a topology with the
   two-gap lo/mid states, and constant contour/point count across the trio is
   non-negotiable for varLib. hi therefore stops inside the two-crossing regime:
   the rings still genuinely overlap and the braid is real, it just travels less
   far than the lab art. Going further means committing all three states to a
   four-gap layout (5 arcs per ring) and re-deriving the over/under assignment.
   Related: lo carries 85% of the mid gap width even though nothing overlaps there
   (`KNOT_LO_GAP`), because the rings begin to touch partway from lo to mid while
   an interpolated gap is still only half open. That leaves a small visible notch
   in each loop at MORF 100 — deliberate, and the price of a clean gate.
8. **`emblem_fork` deviates from a literal re-key, on purpose.** The brief asked
   for the lab's hi (half-angle ~36.6 deg) to become the new mid, with lo chosen to
   keep the trio evenly spaced — which works out at ~10 deg. At 10 deg a V is not a
   V: the two limbs are nearly parallel and the mitred crotch shoots far out, giving
   the thin slot that made the lab drawing "look strange" in the first place. The
   trio is therefore evenly spaced at 20/42/64 deg, putting mid a few degrees wider
   than the lab's hi and keeping every state an unambiguous fork. The trunk was also
   kept rather than reduced to a bare chevron: three narrow Vs with no trunk read as
   six radiating strokes, and the trunk is what carries the family at 44px.
9. **Emblem char mapping is provisional** — ò/ó/ô/ö/ǒ/œ/õ/ø/ō/ŏ/ő/ơ were picked as available
   single precomposed codepoints, not for semantic fit. Parked with the user.
10. **Standard sliders** — MORF is custom axis; consider mapping to standard OT axes (wdth, opsz) for broader app support.
11. **hmtx lsb was 0 for every glyph** (pre-v6.4). `FontBuilder` wrote `(advance, 0)` while glyph
    xMin was 170..520, and `head.flags` bit 1 is not set, so FreeType/Chrome shifted every glyph
    until its ink started at x = 0: left-flush instead of centred in its 1000-unit advance
    (measured with canvas `measureText`: H ink 0..484 instead of 258..742). The build now writes
    lsb = xMin for all glyphs. Existing glyphs therefore move right on screen; any page that
    compensated with a negative offset must drop it.
12. **Sparse masters need the default master complete.** A glyph must be non-empty at (500, 500);
    varLib only treats empty non-default glyphs as missing when the default glyph has contours.
13. **Old glyphs drift by at most 1 font unit** against the previous build (gvar delta rounding
    with the larger master list). Topology and advances identical.
