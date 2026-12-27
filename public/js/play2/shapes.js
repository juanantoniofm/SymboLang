// Shape features of every ink source, in normalised units (item size = 1), cached.
// geometry (pieces, patterns): measured from the polygons the renderer draws.
// glyphs (emblems, letters): measured offline from the font (glyph-data.js, regenerate with glyphs.py).
import { pieces } from "../symbolang-geo.js";
import { GLYPHS, GLYPH_N, GLYPH_HALF } from "./glyph-data.js";

export const BN = 64;                                  // geometry bitmap resolution
const HALF = { piece: 110 / 200, pattern: 210 / 400 }; // bitmap half-extent in item-size units
const SREF = { piece: 200, pattern: 400 };
const q05 = (v) => Math.round(v * 20) / 20;
const CORNER = 25 * Math.PI / 180;

// turning-based angularity: share of the total turning angle that sits in corners (> 25 degrees).
// 1 = all straight edges and sharp corners, 0 = all smooth curves. Scale free.
export function angularity(polys) {
  let tot = 0, sharp = 0, perim = 0;
  for (const P of polys) {
    const n = P.length;
    for (let i = 0; i < n; i++) {
      const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n];
      const v1x = b[0] - a[0], v1y = b[1] - a[1], v2x = c[0] - b[0], v2y = c[1] - b[1], l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
      perim += l2; if (l1 < 1e-6 || l2 < 1e-6) continue;
      const th = Math.abs(Math.atan2(v1x * v2y - v1y * v2x, v1x * v2x + v1y * v2y)); tot += th; if (th > CORNER) sharp += th;
    }
  }
  return { ang: tot > 0 ? sharp / tot : 0, perim };
}
function winding(polys, boxes, x, y) {
  let w = 0;
  for (let k = 0; k < polys.length; k++) {
    const b = boxes[k]; if (y < b[1] || y > b[3] || x < b[0] || x > b[2]) { /* outside bbox: contributes 0 for closed polygons */ continue; }
    const P = polys[k], n = P.length;
    for (let i = 0; i < n; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % n];
      if (y1 <= y) { if (y2 > y && (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) > 0) w++; }
      else if (y2 <= y && (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) < 0) w--;
    }
  }
  return w;
}
function components(bits, N) {
  const seen = new Uint8Array(N * N); let c = 0;
  for (let s = 0; s < N * N; s++) {
    if (!bits[s] || seen[s]) continue; c++; const st = [s]; seen[s] = 1;
    while (st.length) { const k = st.pop(), x = k % N, y = (k / N) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (bits[j] && !seen[j]) { seen[j] = 1; st.push(j); } } }
  }
  return c;
}
// rotational symmetry order about the origin, tested on the bitmap
function symOrder(bits, N) {
  let cnt = 0; for (let k = 0; k < N * N; k++) cnt += bits[k];
  if (!cnt) return 1;
  for (const n of [12, 8, 6, 4, 3, 2]) {
    const a = 2 * Math.PI / n, ca = Math.cos(a), sa = Math.sin(a); let m = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!bits[j * N + i]) continue;
      const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, xr = x * ca - y * sa, yr = x * sa + y * ca, ii = Math.floor((xr + 1) / 2 * N), jj = Math.floor((yr + 1) / 2 * N);
      if (ii >= 0 && jj >= 0 && ii < N && jj < N && bits[jj * N + ii]) m++;
    }
    if (m / cnt > 0.88) return n;
  }
  return 1;
}
function finish(s, N, half) {
  let cnt = 0; for (let k = 0; k < N * N; k++) cnt += s.bits[k];
  const cell = (2 * half / N) ** 2; s.ink = cnt * cell;
  const [x0, y0, x1, y1] = s.bb; const ba = Math.max(1e-6, (x1 - x0) * (y1 - y0));
  s.cov = Math.min(1, s.ink / ba); s.aspect = Math.max(1e-3, (x1 - x0)) / Math.max(1e-3, (y1 - y0));
  s.cc = components(s.bits, N); s.grain = Math.sqrt(s.ink / Math.max(1, s.cc)); s.sym = s.symOverride || symOrder(s.bits, N);
  s.N = N; s.half = half; return s;
}
const memo = new Map();
export function shapeOf(kind, ref, p = 0.5, f = 0.5) {
  const key = kind + ref + q05(p) + "|" + q05(f); let s = memo.get(key); if (s) return s;
  if (kind === "piece" || kind === "pattern") {
    const polys = pieces[ref](q05(p), q05(f)), sc = SREF[kind], H = HALF[kind], N = BN;
    const U = polys.map((P) => P.map(([x, y]) => [x / sc, y / sc])), boxes = U.map((P) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of P) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; } return [a, b, c, d]; });
    const bits = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) bits[j * N + i] = winding(U, boxes, (((i + 0.5) / N) * 2 - 1) * H, (((j + 0.5) / N) * 2 - 1) * H) !== 0 ? 1 : 0;
    const bb = boxes.length ? [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))] : [-0.1, -0.1, 0.1, 0.1];
    const { ang, perim } = angularity(U);
    s = finish({ bits, bb, ang, perim, nPolys: U.length }, N, H);
  } else {
    const g = GLYPHS[ref]; if (!g) { s = finish({ bits: new Uint8Array(GLYPH_N * GLYPH_N), bb: [-0.2, -0.2, 0.2, 0.2], ang: 0.5, perim: 0 }, GLYPH_N, GLYPH_HALF); memo.set(key, s); return s; }
    const v = g[Math.round(q05(p) * 2) * 3 + Math.round(q05(f) * 2)] || g[4], N = GLYPH_N, bits = new Uint8Array(N * N);
    for (let k = 0; k < v.bits.length; k++) { const n = parseInt(v.bits[k], 16); for (let b = 0; b < 4; b++) bits[k * 4 + b] = (n >> (3 - b)) & 1; }
    s = finish({ bits, bb: v.bb, ang: v.ang, perim: v.perim, nPolys: v.n, symOverride: v.sym }, N, GLYPH_HALF);
  }
  memo.set(key, s); return s;
}
export const sampleBits = (s, u, v) => { const i = Math.floor((u / s.half + 1) / 2 * s.N), j = Math.floor((v / s.half + 1) / 2 * s.N); return i >= 0 && j >= 0 && i < s.N && j < s.N ? s.bits[j * s.N + i] : 0; };
