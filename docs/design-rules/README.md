# Design rules

A small data language for design knowledge, and a generator that builds compositions by choosing which rules to follow. It drives **Surprise me** in the playground (`public/playground.html`; the controls are behind the **Rules** button). Code: `public/js/play/`. Rules: author them in **`rules.yaml`** (the single source of truth, human edited). `docs/design-rules/run.sh build` validates it and writes `rules.json` here and the browser copy `public/js/play/rules.json` (the browser keeps loading JSON). A test fails if the YAML and the JSON disagree.

Run tests / analysis in Docker (node 24.24.0): `docs/design-rules/run.sh test`, `docs/design-rules/run.sh analyse`.

## 1. The language

A **rule** is a YAML mapping (shown as JSON in the browser) with a measurable claim and, optionally, a recipe to build it.

| field | meaning |
|---|---|
| `id`, `name`, `family` | kebab id, short title, group |
| `meaning` | why it works visually (prose, shown in the Rules panel) |
| `mined` | what the shipped starters / classic Surprise showed (evidence) |
| `params` | `{name: {min, def, max, step?}}` or `{oneOf: [...]}`. Sampled once per generation |
| `select` | up to two variables bound to layers: `{"a": "role=bg", "b": "role=hero,sym>=6"}` |
| `quantifier` | `any` (default: best binding counts) or `all` (worst counts) |
| `measure` | expression returning a number; `NA` means "does not apply to this binding" |
| `want` | `{min?, max?, soft?}`, expressions; satisfaction = 1 inside, falling linearly to 0 over `soft` |
| `weight` | importance in the score |
| `gen` | list of ops (below) that build a composition meant to satisfy the rule; `when` guards an op |

**Expressions**: numbers, names, calls, `+ - * / %`, comparisons, `&& || !`. No eval; names are params, bound variables, or composition fields (`inkShare`, `balance`, `mirrorX`, ...).
**Selectors**: `field op value`, comma separated (`ang>=0.7,groupSize>=3`); value may be `$param`.

### Measuring functions

