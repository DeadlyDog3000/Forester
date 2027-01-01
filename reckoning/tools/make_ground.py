#!/usr/bin/env python3
"""The ground underfoot: art/tex/ground.jpg (colour) and art/tex/ground_h.jpg (height), six squares side by side.

    python3 reckoning/tools/make_ground.py

Our own, laid down here bit by bit from the bottom up, each square two and a half metres across and meeting itself on
every side:
  0 litter   spruce needles, twigs, last year's leaves
  1 moss     cushions of it, needles caught between
  2 sward    grass from above, blade over blade
  3 track    trodden sandy earth, small stones, straw
  4 mud      dark bare earth, clods and cracks
  5 stones   scree and gravel, packed
Each piece laid also raises the height where it lies, so the light falls on it as relief.
"""
import math
import pathlib
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

TEX = pathlib.Path(__file__).resolve().parents[1] / "art" / "tex"
S, K = 1024, 2
R = S * K
rnd = random.Random(1683)
nr = np.random.default_rng(1683)


def noise(f, octs=4, gain=0.5):
    """Smooth noise that repeats, f bumps across, 0 to 1."""
    out = np.zeros((R, R), np.float32); a = 1; tot = 0
    for o in range(octs):
        n = f * 2 ** o
        if n > R // 2: break
        g = nr.random((n, n), dtype=np.float32); g = np.pad(g, 2, mode="wrap")
        im = Image.fromarray(g).resize(((n + 4) * (R // n if R % n == 0 else int(math.ceil(R / n))),) * 2, Image.BICUBIC); q = im.width // (n + 4); z = np.asarray(im)[2 * q:2 * q + R, 2 * q:2 * q + R]
        if z.shape != (R, R): z = np.asarray(Image.fromarray(z).resize((R, R), Image.BICUBIC))
        out += z * a; tot += a; a *= gain
    out /= tot; return np.clip((out - out.min()) / (out.max() - out.min()), 0, 1)


class Bed:
    def __init__(self, c0, c1, n, rough=0.25):
        t = n[..., None]; g = (nr.random((R, R), dtype=np.float32) - 0.5) * rough
        base = (np.array(c0) * (1 - t) + np.array(c1) * t) * (1 + g[..., None])
        self.im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)); self.h = Image.fromarray(np.clip(n * 70 + 20 + g * 30, 0, 255).astype(np.uint8))
        self.d, self.hd = ImageDraw.Draw(self.im), ImageDraw.Draw(self.h)

    def put(self, draw, x, y, r):
        for dx in (-R, 0, R):
            for dy in (-R, 0, R):
                if -r < x + dx < R + r and -r < y + dy < R + r: draw(x + dx, y + dy)

    def line(self, x, y, a, L, w, c, h, bend=0.0, shade=True, tip=False):
        m = 4 if bend else 1; pts = [(0.0, 0.0)]; b = a
        for i in range(m): b += bend / m; pts.append((pts[-1][0] + math.cos(b) * L / m, pts[-1][1] + math.sin(b) * L / m))
        def go(ox, oy):
            p = [(ox + q[0], oy + q[1]) for q in pts]
            if shade: self.d.line([(q[0] + w * 0.6 + 1, q[1] + w * 0.6 + 1) for q in p], fill=tuple(int(v * 0.35) for v in c), width=w)
            for i in range(m):
                k = 0.8 + 0.34 * (i / m if tip else 0.5); self.d.line(p[i:i + 2], fill=tuple(min(255, int(v * k)) for v in c), width=max(1, int(round(w * (1 - 0.6 * i / m))) if tip else w))
                self.hd.line(p[i:i + 2], fill=int(h * (0.75 + 0.25 * i / m)), width=max(1, w))
        self.put(go, x, y, L + 4)

    def stone(self, x, y, r, c, h):
        n = 9; e = rnd.uniform(0.6, 1); t = rnd.random() * 6.28; o = [(rnd.uniform(0.82, 1.12), i / n * 6.283) for i in range(n)]
        shape = lambda k, ox, oy: [(ox + (math.cos(a) * q * r * k) * math.cos(t) - (math.sin(a) * q * r * k * e) * math.sin(t), oy + (math.cos(a) * q * r * k) * math.sin(t) + (math.sin(a) * q * r * k * e) * math.cos(t)) for q, a in o]
        def go(ox, oy):
            self.d.polygon(shape(1.12, ox + r * 0.16, oy + r * 0.16), fill=tuple(int(v * 0.3) for v in c))
            for i, k in enumerate((1, 0.86, 0.68, 0.46, 0.24)):
                s = 0.7 + 0.11 * i; self.d.polygon(shape(k, ox - r * 0.05 * i, oy - r * 0.05 * i), fill=tuple(min(255, int(v * s)) for v in c)); self.hd.polygon(shape(k, ox, oy), fill=min(255, int(h * (0.6 + 0.1 * i))))
        self.put(go, x, y, r * 1.5)

    def leaf(self, x, y, a, L, c, h):
        def go(ox, oy):
            ca, sa = math.cos(a), math.sin(a); P = lambda u, v: (ox + u * ca - v * sa, oy + u * sa + v * ca); up = [(L * t, -L * 0.3 * math.sin(math.pi * t ** 0.8)) for t in np.linspace(0, 1, 9)]; dn = [(u, -v) for u, v in up]
            self.d.polygon([P(u + 3, v + 4) for u, v in up + dn[::-1]], fill=tuple(int(v * 0.35) for v in c)); self.d.polygon([P(*q) for q in up + dn[::-1]], fill=c); self.d.polygon([P(*q) for q in up + [(L, 0), (0, 0)]], fill=tuple(min(255, int(v * 1.2)) for v in c)); self.d.line([P(0, 0), P(L, 0)], fill=tuple(int(v * 0.7) for v in c), width=2)
            self.hd.polygon([P(*q) for q in up + dn[::-1]], fill=h)
        self.put(go, x, y, L * 1.2)

    def done(self, soft=0.6):
        c = np.asarray(self.im.resize((S, S), Image.LANCZOS), np.float32); h = self.h.resize((S, S), Image.LANCZOS)
        h = np.asarray(Image.fromarray(np.tile(np.asarray(h), (3, 3))[S - 32:2 * S + 32, S - 32:2 * S + 32]).filter(ImageFilter.GaussianBlur(soft)), np.float32)[32:-32, 32:-32]
        lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / (hi - lo), 0, 1)
        # (the hollows darker: no light gets down between the pieces)
        return np.clip(c * (0.62 + 0.5 * h[..., None] ** 0.8), 0, 255), h * 255


