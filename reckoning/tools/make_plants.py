#!/usr/bin/env python3
"""What grows low on the ground: art/tex/plants.jpg (colour) and art/tex/plants_a.jpg (where there's leaf and where not).

    python3 reckoning/tools/make_plants.py

Our own, grown here blade by blade. Eight squares, four across and two down; the plants stand on each square's foot:
  grass, close and broad | grass gone to seed | bilberry | a fern's frond
  twigs and cones, seen from above | old leaves, seen from above | wood sorrel and moss | heather
"""
import math
import pathlib
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

TEX = pathlib.Path(__file__).resolve().parents[1] / "art" / "tex"
S, K = 512, 3
R = S * K
rnd = random.Random(1683)


def mix(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
def col(c, k=1.0): return tuple(max(0, min(255, int(v * k))) for v in c) + (255,)
def new():
    im = Image.new("RGBA", (R, R), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)


def blade(d, x, y, h, lean, w, c0, c1, k=1.0, n=14):
    """One blade of grass from its root, bending over to one side, dark at the foot, its two halves lit apart."""
    a = -math.pi / 2 + lean * 0.35; L = []; M = []; Q = []
    for i in range(n + 1):
        t = i / n; ww = w * (1 - t ** 1.7) * (0.75 + 0.5 * min(1, t * 4)) * 0.5 + 0.6
        nx, ny = -math.sin(a), math.cos(a)
        L.append((x + nx * ww, y + ny * ww)); M.append((x, y)); Q.append((x - nx * ww, y - ny * ww))
        a += lean * 1.3 / n * (0.3 + 1.6 * t); x += math.cos(a) * h / n; y += math.sin(a) * h / n
    for i in range(n):
        t = i / n; s = k * (0.42 + 0.75 * min(1, t * 1.5)); c = mix(c0, c1, t ** 1.3)
        d.polygon([L[i], M[i], M[i + 1], L[i + 1]], fill=col(c, s * 0.86)); d.polygon([M[i], Q[i], Q[i + 1], M[i + 1]], fill=col(c, s * 1.1))


def grass(seedy):
    im, d = new(); n = 190 if not seedy else 105
    for i in range(n):
        f = i / n; cx = rnd.gauss(0, 0.17 if not seedy else 0.11); x = R * (0.5 + max(-0.4, min(0.4, cx)))
        h = R * rnd.uniform(0.38, 0.86) * (1 - abs(cx) * 0.9) * (1.05 if seedy else 0.95)
        lean = cx * 2.2 + rnd.gauss(0, 0.42); dry = rnd.random() < (0.2 if seedy else 0.12)
        c0, c1 = ((96, 84, 48), (176, 156, 98)) if dry else ((52, 66, 30), mix((112, 130, 62), (134, 140, 74), rnd.random()))
        blade(d, x, R * 1.0, h, lean, R * rnd.uniform(0.008, 0.016), c0, c1, (0.62 + 0.5 * f) * rnd.uniform(0.85, 1.12))
    if seedy:
        for i in range(16):
            x = R * (0.5 + rnd.gauss(0, 0.1)); a = -math.pi / 2 + rnd.gauss(0, 0.2); y = R; h = R * rnd.uniform(0.7, 0.93); pts = []
            for j in range(30): pts.append((x, y)); a += rnd.gauss(0.004, 0.02); x += math.cos(a) * h / 30; y += math.sin(a) * h / 30
            d.line(pts, fill=col((150, 138, 86)), width=5)
            for j in range(22, 30):
                for s in (-1, 1):
                    px, py = pts[j]; q = a + s * 0.5; l = R * 0.022
                    d.line([(px, py), (px + math.cos(q) * l, py + math.sin(q) * l)], fill=col((176, 158, 104), rnd.uniform(0.75, 1.1)), width=7)
    return im


def leaf(d, x, y, a, L, W, c, k=1.0):
    """A small oval leaf, its halves lit apart, a pale rib."""
    U, D = [], []
    for i in range(9):
        t = i / 8; w = W * math.sin(math.pi * t ** 0.85) * 0.5; px, py = x + math.cos(a) * L * t, y + math.sin(a) * L * t
        U.append((px - math.sin(a) * w, py + math.cos(a) * w)); D.append((px + math.sin(a) * w, py - math.cos(a) * w))
    e = (x + math.cos(a) * L, y + math.sin(a) * L)
    d.polygon([(x, y)] + U + [e], fill=col(c, k * 0.84)); d.polygon([(x, y)] + D + [e], fill=col(c, k * 1.1))
    d.line([(x, y), e], fill=col(c, k * 1.28), width=2)


def bilberry():
    im, d = new()
    for s in range(34):
        f = s / 34; x, y = R * (0.5 + rnd.gauss(0, 0.13)), R; a = -math.pi / 2 + (x / R - 0.5) * 2.4 + rnd.gauss(0, 0.25); h = R * rnd.uniform(0.5, 0.92) * (1 - abs(x / R - 0.5)); k = 0.55 + 0.55 * f
        n = 26; pts = []
        for j in range(n): pts.append((x, y, a)); a += rnd.gauss(0, 0.08); x += math.cos(a) * h / n; y += math.sin(a) * h / n
        d.line([p[:2] for p in pts], fill=col((84, 92, 44), k * 0.8), width=7)
        for j in range(5, n):
            px, py, pa = pts[j]; t = j / n
            for s2 in ((-1, 1) if j % 2 else (1,)):
                c = mix((66, 88, 42), (118, 138, 62), rnd.random()); c = mix(c, (140, 76, 46), 0.5) if rnd.random() < 0.05 else c
                leaf(d, px, py, pa + s2 * rnd.uniform(0.5, 1.2), R * rnd.uniform(0.045, 0.07), R * rnd.uniform(0.028, 0.04), c, k * (0.5 + 0.62 * t) * rnd.uniform(0.85, 1.15))
    return im


def fern():
    im, d = new(); N = 19; x0 = R * 0.5
    d.line([(x0, R), (x0, R * 0.04)], fill=col((104, 100, 50)), width=12)
    for i in range(N):
        f = i / N; y = R * (0.90 - 0.86 * f); Ln = R * 0.5 * math.sin(math.pi * min(1, (f * 0.8 + 0.2))) ** 0.9 * (1 - f * 0.45)
        for s in (-1, 1):
            a = math.pi / 2 * 0 + (-0.22 - 0.5 * f); dx, dy = math.cos(a) * s, math.sin(a); m = max(4, int(Ln / 22)); k0 = rnd.uniform(0.84, 1.1)
            for j in range(m):
                g = j / m; px, py = x0 + dx * Ln * g, y + dy * Ln * g + Ln * 0.10 * g * g; l = R * 0.031 * (1 - g * 0.7) * (1.15 - 0.5 * f)
                c = mix((66, 92, 38), (116, 140, 58), 0.25 + 0.5 * g + rnd.random() * 0.25)
                for q in (-1, 1): leaf(d, px, py, math.atan2(dy, dx) + q * 1.1, l, l * 0.55, c, k0 * (0.72 + 0.35 * g) * (1.06 if q < 0 else 0.86))
    return im


def twigs():
    im, d = new()
    for i in range(420):   # needles
        x, y, a = rnd.gauss(0.5, 0.2) * R, rnd.gauss(0.5, 0.2) * R, rnd.random() * 6.28; l = R * 0.045
        d.line([(x, y), (x + math.cos(a) * l, y + math.sin(a) * l)], fill=col(mix((122, 82, 48), (166, 122, 76), rnd.random()), rnd.uniform(0.6, 1.1)), width=5)
    def tw(x, y, a, L, w, g=0):
        p = [(x, y)]; n = 10
        for j in range(n): a += rnd.gauss(0, 0.12); x += math.cos(a) * L / n; y += math.sin(a) * L / n; p.append((x, y))
        c = mix((94, 78, 64), (142, 126, 108), rnd.random())
        for j in range(n): d.line([p[j], p[j + 1]], fill=col(c, rnd.uniform(0.8, 1.1)), width=int(max(3, w * (1 - 0.7 * j / n)))); d.line([(p[j][0], p[j][1] - w * 0.25), (p[j + 1][0], p[j + 1][1] - w * 0.25)], fill=col(c, 1.25), width=int(max(1, w * 0.25)))
        if g < 2:
            for j in range(2, n, 3): tw(*p[j], a + rnd.choice((-1, 1)) * rnd.uniform(0.5, 0.9), L * 0.42, w * 0.5, g + 1)
    for i in range(7): a = rnd.random() * 6.28; tw(R * (0.5 - 0.36 * math.cos(a) + rnd.gauss(0, 0.08)), R * (0.5 - 0.36 * math.sin(a) + rnd.gauss(0, 0.08)), a, R * rnd.uniform(0.4, 0.75), rnd.uniform(12, 24))
    for i in range(3):     # spruce cones
        x, y, a = rnd.uniform(0.3, 0.7) * R, rnd.uniform(0.3, 0.7) * R, rnd.random() * 6.28
        for j in range(16):
            t = j / 15; w = R * 0.026 * math.sin(math.pi * (0.12 + 0.8 * t)); px, py = x + math.cos(a) * R * 0.13 * t, y + math.sin(a) * R * 0.13 * t
            for q in (-1, -0.3, 0.4, 1): leaf(d, px - math.sin(a) * w * q, py + math.cos(a) * w * q, a + q * 0.5, R * 0.02, R * 0.018, (138, 92, 56), rnd.uniform(0.6, 1.15))
    return im


def leaves():
    im, d = new()
    for i in range(70):
        x, y, a = rnd.gauss(0.5, 0.19) * R, rnd.gauss(0.5, 0.19) * R, rnd.random() * 6.28; l = R * rnd.uniform(0.07, 0.12)
        c = rnd.choice(((138, 90, 48), (120, 74, 40), (160, 116, 62), (104, 76, 50), (150, 132, 70)))
        leaf(d, x + 8, y + 10, a, l, l * 0.55, (30, 24, 18), 0.8); leaf(d, x, y, a, l, l * 0.55, c, rnd.uniform(0.6, 1.1) * (0.7 + 0.4 * i / 70))
    return im


def sorrel():
    im, d = new()
    for i in range(1500):   # moss at the foot
        x = R * (0.5 + rnd.gauss(0, 0.19)); top = 0.2 * math.exp(-((x / R - 0.5) / 0.24) ** 2); y = R * (1 - top * rnd.random()); a = -math.pi / 2 + rnd.gauss(0, 0.5)
        d.line([(x, y), (x + math.cos(a) * R * 0.03, y + math.sin(a) * R * 0.03)], fill=col(mix((74, 92, 34), (140, 150, 64), rnd.random()), rnd.uniform(0.55, 1.05)), width=6)
    for i in range(60):
        x = R * (0.5 + rnd.gauss(0, 0.17)); h = R * rnd.uniform(0.2, 0.62) * (1 - abs(x / R - 0.5) * 1.4); X = x + rnd.gauss(0, 0.06) * R; y = R - h; k = 0.6 + 0.5 * i / 60
        d.line([(x, R), ((x + X) / 2, R - h * 0.6), (X, y)], fill=col((120, 118, 62), k * 0.8), width=5)
        a0 = rnd.random() * 6.28
        for q in range(3): leaf(d, X, y, a0 + q * 2.094, R * 0.065, R * 0.066, mix((84, 112, 46), (132, 156, 70), rnd.random()), k * rnd.uniform(0.85, 1.12))
    return im


def heather():
    im, d = new()
    for i in range(64):
        x, y = R * (0.5 + rnd.gauss(0, 0.13)), R; a = -math.pi / 2 + (x / R - 0.5) * 2.6 + rnd.gauss(0, 0.16); h = R * rnd.uniform(0.5, 0.9) * (1 - 0.8 * abs(x / R - 0.5)); k = 0.58 + 0.5 * i / 64; n = 50
        for j in range(n):
            t = j / n; a += rnd.gauss(0, 0.05); X, Y = x + math.cos(a) * h / n, y + math.sin(a) * h / n
            d.line([(x, y), (X, Y)], fill=col((92, 72, 52), k * 0.8), width=6); x, y = X, Y
            if t > 0.18:
                for s in (-1, 1):
                    q = a + s * rnd.uniform(0.5, 1.0); l = R * (0.03 if t < 0.62 else 0.02); c = (90, 102, 56) if t < 0.62 or rnd.random() < 0.3 else mix((132, 86, 112), (168, 118, 142), rnd.random())
                    d.line([(x, y), (x + math.cos(q) * l, y + math.sin(q) * l)], fill=col(c, k * (0.6 + 0.5 * t) * rnd.uniform(0.85, 1.1)), width=7 if t < 0.62 else 12)
    return im


def box(a, r):
    for ax in (0, 1):
        q = [(0, 0)] * a.ndim; q[ax] = (r + 1, r); c = np.cumsum(np.pad(a, q, mode="edge"), axis=ax, dtype=np.float64); n = a.shape[ax]
        a = (np.take(c, range(2 * r + 1, n + 2 * r + 1), ax) - np.take(c, range(0, n), ax)) / (2 * r + 1)
    return a


def finish(im):
    im = im.resize((S, S), Image.LANCZOS); a = np.asarray(im, np.float32); al = a[..., 3:4] / 255
    # (the leaf's colour carried out under its edge, in wider and wider rings)
    rgb = a[..., :3]; out = rgb.copy(); w = al.copy(); base = (rgb * al).sum((0, 1)) / al.sum()
    acc, wa = rgb * al, al
    for r in (2, 4, 8, 16, 32):
        b, bw = box(acc, r), box(wa, r)
        f = np.where(bw > 1e-3, b / np.maximum(bw, 1e-3), base); m = np.clip(w, 0, 1); out = out * m + f * (1 - m); w = np.maximum(w, np.clip(bw * 8, 0, 1))
    out = out * np.clip(w, 0, 1) + base * (1 - np.clip(w, 0, 1))
    return out, al[..., 0] * 255


sheet, alpha = np.zeros((2 * S, 4 * S, 3), np.float32), np.zeros((2 * S, 4 * S), np.float32)
for i, im in enumerate([grass(False), grass(True), bilberry(), fern(), twigs(), leaves(), sorrel(), heather()]):
    c, a = finish(im); y, x = (i // 4) * S, (i % 4) * S; sheet[y:y + S, x:x + S] = c; alpha[y:y + S, x:x + S] = a
for k in range(0, 4 * S + 1, S): alpha[:, max(0, k - 2):k + 2] = 0
alpha[:2] = 0; alpha[S:S + 2] = 0
Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8)).save(TEX / "plants.jpg", quality=88, optimize=True)
Image.fromarray(np.clip(alpha, 0, 255).astype(np.uint8)).save(TEX / "plants_a.jpg", quality=84, optimize=True)
