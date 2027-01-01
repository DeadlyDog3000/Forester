#!/usr/bin/env python3
"""What the towns are built of, up close: art/tex/walls.jpg (colour) and art/tex/walls_h.jpg (how high each part stands).

    python3 reckoning/tools/make_walls.py

Our own, laid here brick by brick. Seven squares in a row, each repeating without a seam; up the wall or roof is down
the picture:
  0 brick     a big northern brick, a course of stretchers and a course of headers, lime mortar     2.2 m across
  1 pantiles  S-shaped red clay tiles, each row lipped over the one below                           2.9 m
  2 limewash  laid on by hand over lime plaster, hair cracks, old mends                             3 m
  3 stone     coursed blocks, rough dressed                                                         3 m
  4 boards    weathered oak, upright, split and nailed                                              1.3 m
  5 cobbles   field stones set close, worn round                                                    2.4 m
  6 slates    small plain tiles or slates, broken joint                                             2 m
"""
import pathlib

import numpy as np
from PIL import Image

TEX = pathlib.Path(__file__).resolve().parents[1] / "art" / "tex"
S = 1024
g = np.random.default_rng(1683)
Y, X = np.mgrid[0:S, 0:S].astype(np.float32)


def val(fx, fy):
    """Smooth noise, fx by fy bumps across, repeating."""
    L = g.random((fy, fx), np.float32); x, y = X * fx / S, Y * fy / S; i, j = x.astype(int), y.astype(int); u, v = x - i, y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
    a, b, c, d = L[j % fy, i % fx], L[j % fy, (i + 1) % fx], L[(j + 1) % fy, i % fx], L[(j + 1) % fy, (i + 1) % fx]
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v


def fbm(fx, fy=None, n=5, p=0.5):
    fy = fy or fx; o = np.zeros((S, S), np.float32); k = t = 1.0
    for i in range(n):
        if fx << i > S // 2 or fy << i > S // 2: break
        o += (val(fx << i, fy << i) - 0.5) * k; t += k; k *= p
    return o / o.std() * 0.2          # (about nought, a fifth either side)


def at(a, dx, dy):
    """`a` looked up a little to one side, pixel by pixel."""
    return a[(Y + dy).astype(int) % S, (X + dx).astype(int) % S]


def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rgb(*c): return np.array(c, np.float32)
def pal(ids, colours, wts=None):
    """Each numbered piece its own colour out of these, and its own lightness."""
    n = int(ids.max()) + 1; c = rgb(*colours)[g.choice(len(colours), n, p=wts)]; c = c * g.normal(1, 0.1, (n, 1)) * g.normal(1, 0.009, (n, 3)); return c[ids]


def brick():
    rows, wx, wy = 24, fbm(24, n=4) * 9, fbm(18, n=4) * 8; x, y = (X + wx) % S, (Y + wy) % S
    r = (y * rows / S).astype(int) % rows; fy = (y * rows / S) % 1; head = r % 2; n = np.where(head, 14, 7)
    off = np.array([0.0, 0.25])[head] + g.random(rows)[r] * 0.06; q = (x / S * n + off) % n; c = q.astype(int); fx = q - c; ids = r * 16 + c
    w, h = S / n, S / rows; d = np.minimum(np.minimum(fx, 1 - fx) * w, np.minimum(fy, 1 - fy) * h)
    wob = fbm(90, n=3) * 3; face = smooth(2.6, 6.6, d + wob); rough = fbm(60, n=4); pit = smooth(0.26, 0.42, fbm(110, n=3))
    tilt = (g.random(400)[ids] - 0.5) * (fx - 0.5) * 0.14 + (g.random(400)[ids] - 0.5) * 0.16
    chip = smooth(0.2, 0.34, fbm(20, n=5)) * (1 - smooth(5, 15, d)); H = np.clip(face * (0.78 + tilt + rough * 0.24 - pit * 0.25) * (1 - chip * 0.5) + (1 - face) * (0.3 + fbm(70, n=4) * 0.35), 0, 1)
    col = pal(ids, [(142, 78, 58), (126, 66, 50), (160, 94, 66), (108, 58, 48), (92, 62, 56), (150, 104, 80), (78, 54, 52)], [0.27, 0.23, 0.16, 0.13, 0.08, 0.08, 0.05])
    col = col * (1 + rough * 0.5 - pit * 0.35 + fbm(8) * 0.35)[..., None]; col = col * (1 - 0.3 * smooth(0.1, 0.5, fbm(30, n=4))[..., None] * rgb(0.5, 0.8, 1))
    mort = rgb(168, 156, 136) * (0.84 + fbm(80, n=4) * 0.9 + fbm(6) * 0.5)[..., None]; smear = smooth(0.24, 0.5, fbm(14, n=5)) * 0.4
    f = (face * (1 - smear))[..., None]; return col * f + mort * (1 - f), H