U = rnd.uniform
pick = rnd.choice


def litter():
    n = noise(5); b = Bed((44, 32, 23), (74, 54, 37), n, 0.5)
    cols = [(112, 78, 46), (134, 92, 52), (92, 64, 40), (150, 112, 68), (78, 54, 36), (120, 96, 62)]
    for i in range(46000): b.line(U(0, R), U(0, R), U(0, 6.28), U(20, 42), 2 if i % 4 else 3, pick(cols), 70 + 90 * i / 46000, U(-0.3, 0.3), i % 3 == 0)
    for i in range(150): b.leaf(U(0, R), U(0, R), U(0, 6.28), U(44, 92), pick([(140, 98, 48), (112, 74, 40), (156, 126, 70), (96, 70, 44)]), 190)
    for i in range(70):
        x, y, a, L = U(0, R), U(0, R), U(0, 6.28), U(90, 420); b.line(x, y, a, L, int(U(5, 12)), pick([(96, 80, 66), (74, 60, 48), (116, 100, 84)]), 230, U(-0.5, 0.5))
    for i in range(9000): b.line(U(0, R), U(0, R), U(0, 6.28), U(18, 36), 2, pick(cols), 200, U(-0.3, 0.3))
    return b.done()


def moss():
    n = noise(9, 3); b = Bed((40, 46, 20), (64, 76, 30), n, 0.5)
    for i in range(1500):
        x, y, r = U(0, R), U(0, R), U(26, 74); k = U(0.75, 1.2); c = pick([(86, 104, 38), (102, 118, 44), (72, 92, 36), (116, 126, 56)])
        m = int(r * 2.3)
        for j in range(m):
            q = math.sqrt(rnd.random()); a = U(0, 6.28); e = 1 - q * q; s = k * (0.55 + 0.6 * e) * U(0.8, 1.2)
            b.line(x + math.cos(a) * q * r, y + math.sin(a) * q * r, a + U(-0.5, 0.5), U(6, 13), 3, tuple(min(255, int(v * s)) for v in c), 60 + 170 * e, 0, False)
    for i in range(1700): b.line(U(0, R), U(0, R), U(0, 6.28), U(20, 40), 2, pick([(126, 88, 50), (104, 74, 44), (146, 110, 66)]), 200, U(-0.3, 0.3))
    for i in range(30): b.leaf(U(0, R), U(0, R), U(0, 6.28), U(44, 80), pick([(140, 98, 48), (156, 126, 70)]), 220)
    return b.done(0.8)


