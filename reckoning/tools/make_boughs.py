#!/usr/bin/env python3
"""The trees' boughs: art/tex/boughs.jpg (their colour) and art/tex/boughs_a.jpg (where there's leaf and where sky).

    python3 reckoning/tools/make_boughs.py

Our own, grown here twig by twig; the oak's leaves are the real ones in leaf.png (ambientCG, CC0). Four squares:
  top left   spruce   a flat bough from the trunk (left) to its tip, side twigs hanging off it, close needled
  top right  pine     twigs turning up at their ends, each a brush of long needles
  low left   birch    thin hanging twigs, small toothed leaves
  low right  oak      a spray of lobed leaves on short crooked twigs
Each runs from the left edge's middle (the trunk) to the right. The colour goes on under the leaf's edge, so no pale
fringe shows round it from far off.
"""
import math
import pathlib
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

TEX = pathlib.Path(__file__).resolve().parents[1] / "art" / "tex"
S, K = 1024, 2          # a square's size, and how much bigger it's drawn
R = S * K
rnd = random.Random(1683)


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def col(c, k=1.0):
    return tuple(max(0, min(255, int(v * k))) for v in c) + (255,)


def path(x, y, a, L, bend, n=14, wob=0.05):
    """A twig's line from (x, y), setting off at angle a, `L` long, bending by `bend` over its length."""
    p = [(x, y)]
    for i in range(n):
        a += bend / n + rnd.gauss(0, wob)
        x += math.cos(a) * L / n; y += math.sin(a) * L / n
        p.append((x, y))
    return p


def along(p, t):
    f = t * (len(p) - 1); i = min(len(p) - 2, int(f)); u = f - i
    (x0, y0), (x1, y1) = p[i], p[i + 1]
    return x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, math.atan2(y1 - y0, x1 - x0)


def stem(d, p, w0, w1, c):
    for i in range(len(p) - 1):
        t = i / (len(p) - 1); w = max(1, w0 + (w1 - w0) * t)
        d.line([p[i], p[i + 1]], fill=col(c, 0.8 + 0.3 * rnd.random()), width=int(round(w)))


def needled(d, p, ln, step, c0, c1, fan, thick, light, t0=0.0):
    """Needles all along a twig, both sides, leaning toward its tip."""
    L = sum(math.dist(p[i], p[i + 1]) for i in range(len(p) - 1)); n = int(L / step)
    for i in range(n):
        t = t0 + (1 - t0) * (i + rnd.random()) / n
        x, y, a = along(p, min(t, 0.999)); tip = 1 - 0.45 * max(0, t - 0.75) / 0.25
        for s in (-1, 1, 0) if rnd.random() < 0.55 else (-1, 1):
            b = a + s * fan * rnd.uniform(0.65, 1.15) + rnd.gauss(0, 0.1); l = ln * rnd.uniform(0.7, 1.1) * tip * (0.75 if s == 0 else 1)
            k = light * rnd.uniform(0.72, 1.2) * (0.86 + 0.28 * t)
            d.line([(x, y), (x + math.cos(b) * l, y + math.sin(b) * l)], fill=col(mix(c0, c1, rnd.random() * 0.6 + 0.4 * t), k), width=thick)