def pantiles():
    nx, ny = 12, 8; y = (Y + fbm(12, 8, n=3) * 5) % S; r = (y * ny / S).astype(int) % ny; jig = (g.random((ny, nx)) - 0.5) * 0.06
    u = X * nx / S + fbm(24, 8, n=3) * 0.05; c0 = u.astype(int) % nx; u = u + jig[r, c0]; c = np.floor(u).astype(int) % nx; fx = u % 1; fy = (y * ny / S) % 1; ids = r * nx + c
    # across: a wide shallow pan, then a tight roll over the next one's edge; down: each lipped over the one below
    prof = np.where(fx < 0.62, 0.12 + 0.2 * (1 - np.sin(fx / 0.62 * np.pi)), 0.3 + 0.66 * np.maximum(0, np.sin((fx - 0.62) / 0.38 * np.pi)) ** 0.8); lip = smooth(0.0, 0.05, fy); low = 1 - fy
    H = np.clip(prof * 0.74 + 0.2 * low * lip + (g.random(200)[ids] - 0.5) * 0.08 + fbm(50, n=4) * 0.08 - (1 - lip) * 0.3, 0, 1)
    col = pal(ids, [(156, 82, 54), (142, 70, 48), (168, 96, 62), (124, 62, 46), (104, 62, 50), (150, 104, 80)], [0.28, 0.27, 0.15, 0.15, 0.08, 0.07])
    col = col * (0.72 + 0.44 * prof + fbm(40, n=4) * 0.35 + fbm(5) * 0.45)[..., None] * (0.45 + 0.55 * smooth(0.0, 0.1, fy))[..., None]
    soot = smooth(0.06, 0.5, fbm(9, n=5) + 0.2 * (0.6 - prof)) * 0.5; lich = smooth(0.24, 0.34, fbm(34, n=5)) * smooth(-0.1, 0.3, fbm(4))
    col = col * (1 - soot[..., None]) + rgb(70, 60, 50) * soot[..., None]; return col * (1 - 0.6 * lich[..., None]) + rgb(146, 144, 112) * 0.6 * lich[..., None], H


def cells(nx, ny, jit, sq=2.0, stagger=True):
    """Stones set close: for each point, which stone, how far in from its edge (in stones), and where from its middle."""
    jx, jy = (g.random((ny, nx)) - 0.5) * jit, (g.random((ny, nx)) - 0.5) * jit; sz = 1 + (g.random((ny, nx)) - 0.5) * 0.3
    px, py = X * nx / S, Y * ny / S; best, sec, who = np.full((S, S), 9.0, np.float32), np.full((S, S), 9.0, np.float32), np.zeros((S, S), int); ox, oy = np.zeros((S, S), np.float32), np.zeros((S, S), np.float32)
    for dj in range(-2, 3):
        for di in range(-2, 3):
            i, j = np.floor(px).astype(int) + di, np.floor(py).astype(int) + dj; J, I = j % ny, i % nx
            ex, ey = px - (i + 0.5 + jx[J, I] + (0.5 * (J % 2) if stagger else 0)), py - (j + 0.5 + jy[J, I]); d = (np.abs(ex) ** sq + np.abs(ey) ** sq) ** (1 / sq) / sz[J, I]
            m = d < best; sec = np.where(m, best, np.minimum(sec, d)); who = np.where(m, J * nx + I, who); ox = np.where(m, ex, ox); oy = np.where(m, ey, oy); best = np.where(m, d, best)
    return who, sec - best, ox, oy


def hair(n):
    """Hair cracks."""
    w, e, _, _ = cells(n, n, 0.95); e = at(e, fbm(20, n=4) * 30, fbm(20, n=4) * 30); return 1 - smooth(0.0, 0.03, e)


