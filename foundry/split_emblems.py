#!/usr/bin/env python3
"""Split the 3 emblem sheets (low/mid/high weight, 3x3 panels each) into 27 PNGs.

Output: <out>/mblm{NN}-{low,mid,high}.png, black on white, SIZE x SIZE.
All 27 share one scale (relative to panel width) so sizes stay comparable.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = 1024
INSET = 6            # px inside the frame line
LABEL_BOX = (0.0, 0.0, 0.34, 0.17)  # top-left "NN" label, fraction of panel
INK = 110            # ink threshold on 0..255 (255 = full black)

# frame line positions (x0, x1) / (y0, y1), detected from the sheets
SHEETS = {
    "low": ("emblem-low.png",
            [(50, 359), (408, 718), (759, 1069)],
            [(167, 574), (616, 1023), (1065, 1473)]),
    "mid": ("emblem-mid.png",
            [(87, 558), (633, 1103), (1167, 1637)],
            [(85, 704), (768, 1388), (1452, 2058)]),
    "high": ("embleg-hig.png",
             [(50, 359), (408, 718), (759, 1069)],
             [(167, 574), (616, 1023), (1065, 1473)]),
}


def panels(archive: Path):
    for weight, (fname, xs, ys) in SHEETS.items():
        im = Image.open(archive / fname).convert("L")
        for r, (y0, y1) in enumerate(ys):
            for c, (x0, x1) in enumerate(xs):
                box = (x0 + INSET, y0 + INSET, x1 - INSET, y1 - INSET)
                yield r * 3 + c + 1, weight, im.crop(box), x1 - x0


def ink_mask(panel: Image.Image) -> np.ndarray:
    g = np.array(panel).astype(float)
    # per-row background level (video-player gradient darkens the bottom rows)
    bg = np.percentile(g, 97, axis=1, keepdims=True).clip(min=1)
    ink = 255 - (g / bg * 255).clip(0, 255).astype(int)
    h, w = ink.shape
    lx0, ly0, lx1, ly1 = LABEL_BOX
    ink[int(ly0 * h):int(ly1 * h), int(lx0 * w):int(lx1 * w)] = 0
    return ink


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--archive", default="archive")
    ap.add_argument("--out", default="archive/emblems")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    items = []
    half = 0.0  # max half-extent, in panel-width units
    for n, weight, panel, pw in panels(Path(a.archive)):
        ink = ink_mask(panel)
        ys, xs = np.where(ink > INK)
        cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
        ext = max(xs.max() - xs.min(), ys.max() - ys.min()) / 2 / pw
        half = max(half, ext)
        items.append((n, weight, ink, cx, cy, pw))

    side = 2 * half * 1.08  # 4% margin each side
    for n, weight, ink, cx, cy, pw in items:
        s = side * pw
        # square window around the emblem centre, white-padded
        canvas = np.zeros((int(s) + 2, int(s) + 2), dtype=np.uint8)
        x0, y0 = int(round(cx - s / 2)), int(round(cy - s / 2))
        h, w = ink.shape
        sx0, sy0 = max(x0, 0), max(y0, 0)
        sx1, sy1 = min(x0 + canvas.shape[1], w), min(y0 + canvas.shape[0], h)
        canvas[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = np.clip(ink[sy0:sy1, sx0:sx1], 0, 255)
        big = Image.fromarray(canvas).resize((SIZE, SIZE), Image.LANCZOS)
        bw = (np.array(big) > 128)
        res = Image.fromarray(np.where(bw, 0, 255).astype(np.uint8))
        res.save(out / f"mblm{n:02d}-{weight}.png")
    print(f"wrote {len(items)} files to {out} (scale: {side:.3f} panel widths)")


if __name__ == "__main__":
    main()