def spruce():
    im = Image.new("RGBA", (R, R), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    dark, lite, wood = (34, 58, 34), (78, 108, 56), (74, 54, 38)
    main = path(0, R * 0.47, 0.03, R * 0.95, 0.10, 20, 0.02)
    # three layers, the lowest darkest: twigs off both sides, longest a third of the way out
    for layer, (li, k) in enumerate([(0.5, 0.9), (0.74, 1.0), (1.0, 0.86)]):
        n = 30
        for i in range(n):
            t = 0.02 + 0.95 * (i + rnd.random() * 0.8) / n
            x, y, a = along(main, t); s = 1 if (i + layer) % 2 else -1
            reach = (0.34 * (1 - t) ** 0.75 * (0.45 + 0.55 * min(1, t / 0.14)) + 0.055) * R * k * rnd.uniform(0.75, 1.1)
            tw = path(x, y, a + s * rnd.uniform(0.75, 1.1), reach, -s * rnd.uniform(0.3, 0.75), 10, 0.05)
            stem(d, tw, 7, 2, wood)
            m = max(3, int(reach / (R * 0.032)))
            for j in range(m):
                u = 0.12 + 0.85 * (j + rnd.random() * 0.6) / m; xx, yy, aa = along(tw, u); q = 1 if j % 2 else -1
                l2 = reach * 0.42 * (1 - u * 0.7) * rnd.uniform(0.7, 1.15)
                t2 = path(xx, yy, aa + q * rnd.uniform(0.55, 0.95), l2, -q * 0.3, 6, 0.06)
                needled(d, t2, 30, 4.6, dark, lite, 0.85, 4, li)
            needled(d, tw, 32, 4.6, dark, lite, 0.9, 4, li * 1.04)
    stem(d, main, 20, 5, wood); needled(d, main, 32, 5, dark, lite, 0.95, 4, 1.02, 0.12)
    return im


def pine():
    im = Image.new("RGBA", (R, R), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    dark, lite, wood = (44, 66, 46), (104, 128, 78), (112, 76, 50)
    main = path(0, R * 0.56, -0.05, R * 0.74, -0.2, 16, 0.05)
    brushes = []
    for i in range(17):
        t = 0.16 + 0.84 * (i + rnd.random() * 0.5) / 17; x, y, a = along(main, min(t, 0.99)); s = 1 if i % 2 else -1
        L = R * rnd.uniform(0.17, 0.33) * (1.1 - 0.5 * t)
        tw = path(x, y, a + s * rnd.uniform(0.55, 1.05), L, -s * 0.5 - 0.2, 9, 0.07); brushes.append((tw, t))
        for j in range(3):
            u = rnd.uniform(0.3, 0.85); xx, yy, aa = along(tw, u); q = 1 if j % 2 else -1
            brushes.append((path(xx, yy, aa + q * rnd.uniform(0.5, 0.9), L * rnd.uniform(0.35, 0.6), -q * 0.4, 7, 0.07), t))
    brushes.append((main, 1))
    for tw, t in brushes: stem(d, tw, 13 if tw is main else 8, 3, wood)
    rnd.shuffle(brushes)
    for k, (tw, t) in enumerate(brushes):
        needled(d, tw, 92, 2.7, dark, lite, 0.72, 4, 0.55 + 0.55 * k / len(brushes), 0.5 if tw is main else 0.22)
    return im


def leaf_shape(L, W, teeth, pts=18):
    up, dn = [], []
    for i in range(pts + 1):
        t = i / pts; w = W * (math.sin(math.pi * t ** 0.72) ** 0.9) * (1 - 0.25 * t); z = (L * 0.035 if i % 2 else 0) * teeth
        up.append((t * L, -w / 2 - z * (w > 1))); dn.append((t * L, w / 2 + z * (w > 1)))
    return up + dn[::-1]


def birch():
    im = Image.new("RGBA", (R, R), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    cols = [(92, 122, 42), (112, 142, 52), (74, 104, 38), (128, 152, 62)]; wood = (70, 48, 40)
    main = path(0, R * 0.34, 0.02, R * 0.82, 0.55, 16, 0.05); tw = [(main, 1.0)]
    for i in range(20):
        t = 0.08 + 0.9 * i / 20; x, y, a = along(main, t); s = 1 if i % 3 else -1
        L = R * rnd.uniform(0.22, 0.5) * (1.05 - 0.5 * t) * (1 if s > 0 else 0.55)
        p = path(x, y, a + s * rnd.uniform(0.5, 1.0), L, (1.0 if s > 0 else 1.4) * rnd.uniform(0.4, 1.0), 12, 0.05); tw.append((p, 0.8))
        for j in range(3):
            u = rnd.uniform(0.25, 0.85); xx, yy, aa = along(p, u)
            tw.append((path(xx, yy, aa + rnd.choice((-1, 1)) * rnd.uniform(0.4, 0.8), L * rnd.uniform(0.3, 0.5), 0.5, 8, 0.05), 0.6))
    for p, w in tw: stem(d, p, 11 * w if p is main else 4.5 * w, 2, wood)
    leaves = []
    for p, w in tw:
        L = sum(math.dist(p[i], p[i + 1]) for i in range(len(p) - 1)); n = max(3, int(L / 27))
        for i in range(n):
            x, y, a = along(p, 0.1 + 0.9 * (i + rnd.random()) / n * 0.999); leaves.append((x, y, a + (1 if i % 2 else -1) * rnd.uniform(0.5, 1.3)))
    rnd.shuffle(leaves)
    for k, (x, y, a) in enumerate(leaves):
        # (hung from its stalk, so turned downward more than its twig; each seen more or less edge-on)
        a = a * 0.6 + (math.pi / 2) * 0.4; L, W = rnd.uniform(54, 82), rnd.uniform(22, 56); c = rnd.choice(cols); li = (0.5 + 0.6 * k / len(leaves)) * rnd.uniform(0.82, 1.14)
        ca, sa = math.cos(a), math.sin(a); put = lambda q: (x + q[0] * ca - q[1] * sa, y + q[0] * sa + q[1] * ca); sh = leaf_shape(L, W, 1)
        d.polygon([put(q) for q in sh], fill=col(c, li)); half = sh[:19] + [(L, 0), (0, 0)]
        d.polygon([put(q) for q in half], fill=col(c, li * 1.13)); d.line([put((0, 0)), put((L, 0))], fill=col(c, li * 1.3), width=2)
    return im


def oak():
    src = Image.open(TEX / "leaf.png").convert("RGBA"); one = [src.crop((322, 385, 410, 502)), src.crop((434, 376, 498, 490))]
    im = Image.new("RGBA", (R, R), (0, 0, 0, 0)); d = ImageDraw.Draw(im); wood = (82, 66, 52)
    cols = [(70, 98, 36), (88, 116, 44), (56, 82, 32), (104, 126, 52)]
    main = path(0, R * 0.5, 0.0, R * 0.74, 0.1, 14, 0.13); tw = [(main, 1)]
    for i in range(15):
        t = 0.14 + 0.84 * i / 15; x, y, a = along(main, t); s = 1 if i % 2 else -1; L = R * rnd.uniform(0.16, 0.36) * (1.15 - 0.55 * t)
        p = path(x, y, a + s * rnd.uniform(0.6, 1.1), L, -s * rnd.uniform(0.1, 0.5), 9, 0.14); tw.append((p, 0.6))
        for j in range(2):
            xx, yy, aa = along(p, rnd.uniform(0.35, 0.85)); tw.append((path(xx, yy, aa + rnd.choice((-1, 1)) * 0.8, L * 0.4, 0, 6, 0.14), 0.4))
    for p, w in tw: stem(d, p, 16 * w, 3, wood)
    spots = []
    for p, w in tw:
        L = sum(math.dist(p[i], p[i + 1]) for i in range(len(p) - 1)); n = max(5, int(L / 30))
        for i in range(n): x, y, a = along(p, 0.15 + 0.849 * (i + rnd.random()) / n); spots.append((x, y, a + rnd.uniform(-1.5, 1.5)))
        x, y, a = along(p, 0.999)
        for q in range(4): spots.append((x, y, a + rnd.uniform(-1.1, 1.1)))
    rnd.shuffle(spots)
    for k, (x, y, a) in enumerate(spots):
        lf = rnd.choice(one); L = rnd.uniform(118, 168); w = int(lf.width / lf.height * L * rnd.uniform(0.6, 1.0)); q = lf.resize((max(8, w), int(L)), Image.LANCZOS)
        g = np.asarray(q, np.float32).copy(); c = np.array(rnd.choice(cols), np.float32); li = (0.5 + 0.62 * k / len(spots)) * rnd.uniform(0.85, 1.12)
        g[..., :3] = np.clip(g[..., :3] / 158.0 * c * li, 0, 255); q = Image.fromarray(g.astype(np.uint8))
        # (the stalk's at its top: turned so it points back to the twig)
        pad = Image.new("RGBA", (int(L * 2 + 8),) * 2, (0, 0, 0, 0)); pad.paste(q, (pad.width // 2 - q.width // 2, pad.height // 2)); pad = pad.rotate(-math.degrees(a - math.pi / 2), Image.BICUBIC)
        im.alpha_composite(pad, (max(0, int(x - pad.width / 2)), max(0, int(y - pad.height / 2)))) if 0 <= x - pad.width / 2 and 0 <= y - pad.height / 2 and x + pad.width / 2 < R and y + pad.height / 2 < R else None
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


sheet, alpha = np.zeros((2 * S, 2 * S, 3), np.float32), np.zeros((2 * S, 2 * S), np.float32)
for i, f in enumerate((spruce, pine, birch, oak)):
    c, a = finish(f()); y, x = (i // 2) * S, (i % 2) * S
    sheet[y:y + S, x:x + S] = c; alpha[y:y + S, x:x + S] = a
    print(f.__name__, "cover", round(float((a > 110).mean()), 2), "mean", (c * (a[..., None] / 255)).sum((0, 1)) / (a.sum() / 255))
# (a strip at each square's edge with nothing in it, so the next one never shows at the edge from far off)
for k in (0, S - 1, S, 2 * S - 1): alpha[:, max(0, k - 2):k + 3] = 0; alpha[max(0, k - 2):k + 3, :] = 0
Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8)).save(TEX / "boughs.jpg", quality=86, optimize=True)
Image.fromarray(np.clip(alpha, 0, 255).astype(np.uint8)).save(TEX / "boughs_a.jpg", quality=82, optimize=True)
