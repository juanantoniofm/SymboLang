#!/usr/bin/env python3
"""Trace archive/emblems/*.png (black on white) to SVG with potrace.

Output: <out>/<name>.svg, viewBox 0 0 SIZE SIZE, y-down, single filled path.
"""
import argparse
from pathlib import Path

import numpy as np
import potrace
from PIL import Image


def path_data(plist) -> str:
    d = []
    for curve in plist:
        s = curve.start_point
        d.append(f"M{s.x:.2f},{s.y:.2f}")
        for seg in curve.segments:
            if seg.is_corner:
                d.append(f"L{seg.c.x:.2f},{seg.c.y:.2f}L{seg.end_point.x:.2f},{seg.end_point.y:.2f}")
            else:
                d.append(
                    f"C{seg.c1.x:.2f},{seg.c1.y:.2f} {seg.c2.x:.2f},{seg.c2.y:.2f} "
                    f"{seg.end_point.x:.2f},{seg.end_point.y:.2f}"
                )
        d.append("Z")
    return "".join(d)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default="archive/emblems")
    ap.add_argument("--out", default="archive/emblems/svg")
    ap.add_argument("--turdsize", type=int, default=8, help="drop specks smaller than N px")
    ap.add_argument("--alphamax", type=float, default=1.0, help="corner threshold (0 = all corners)")
    ap.add_argument("--opttolerance", type=float, default=0.4)
    a = ap.parse_args()

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    files = sorted(Path(a.src).glob("*.png"))
    for f in files:
        im = Image.open(f).convert("L")
        w, h = im.size
        bm = potrace.Bitmap(np.array(im) >= 128)
        plist = bm.trace(turdsize=a.turdsize, alphamax=a.alphamax,
                         opticurve=True, opttolerance=a.opttolerance)
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
            f'width="{w}" height="{h}">'
            f'<path fill="#000" fill-rule="evenodd" d="{path_data(plist)}"/></svg>\n'
        )
        (out / f"{f.stem}.svg").write_text(svg)
        print(f"{f.stem}: {len(plist)} paths, {len(svg) // 1024} KB")
    write_preview(out, [f.stem for f in files])
    print(f"wrote {len(files)} SVGs + preview.html to {out}")


def write_preview(out: Path, stems):
    weights = ["low", "mid", "high"]
    nums = sorted({s.split("-")[0] for s in stems})
    cells = "".join(
        f'<figure>{(out / f"{n}-{w}.svg").read_text()}<figcaption>{n}-{w}</figcaption></figure>'
        for n in nums for w in weights if f"{n}-{w}" in stems
    )
    (out / "preview.html").write_text(
        "<!doctype html><meta charset=utf-8><title>emblem traces</title>"
        "<style>body{margin:16px;font:12px monospace;background:#fff}"
        ".g{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;max-width:960px}"
        "figure{margin:0;border:1px solid #ccc}svg{width:100%;height:auto;display:block}"
        "figcaption{padding:4px 6px;color:#666}</style>"
        f'<div class="g">{cells}</div>'
    )


if __name__ == "__main__":
    main()
