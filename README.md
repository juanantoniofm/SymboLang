# SymboLang 0.6

A parametric, two-axis variable TTF that encodes a 13-symbol visual language for systems, flows, and identities. Type a letter, get a glyph; move the sliders, change its state.


## What it is

- **13 primitives** mapped to ASCII letters: `N S E W` (directional triangles), `H` (hex node), `D` (dots), `C` (chevron), `A` (arc), `Q` (quad), `G` (grid), `M` (metrics), `R` (relay), `B` (bowtie). Both cases map to the same glyphs.
- **Two axes**, both `100..900`:
  - `wght` — UI label **Phase** — state intensity (dormant → saturated).
  - `MORF` — UI label **Form** — structural mode (diffuse → unified).
- **9 masters** on a 3×3 grid, **5 named instances** along Phase (Min / Low / Mid / High / Max) at Form=500.
- **One file**, about 100 KB, 41 glyphs.

![Sample Minimumns](public/imgs/sample_min.png)
![Sample Maximums](public/imgs/sample_max.png)

## Playground

`public/playground.html`: compose pieces, patterns, emblems, letters, text and photos on a hex lattice. **Surprise me** follows the design rules (`docs/design-rules/`); **Rules** shows the controls. **Save image** downloads a 2x PNG; **Export** also gives SVG and HTML. Compositions are kept in the browser, and **Copy link** shares one (your own photos are not in the link).

## Build

Everything runs in Docker (no host Python or Node).

```bash
make fondue   # rebuild public/fonts/SymbolLang.ttf from foundry/build_symbolang.py
make proof    # font proof sheets and the emblem gate, into archive/proof/
make dist     # production site into dist/ (minified, content-hashed)
make up       # dev site from public/ on http://localhost:8087
```

The 9 intermediate masters land in `foundry/masters/` (git-ignored).

## Use

Any host that supports variable fonts (modern browsers, Figma, Illustrator, InDesign, macOS Font Book 2022+).

```css
@font-face {
  font-family: 'SymbolLang';
  src: url('fonts/SymbolLang.ttf') format('truetype-variations');
}
.mark {
  font-family: 'SymbolLang';
  font-size: 240px;
  font-variation-settings: 'wght' 700, 'MORF' 500;
}
```

Write `HCH` and style it — you get a node-flow-node mark. See `foundry/GUIDE.md` for composition patterns and identity-design ideas.

You can mix and match glyphs to create new ones.

![Mix and match](public/imgs/mix_and_match.png)

## Files

| File | Purpose |
|------|---------|
| `public/fonts/SymbolLang.ttf` | The current font. `SymbolLang_v0.6.ttf` is the 0.6 snapshot; older versions stay beside it. |
| `foundry/build_symbolang.py` | Foundry script. Reproduces the font from scratch. |
| `foundry/SPEC.md` | Technical spec, current state, known edge cases. |
| `foundry/GUIDE.md` | Designer-facing guide. |
| `public/js/symbolang-geo.js` | Piece geometry, single source (ES module). `foundry/loved_geo.py` is its Python port. |
| `public/js/playground.js`, `public/js/play/` | The playground. |
| `docs/design-rules/` | Design rules (`rules.yaml`), their build and tests (`run.sh test`, `run.sh build`). |
| `scripts/dist.mjs` | Production build (esbuild), run by `make dist`. |
| `README.md` | This file. |

## Status

Release 0.6. Licence to be decided. Font and foundry script are stable and tested. The 3×3 master grid renders cleanly at all corners and interpolates smoothly in between. See `SPEC.md` for the pending items (notably a few hand-tuned parameter tables that are brittle if new masters are added).

## License

TBD.

## Production build and deploy

`make dist` writes `dist/` (git-ignored): every JS and CSS file minified and renamed with a content hash (`site.3f2a1c.js`), HTML rewritten to match, fonts and images copied unchanged. `public/` stays the readable source for development. Because a changed file gets a new name, browsers never serve a stale copy after a deploy.

The server still serves `./public`. To switch it to the production build, on alpaca01 after `git pull`:

```bash
make dist
# docker-compose.yml on the server: change the volume
#   - ./public:/usr/share/nginx/html:ro   ->   - ./dist:/usr/share/nginx/html:ro
docker compose up -d
```

Recommended nginx headers:

```nginx
location ~* \.[A-Z0-9]{8}\.(js|css)$ { add_header Cache-Control "public, max-age=31536000, immutable"; }
location / { add_header Cache-Control "no-cache"; }          # html: always revalidate
location /fonts/ { add_header Cache-Control "no-cache"; }    # same file name across releases
```

After the switch, run `make dist` on every deploy, or the server serves the old `dist/`.

## Releasing

1. Bump the version: `VERSION_STR` in `foundry/build_symbolang.py` (name IDs 3 and 5, head.fontRevision), the labels in `public/*.html` and the title of this README.
2. `make fondue`, then copy `public/fonts/SymbolLang.ttf` to `public/fonts/SymbolLang_vX.Y.ttf`. Keep older versioned files; add the link to `public/downloads.html`.
3. `make dist` and check the site from `dist/`.
4. `git status`: only intended files. Commit and push.
5. On alpaca01: `git pull`, then `make dist` and `docker compose up -d` if the server serves `./dist` (see above).