Layer features (call as `f(a)`): `ang` (angularity), `sym` (rotational symmetry order), `cov` (ink / bounding box), `grain` (mean element size relative to the canvas), `aspect`, `ink` (area share of canvas), `span`, `lat` (distance to nearest lattice point, in steps), `q15`, `size`, `rot`, `op`, `lum`, `hue`, `contrast` (WCAG ratio vs. what is behind), `groupSize`, `spacingCV`, `masked`, `photo`, `x`, `y`.
Pairs: `silDist(a,b)`, `offset(a,b)` (turn of b relative to a, modulo a's symmetry period), `centerDist`, `sizeRatio`, `sameRef`, `hueDiff`, `lumDiff`, `overlap`. Misc: `step(x, s)` distance to nearest multiple of `s`, `rotDev(s)`, `abs min max clamp mod if sqrt log2 pow round`.
Composition: `inkShare`, `overlapShare`, `occupancy`, `balance`, `heroDominance`, `margin`, `silhouettes`, `colors`, `accentShare`, `latShare`, `mirrorX/Y`, `turn180`, ...

Definitions that matter:
- **angularity** = (turning angle summed over corners > 25 deg) / (total turning angle), over the shape's polygons. 1 = straight edges and corners, 0 = smooth curve. Scale free.
- **coverage** = ink area / bounding-box area. **grain** = sqrt(ink area / connected pieces) * size / canvas short side.
- **symmetry order**: largest n in 12, 8, 6, 4, 3, 2 for which a bitmap rotated by 360/n overlaps itself above 88%.
- Ink area, symmetry and the world raster come from 64x64 bitmaps of the drawn polygons; glyphs (emblems, letters) come from `glyph-data.js`, measured offline from the font (`glyphs.py`, a snapshot of `SymbolLang.ttf`; regenerate if the font changes).
- Roles are assigned, not declared: `bg` (patterns, full-canvas panels/photos), `hero` (largest ink among the rest), `accent` (other), `text`. A photo masked by a glyph takes the glyph's shape.

### Generation ops

`frame`, `role` (declare/refine the hero or bg: `kinds`, `where` on shape features, `size`, `at`, `rot`, `color`, `cover`), `array` (line or ring of one rounded shape at equal spacing), `twin` (copy turned by an angle in another colour), `nest` (concentric scaled copies), `maskphoto` (heavy glyph as window on a photo), `mirror`, `snap` (to lattice), `fit` (scale to reach a measured band, keep a margin).
Role constraints from several rules add up (all `where` clauses must hold), so rules combine instead of overwriting each other.

### How a generator picks rules

1. A **ruleset** is `{base: [...], rules: [...], k: [min, max]}`. Base rules are always followed.
2. Pick `k` rules from `rules` at random. Pinned rules ("keep") are always in; banned ("drop") never.
3. **Avoid**: each chosen, unpinned rule is skipped with probability p (so you can see what breaking it looks like).
4. Sample each followed rule's params, build 24 candidates (ops sorted frame, roles, relations, mirror, snap, fit), check every followed rule on each, keep the best weighted score.
5. Report: all rules are measured on the result (followed, base, skipped, "met by accident").
Same seed and same choices give the same result.

### Group and adjacency primitives (added after the owner's steering round 1)

Usable in `measure`, in `select.where` (a guard that filters pair/single bindings) and in `gen` `when` guards (there `hero`, `bg`, `accent` name the layers of the plan so far):
- `group(a)` the look-alikes of a (same shape, size within 3%); `count(g)` its length.
- `adjacent(a,b)` 1 if the boxes overlap, touch, or are within 10% of the smaller box.
- `visible_overlap(a,b)` share of the smaller layer's ink that overlaps the other's, ignoring cells hidden by an opaque layer drawn above both.
Rewritten with them: `equidistant-array` (`if(count(group(a)) >= 3, spacingCV(a), NA)`), `silhouette-distinct` (`where: adjacent(a, b)`), `twin-hue` (`where: visible_overlap(a, b) > 0.1`). `nest-ratio` still uses `centerDist` because nested shapes are often hollow, so ink overlap would not detect them.

### Changes after the Codex review (DSL notes)

- `NA` is now a unique value (only valid in `measure`; rejected in `want`). Computed garbage (NaN, `1/0`, `x%0`) is an **error** that fails the rule (sat 0), never "does not apply". `if(c,a,b)` is lazy.
- New layer fields: `sixfold` (1 when symmetry order is divisible by 6; 8 is not), `vis` (visible share of a masked layer). New pair function `turn(a,b)` (plain turn in degrees). `six-fold-harmony` now selects `sixfold=1` and uses `step(turn(a,b),30)`.
- `cov`, `ink` of a masked layer are **visible** values: mask shape AND the target (photo/panel) must both have ink. Items with opacity < 0.03 are not layers.
- `contrast(a)` for the hero composites the lower layers cell by cell (photos as mid grey) instead of using the doc backdrop or a constant.
- `spacingCV` is the variation of minimum-spanning-tree edge lengths of the group (two far-apart pairs no longer score 0).
- Pinned rules (keep) are hard: the generator draws up to 8x more candidates until all pins are met; if none is, `result.unsatisfied` lists them and the Rules panel says "could not satisfy". Known limit: symmetry order is a thresholded bitmap overlap (88%), treat it as an estimate.

## 2. Rules (19) and rulesets (5)

See `rules.json`; every rule has `meaning` and (where there is evidence) `mined`.
Base (in most rulesets): hero-dominance, ink-band, breathing-room, centre-of-mass, value-contrast, silhouette-economy.
Owner's examples: **equidistant-array** (round things, equal spacing: `spacingCV <= cv`), **angle-curve-contrast** (`|ang(bg) - ang(hero)| >= g`, either layer angular), **grain-ratio** (fine texture, bold subject), **glyph-mask-photo** (`cov >= c`), **related-turn** (twin offset on the 15 degree grid, not 0), **six-fold-harmony** (sym multiple of 6, offset 0 or 30), **twin-hue**.
Mined / added: nest-ratio (1.5 to 3), silhouette-distinct, lattice-anchor, rotation-alphabet, palette-economy, mirror-axis.
Rulesets: poster, contrast, turn, lattice, wild.

## 3. What the analysis found (`run.sh analyse`)

- The ten shipped starters have ink share 0.02 to 0.06 (card: 0.31), 1 to 2 colours, rotations on the 15 degree grid, 5 of 10 mirror-symmetric (0.84 to 1.0), logos nest at ratios 2.0 to 2.5.
- Classic 'Surprise me' (no rules, 200 draws): ink share median 0.03, 3x3 occupancy median 0.22, overlap 0.00, median 4 distinct silhouettes (starters: 1 to 3), no shared centres. Small share is not the defect (starters are small too); the defect is unrelated layers (no overlap, no shared centre, too many shapes).
- Shapes: angularity ranges from seal 0.00 and currents 0.37 to notch, tessera, cubes 1.00. Six-fold symmetry: notch, fold, flake (some params), rings (12). Glyph coverage: D, Q, M, H and the Ŏ emblem are high (above 0.6); most emblems are under 0.3, so they make poor photo masks.
- No saved owner compositions were available (they live in the owner's browser storage), so only the starters were mined.

## 4. Open questions for a steering discussion

1. Is "angularity" (turning share in corners) the right measure of angle vs curve, or should straight length share count too?
2. Should rules be allowed to conflict on purpose (a rule that says "break rule X")? Today 'avoid' only skips.
3. Rules are scored with a soft linear falloff. Is a pass/fail plus a weight clearer in the Why panel?
4. The base rules are my guess at "not weak". Which of them would the owner delete?
5. 'Keep' and 'drop' are stored in this browser only. Should they be exported as a ruleset the owner edits by hand?
6. Roles are inferred (largest ink = hero). Should compositions be able to declare roles instead?
7. Rules for text, panels and multi-photo layouts are missing; are they in scope?
8. Photo masks: the thin emblems make bad masks. Restrict to heavy letters, or add thicker emblems?
9. Which of the generated shapes are "good" is my judgement from thumbnails. A 'like' button that feeds rule weights would learn from the owner instead.
10. Should the DSL live in its own repo/spec with a version number before Codex review freezes it?