def sward():
    n = noise(6); b = Bed((38, 44, 20), (62, 66, 32), n, 0.4)
    cols = [(84, 110, 40), (98, 124, 48), (72, 96, 36), (112, 132, 58), (60, 84, 34)]; dry = [(150, 138, 82), (166, 150, 96), (128, 116, 70)]
    clump = noise(14, 2)
    N = 26000
    for i in range(N):
        x, y = U(0, R), U(0, R); t = i / N; k = (0.42 + 0.72 * t) * U(0.82, 1.18) * (0.8 + 0.4 * clump[int(y) % R, int(x) % R]); c = pick(dry) if rnd.random() < 0.13 else pick(cols)
        b.line(x, y, U(0, 6.28), U(46, 140), int(U(4, 8)), tuple(min(255, int(v * k)) for v in c), 40 + 200 * t, U(-0.9, 0.9), i % 2 == 0, True)
    for i in range(160):
        x, y = U(0, R), U(0, R); a = U(0, 6.28)
        for j in range(3): b.leaf(x, y, a + j * 2.09 + U(-0.2, 0.2), U(20, 32), pick([(82, 116, 48), (96, 130, 58)]), 240)
    return b.done()


def track():
    n = noise(7, 5); b = Bed((112, 92, 66), (150, 128, 96), n, 0.34)
    for i in range(5200): b.stone(U(0, R), U(0, R), U(2.5, 7), pick([(140, 128, 112), (122, 104, 82), (160, 146, 126), (104, 92, 78)]), 130)
    for i in range(420): b.stone(U(0, R), U(0, R), U(9, 24), pick([(138, 130, 120), (122, 112, 100), (152, 138, 118), (112, 106, 100)]), 220)
    for i in range(900): b.line(U(0, R), U(0, R), U(0, 6.28), U(26, 90), 3, pick([(176, 154, 104), (146, 122, 80), (120, 90, 56)]), 170, U(-0.3, 0.3))
    return b.done(0.9)


def mud():
    n = noise(8, 6, 0.6); b = Bed((46, 35, 25), (86, 67, 48), n, 0.34)
    for i in range(2600): r = U(5, 30) * U(0.4, 1); b.stone(U(0, R), U(0, R), r, pick([(78, 60, 44), (92, 72, 52), (66, 50, 37)]), 120 + r * 2)
    for i in range(160): b.stone(U(0, R), U(0, R), U(6, 15), pick([(126, 118, 108), (108, 98, 86)]), 200)
    for i in range(1500): b.line(U(0, R), U(0, R), U(0, 6.28), U(18, 60), 2, pick([(122, 92, 56), (100, 76, 48), (146, 122, 82)]), 180, U(-0.3, 0.3))
    return b.done(1.0)


def stones():
    b = Bed((70, 64, 56), (104, 96, 84), noise(10, 4), 0.3)
    for i in range(4200): t = i / 4200; r = U(10, 26) + 52 * (1 - t) * rnd.random(); k = U(0.8, 1.15); b.stone(U(0, R), U(0, R), r, tuple(int(v * k) for v in pick([(142, 136, 126), (124, 118, 110), (150, 138, 120), (112, 110, 106), (134, 122, 106)])), 90 + 130 * t)
    return b.done(0.9)


C, H = np.zeros((S, S * 6, 3)), np.zeros((S, S * 6))
for i, f in enumerate((litter, moss, sward, track, mud, stones)):
    c, h = f(); C[:, i * S:(i + 1) * S] = c; H[:, i * S:(i + 1) * S] = h; print(f.__name__, c.mean((0, 1)).round(), flush=True)
Image.fromarray(C.astype(np.uint8)).save(TEX / "ground.jpg", quality=84, optimize=True)
Image.fromarray(H.astype(np.uint8)).save(TEX / "ground_h.jpg", quality=80, optimize=True)
