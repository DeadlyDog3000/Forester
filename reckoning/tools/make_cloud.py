#!/usr/bin/env python3
"""The noise the clouds are made of: art/tex/cloud.png (our own, worked out here — no photograph).

    python3 reckoning/tools/make_cloud.py

A cube of noise, 64 to a side, that repeats on every side, laid out as 8 x 8 slices in one picture:
  red    billowing masses (Perlin noise eaten into by Worley cells), the clouds' bodies
  green  broad cells, for their lumps
  blue   fine cells, for the fraying at their edges
"""
import pathlib

import numpy as np
from PIL import Image

N = 64
rng = np.random.default_rng(1683)


def worley(f):
    """1 at the middle of a cell, 0 at its edges; f cells to a side, repeating."""
    pts = rng.random((f, f, f, 3))
    g = (np.stack(np.meshgrid(*[np.arange(N)] * 3, indexing="ij"), -1) + 0.5) / N * f
    i = np.floor(g).astype(int)
    best = np.full((N, N, N), 9.0)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                j = i + np.array([a, b, c])
                p = j + pts[j[..., 0] % f, j[..., 1] % f, j[..., 2] % f]
                best = np.minimum(best, ((g - p) ** 2).sum(-1))
    return 1 - np.clip(np.sqrt(best), 0, 1)


def perlin(f):
    gr = rng.normal(size=(f, f, f, 3))
    gr /= np.linalg.norm(gr, axis=-1, keepdims=True)
    g = (np.stack(np.meshgrid(*[np.arange(N)] * 3, indexing="ij"), -1) + 0.5) / N * f
    i = np.floor(g).astype(int); u = g - i; w = u * u * u * (u * (u * 6 - 15) + 10)
    out = np.zeros((N, N, N))
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                o = np.array([a, b, c]); j = (i + o) % f
                d = (gr[j[..., 0], j[..., 1], j[..., 2]] * (u - o)).sum(-1)
                k = np.where(o == 1, w, 1 - w).prod(-1)
                out += d * k
    return out


def remap(x, a, b, c, d):
    return c + (x - a) / (b - a) * (d - c)


per = sum(perlin(4 * 2 ** k) * 0.5 ** k for k in range(4))
per = np.clip(per * 0.9 + 0.5, 0, 1)
w4, w8, w16, w32 = worley(4), worley(8), worley(16), worley(32)
low = w4 * 0.625 + w8 * 0.25 + w16 * 0.125
body = np.clip(remap(per, 0, 1, low * 0.9, 1), 0, 1)
fine = w8 * 0.55 + w16 * 0.3 + w32 * 0.15


def spread(a):
    lo, hi = np.percentile(a, [0.5, 99.5])
    return (np.clip((a - lo) / (hi - lo), 0, 1) * 255).round().astype(np.uint8)


vol = np.stack([spread(body), spread(low), spread(fine)], -1)
sheet = np.zeros((8 * N, 8 * N, 3), np.uint8)
for k in range(N):
    sheet[(k // 8) * N:(k // 8 + 1) * N, (k % 8) * N:(k % 8 + 1) * N] = vol[k]
out = pathlib.Path(__file__).resolve().parents[1] / "art" / "tex" / "cloud.png"
Image.fromarray(sheet).save(out, optimize=True)
print(out, out.stat().st_size // 1024, "KB")