def limewash():
    sw = fbm(5, n=3) * 260; brush = at(fbm(7, 46, n=5), sw, sw * 0.7) * 0.5 + at(fbm(30, 9, n=5), -sw, sw) * 0.3; big = fbm(4, n=6); crack = hair(5) * smooth(0.0, 0.25, fbm(4)) + hair(9) * smooth(0.18, 0.36, fbm(5)) * 0.6; pop = smooth(0.5, 0.6, fbm(60, n=3)) * 0.6
    H = np.clip(0.62 + brush * 0.28 + big * 0.35 + fbm(40, n=4) * 0.12 - crack * 0.24 - pop * 0.25, 0, 1)
    k = 1 + brush * 0.16 + big * 0.24 - crack * 0.22 - pop * 0.2; stain = smooth(0.05, 0.5, fbm(9, 3, n=6)); mend = smooth(0.2, 0.24, fbm(3, n=4)) * 0.1
    col = rgb(206, 198, 180) * (k + mend)[..., None]; return col * (1 - stain[..., None] * rgb(0.16, 0.22, 0.32)), H


def stone():
    hs = np.array([150, 118, 176, 132, 104, 160, 184]); e = np.concatenate([[0], np.cumsum(hs)]); x, y = (X + fbm(16, n=4) * 12) % S, (Y + fbm(14, n=4) * 11) % S
    r = np.searchsorted(e, y, side="right") - 1; r = np.clip(r, 0, 6); ids = np.zeros((S, S), int); dx = np.zeros((S, S), np.float32); k = 0
    for q in range(7):
        ws = []; 
        while sum(ws) < S - 120: ws.append(g.integers(130, 290))
        ws = np.array(ws) * S / sum(ws); ed = np.concatenate([[0], np.cumsum(ws)]); xx = (x + g.integers(0, S)) % S; c = np.clip(np.searchsorted(ed, xx, side="right") - 1, 0, len(ws) - 1); m = r == q
        ids = np.where(m, k + c, ids); dx = np.where(m, np.minimum(xx - ed[c], ed[c + 1] - xx), dx); k += len(ws)
    d = np.minimum(dx, np.minimum(y - e[r], e[r + 1] - y)) + fbm(50, n=4) * 7; face = smooth(3, 17, d); tool = fbm(30, n=5); t = g.random(400)[ids]
    H = np.clip(face * (0.66 + tool * 0.55 + (t - 0.5) * 0.24 + 0.1 * smooth(10, 50, d)) + (1 - face) * 0.14, 0, 1)
    col = pal(ids, [(150, 142, 126), (134, 128, 116), (164, 152, 130), (118, 114, 108), (146, 130, 108), (128, 124, 120)]) * (1 + tool * 0.6 + fbm(7) * 0.45 - smooth(0.25, 0.4, fbm(90, n=3)) * 0.25)[..., None]
    f = smooth(1, 9, d)[..., None]; return col * f + rgb(122, 112, 96) * (0.62 + fbm(60, n=4) * 0.8)[..., None] * (1 - f), H


def boards():
    ws = np.array([178, 150, 196, 164, 182, 154]); e = np.concatenate([[0], np.cumsum(ws)]); c = np.clip(np.searchsorted(e, X, side="right") - 1, 0, 5); d = np.minimum(X - e[c], e[c + 1] - X)
    sh = (g.random(6) * S)[c]; gr = np.zeros((S, S), np.float32)
    for fx, fy, k in ((40, 2, 0.6), (90, 3, 0.7), (200, 4, 0.55), (400, 8, 0.35)): gr += at(fbm(fx, fy, n=2), fbm(8, 4, n=3) * 22, sh) * k
    knot = np.zeros((S, S), np.float32); ring = np.zeros((S, S), np.float32)
    for i in range(9):
        b = g.integers(0, 6); kx, ky, r = e[b] + ws[b] * g.uniform(0.25, 0.75), g.integers(0, S), g.uniform(8, 17); dy = (Y - ky + S / 2) % S - S / 2; q = np.hypot((X - kx), dy * 0.55) / r; knot = np.maximum(knot, 1 - smooth(0.6, 1.1, q)); ring += np.sin(q * 9) * np.exp(-q * 0.9) * (c == b) * 0.25
    split = smooth(0.36, 0.5, at(fbm(70, 2, n=3), 0, sh)); nail = np.zeros((S, S), np.float32)
    for b in range(6):
        for ky in (90, 602):
            for s in (0.28, 0.72): q = np.hypot(X - e[b] - ws[b] * s, Y - ky); nail = np.maximum(nail, 1 - smooth(4, 7, q))
    gap = 1 - smooth(2.5, 7, d + fbm(6, 20, n=3) * 4); H = np.clip((0.62 + gr * 0.35 + ring * 0.3 + (g.random(6)[c] - 0.5) * 0.18 - split * 0.5) * (1 - gap) + nail * 0.1, 0, 1)
    t = pal(c, [(132, 108, 82), (118, 98, 78), (146, 122, 96), (112, 96, 82), (126, 110, 92), (104, 84, 66)]); col = t * (1 + gr * 0.9 + ring * 0.5 - split * 0.55 + fbm(3) * 0.35)[..., None]
    grey = smooth(-0.1, 0.5, fbm(5, 2, n=4))[..., None] * 0.5; col = col * (1 - grey) + col.mean(-1, keepdims=True) * rgb(1.04, 1, 0.95) * grey
    col = col * (1 - knot[..., None] * 0.5) * (1 - gap[..., None] * 0.8) * (1 - nail[..., None] * 0.55); run = np.zeros((S, S), np.float32)
    return col, H


