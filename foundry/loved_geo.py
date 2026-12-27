"""
Loved pieces — Python port of public/js/symbolang-geo.mjs (round 5 contract).

Pure geometry, no fontTools. Every piece is fn(p, f) with p (Phase) and f (Form)
in 0..1 and returns a list of contours. A contour is a list of (x, y, on) where
`on` is True for an on-curve point and False for a quadratic off-curve control.
Coordinates are the contract's local box (about -100..100, y DOWN); the build
script scales, flips y and fixes winding (see build_symbolang.py).

Differences from the JS source, all deliberate and all invisible at use size:
  * rings and flake draw their hex<->circle shapes as 6 on-curve vertices plus
    6 off-curve controls (12 points) instead of 24 polyline samples. The control
    point is placed so the curve passes exactly through the JS sample at the edge
    midpoint, so the shape is still exactly linear in f. This is what keeps flake
    at 756 points instead of 1512.
  * seal circles are 8 all-off-curve points (a quadratic circle, error 0.15%)
    instead of 20 polyline samples.
Everything else is sampled exactly as in the JS (same N, same order).
"""
import math

T = math.pi * 2
D = math.pi / 180


def L(a, b, t):
    return a + (b - a) * t


def C(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def _on(pts):
    return [(x, y, True) for x, y in pts]


def rev(c):
    return c[::-1]


def hexP(cx, cy, r, rot=0.0):
    return [(cx + r * math.cos(rot + i * math.pi / 3),
             cy + r * math.sin(rot + i * math.pi / 3), True) for i in range(6)]


def hexR(th):
    ph = ((((th / D) % 60) + 60) % 60 - 30) * D
    return math.cos(30 * D) / math.cos(ph)


def polyR(n, th):
    q = T / n
    ph = (((th % q) + q) % q) - math.pi / n
    return math.cos(math.pi / n) / math.cos(ph)


def rn(cx, cy, R, n, f, rot=0.0, N=36):
    """n-gon blended to a circle by f, N polyline samples (as the JS)."""
    out = []
    for i in range(N):
        a = i * T / N
        r = R * L(polyR(n, a), 1, f)
        out.append((cx + r * math.cos(a + rot), cy + r * math.sin(a + rot), True))
    return out


def ring6(cx, cy, R, f, rot=0.0):
    """Hexagon blended to a circle by f: 6 on-curve vertices + 6 off-curve
    controls. Vertex radius R; the curve crosses each edge midpoint at
    R*L(cos30, 1, f), exactly like rn(...,6,...). Linear in f."""
    c30 = math.cos(math.pi / 6)
    out = []
    for k in range(6):
        a0 = k * math.pi / 3 + rot
        am = a0 + math.pi / 6
        out.append((cx + R * math.cos(a0), cy + R * math.sin(a0), True))
        rc = R * (2 * L(c30, 1, f) - c30)
        out.append((cx + rc * math.cos(am), cy + rc * math.sin(am), False))
    return out


def circle8(cx, cy, r):
    """Quadratic circle: 8 off-curve points, no on-curve points."""
    rp = r / 0.9254
    return [(cx + rp * math.cos(i * T / 8), cy + rp * math.sin(i * T / 8), False)
            for i in range(8)]


def xf(polys, x=0.0, y=0.0, r=0.0, s=1.0, fx=1, fy=1):
    c, n = math.cos(r), math.sin(r)
    flip = fx * fy < 0
    out = []
    for p in polys:
        q = []
        for px, py, on in p:
            ax, ay = fx * s * px, fy * s * py
            q.append((x + ax * c - ay * n, y + ax * n + ay * c, on))
        out.append(rev(q) if flip else q)
    return out


def band(pts, w):
    n = len(pts)
    Lf, Rt = [], []
    for i in range(n):
        a = pts[max(0, i - 1)]
        b = pts[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        m = math.hypot(dx, dy) or 1
        dx /= m
        dy /= m
        h = (w(i, n) if callable(w) else w) / 2
        Lf.append((pts[i][0] - dy * h, pts[i][1] + dx * h, True))
        Rt.append((pts[i][0] + dy * h, pts[i][1] - dx * h, True))
    return Lf + Rt[::-1]


def env(u):
    return math.pow(math.sin(math.pi * u), 0.8)


rh = lambda w, h: _on([(0, -h), (w, 0), (0, h), (-w, 0)])
tri = lambda w, h: _on([(0, -h), (w, h), (-w, h)])


# --------------------------------------------------------------------- pieces

def tether(p, f):
    n, out, wf = 40, [], L(1.6, 0.4, f)
    for s in range(3):
        pts = []
        for i in range(n + 1):
            u = i / n
            x = -85 + 170 * u
            sg = (1 - p) * 16 * math.sin(math.pi * u)
            amp = 11 * (0.8 + 0.4 * math.sin(u * 7 + s * 2))
            y = sg + amp * math.sin(T * 1.5 * u + s * T / 3)
            pts.append((x, y))
        out.append(band(pts, lambda i, nn, s=s:
                        (1.2 + 7.5 * env(i / (nn - 1)) * (0.85 + 0.15 * math.sin(i * 0.7 + s))) * wf))
    return out


def elbow(p, f):
    t, S = 18, 70
    R = L(0, 52, p)
    Ri = max(0, R - t)
    cut = f * t * 1.6
    pts = [(S - cut, -70)]
    for k in range(9):
        a = -math.pi / 2 - k * (math.pi / 2) / 8
        pts.append((-70 + R + R * math.cos(a), -70 + R + R * math.sin(a)))
    pts += [(-70, S - cut), (-70 + t, S)]
    for k in range(9):
        a = -math.pi + k * (math.pi / 2) / 8
        pts.append((-70 + t + Ri + Ri * math.cos(a), -70 + t + Ri + Ri * math.sin(a)))
    pts.append((S, -70 + t))
    return [_on(pts)]


def seal(p, f):
    lit = round_half_up(p * 12)
    out = []
    for i in range(12):
        a = i * T / 12 - math.pi / 2
        step = 1 if i < lit else 0.4
        d = ((lit - 1 - i) % 12 + 12) % 12
        grad = L(1, 0.3, C(d / 11)) if lit > 0 else 0.3
        s = L(step, grad, f)
        out.append(circle8(58 * math.cos(a), 58 * math.sin(a), 12 * s + 1))
    return out


def round_half_up(x):
    return math.floor(x + 0.5)  # JS Math.round


def notch(p, f):
    r = 48
    V = [(v[0], v[1]) for v in hexP(0, 0, r, 0)]
    d, w = L(0, 24, p), L(0.15, 0.48, f)
    pts = []
    for i, v in enumerate(V):
        a, b = V[(i + 5) % 6], V[(i + 1) % 6]
        pts.append((L(v[0], a[0], w), L(v[1], a[1], w)))
        pts.append((v[0] * (1 - d / r), v[1] * (1 - d / r)))
        pts.append((L(v[0], b[0], w), L(v[1], b[1], w)))
    return [_on(pts), rev(hexP(0, 0, 30, 0))]


def budA(p, f):
    out = []
    spread = L(30, 230, f) * D
    for i in range(5):
        k = i - 2
        ang = k * spread / 4
        g = C(p * 2.6 - abs(k) * 0.6)
        ln = L(30, 78, p) - abs(k) * 8
        w = ln * 0.2
        out += xf([_on([(0, 0), (w, -ln * 0.4), (0, -ln), (-w, -ln * 0.4)])],
                  r=ang, s=g, y=40)
    return out


def budB(p, f):
    out, curl = [], L(0.1, 1, f)
    for i in range(5):
        k = i - 2
        side = (k > 0) - (k < 0)
        ang = k * 18 * D
        g = C(p * 2.6 - abs(k) * 0.6)
        ln = (L(30, 80, p) - abs(k) * 8) * g
        pts = []
        for t in range(11):
            u = t / 10
            lx, ly = side * curl * ln * 0.55 * u * u, -ln * u
            pts.append((lx * math.cos(ang) - ly * math.sin(ang),
                        lx * math.sin(ang) + ly * math.cos(ang) + 40))
        out.append(band(pts, lambda ii, n, g=g:
                        max(0.5, 10 * math.pow(math.sin(math.pi * (ii / (n - 1) * 0.9 + 0.05)), 0.7) * g)))
    return out


def fold(p, f):
    out = []
    for n, R, rot in [(6, 70, 0), (6, 48, 60 * D * p), (6, 34, 120 * D * p)]:
        Ri = R - 7 / math.cos(math.pi / n)
        out += [rn(0, 0, R, n, f, rot), rev(rn(0, 0, Ri, n, f, rot))]
    return out


def chain(p, f):
    pitch, out = L(72, 22, p), []
    for i in range(4):
        cx = (i - 1.5) * pitch
        out += [rn(cx, 0, 26, 6, f, 0), rev(rn(cx, 0, 26 - 7 / math.cos(math.pi / 6), 6, f, 0))]
    return out


def chainR(p, f):
    pitch, out = L(72, 22, p), []
    for i in range(4):
        cx = (i - 1.5) * pitch
        rot = i * f * 60 * D
        out += [rn(cx, 0, 26, 6, 0, rot), rev(rn(cx, 0, 26 - 7 / math.cos(math.pi / 6), 6, 0, rot))]
    return out


def _petal(Lp, w, f, wf=1.0):
    pet = []
    for k in range(9):
        x = k / 8
        tent, sn = 1 - abs(2 * x - 1), math.sin(math.pi * x)
        pet.append((10 + Lp * x, -w * wf * L(tent, sn, f)))
    for k in range(7, 0, -1):
        x = k / 8
        tent, sn = 1 - abs(2 * x - 1), math.sin(math.pi * x)
        pet.append((10 + Lp * x, w * wf * L(tent, sn, f)))
    return _on(pet)


def petals(p, f):
    n, Lp = 8, L(30, 72, p)
    w = Lp * 0.2
    out = []
    for i in range(n):
        out += xf([_petal(Lp, w, f)], r=i * T / n)
    return out


def kaleido(p, f):
    n, Lp = 8, 62
    w = Lp * 0.2
    out = []
    for i in range(n):
        ph = p * math.pi + i * math.pi / n
        wf = max(0.08, abs(math.cos(ph)))
        out += xf([_petal(Lp, w, f, wf)], r=i * T / n)
    return out


def rings(p, f):
    out = []
    for i in range(3):
        r = 18 + i * L(12, 28, p)
        out += [ring6(0, 0, r + 5, f), rev(ring6(0, 0, r, f))]
    return out


def flake(p, f):
    R = 80
    r1 = R / 2.732
    r2 = r1 / 2.732

    def cs(cx, cy, r):
        return [(cx, cy)] + [(cx + math.sqrt(3) * r * math.cos((k * 60 + 30) * D),
                              cy + math.sqrt(3) * r * math.sin((k * 60 + 30) * D)) for k in range(6)]

    out = []
    for x, y in cs(0, 0, r1):
        out += [ring6(x, y, r1, f), rev(ring6(x, y, r1 - 3, f))]
        for u, v in cs(x, y, r2):
            out.append(ring6(u, v, r2 * p * 0.98, f))
    return out


def drift(p, f):
    home = [(-60, -36), (-30, -18), (0, 0), (30, 18), (60, 36)]
    off = [(8, -30), (-14, 26), (22, -18), (-26, -10), (10, 30)]
    N = [3, 4, 5, 6, 8]
    R = [6, 8, 10, 12, 14]
    return [rn(x + off[i][0] * (1 - p) * 1.3, y + off[i][1] * (1 - p) * 1.3,
               R[i], N[i], f, (1 - p) * (i + 1) * 0.6, 24)
            for i, (x, y) in enumerate(home)]


PIECES = dict(tether=tether, elbow=elbow, seal=seal, notch=notch, budA=budA, budB=budB,
              fold=fold, chain=chain, chainR=chainR, petals=petals, kaleido=kaleido,
              rings=rings, flake=flake, drift=drift)