def cobbles():
    who, e, ox, oy = cells(11, 14, 0.42, 3.0); e = e + fbm(44, n=3) * 0.07; dome = smooth(0.02, 0.62, e) ** 0.55; lump = fbm(30, n=5); n = 400
    tx, ty, hh = (g.random((3, n)) - 0.5); H = np.clip(dome * (0.74 + hh[who] * 0.3 + (tx[who] * ox + ty[who] * oy) * 0.42) + lump * 0.13 * dome + 0.06, 0, 1); joint = 1 - smooth(0.05, 0.17, e)
    col = pal(who, [(118, 110, 100), (132, 120, 104), (104, 102, 102), (142, 124, 98), (92, 94, 100), (126, 104, 90), (150, 138, 118)]) * (0.72 + 0.4 * dome + lump * 0.55 - smooth(0.24, 0.4, fbm(120, n=3)) * 0.2)[..., None]
    mud = rgb(66, 54, 40) * (0.9 + fbm(70, n=4) * 1.1)[..., None]; moss = smooth(0.1, 0.4, fbm(6, n=5))[..., None]; mud = mud * (1 - moss * 0.6) + rgb(62, 68, 34) * moss * 0.6
    return col * (1 - joint[..., None]) + mud * joint[..., None], H


def slates():
    nx, ny = 10, 14; y = (Y + fbm(20, n=3) * 5) % S; r = (y * ny / S).astype(int) % ny; u = X * nx / S + (r % 2) * 0.5 + fbm(20, n=3) * 0.05; c = np.floor(u).astype(int) % nx; fx, fy = u % 1, (y * ny / S) % 1; ids = r * nx + c
    bottom = 0.05 + (g.random(200)[ids]) * 0.07; lip = smooth(bottom - 0.03, bottom + 0.02, fy); side = smooth(0.0, 0.05, np.minimum(fx, 1 - fx)); chip = fbm(40, n=4)
    H = np.clip((0.42 + 0.42 * (1 - fy) + (g.random(200)[ids] - 0.5) * 0.16 + chip * 0.14) * (0.45 + 0.55 * lip * side), 0, 1)
    col = pal(ids, [(112, 106, 104), (98, 94, 96), (126, 116, 108), (104, 92, 86), (88, 88, 94)]) * (1 + chip * 0.45 + fbm(5) * 0.45)[..., None] * (0.42 + 0.58 * lip * (0.5 + 0.5 * side))[..., None]; lich = smooth(0.25, 0.36, fbm(30, n=5))[..., None] * 0.45
    return col * (1 - lich) + rgb(140, 140, 112) * lich, H


if __name__ == "__main__":
    L = (brick, pantiles, limewash, stone, boards, cobbles, slates); C, A = np.zeros((S, S * len(L), 3), np.float32), np.zeros((S, S * len(L)), np.float32)
    for i, f in enumerate(L): c, h = f(); C[:, i * S:(i + 1) * S] = c; A[:, i * S:(i + 1) * S] = h * 255; print(f.__name__, c.mean((0, 1)).round(), round(float(h.mean()), 2))
    Image.fromarray(np.clip(C, 0, 255).astype(np.uint8)).save(TEX / "walls.jpg", quality=84, optimize=True); Image.fromarray(np.clip(A, 0, 255).astype(np.uint8)).save(TEX / "walls_h.jpg", quality=82, optimize=True)
