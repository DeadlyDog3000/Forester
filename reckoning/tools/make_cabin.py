#!/usr/bin/env python3
# ===========================================================================
#  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
# ===========================================================================
# The log cabin's two stuffs, made from nothing: weathered timber (its grain running across the picture, with the knots it
# bends round and the long splits it opens in as it dries) and rough field stone. Each tiles both ways, and has its own
# colour (art/tex/timber.jpg, fieldstone.jpg) and the way each part of it faces (timber_n.jpg, fieldstone_n.jpg).
#   python3 tools/make_cabin.py
import numpy as np, os
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art', 'tex')
R = np.random.default_rng(1683)

def noise(h, w, fu, fv, p=1.0, seed=None):
    """smooth tiling noise: blobs about 1/fu of the width long and 1/fv of the height tall, finer detail falling off as p"""
    r = np.random.default_rng(seed if seed is not None else R.integers(1 << 30))
    f = np.fft.rfft2(r.normal(size=(h, w))); y = np.fft.fftfreq(h) * h; x = np.fft.rfftfreq(w) * w
    k = np.sqrt((x[None] / fu) ** 2 + (y[:, None] / fv) ** 2); a = 1 / (1 + k ** 2) ** (p + .5); a[0, 0] = 0
    n = np.fft.irfft2(f * a, (h, w)); return n / n.std()
def sample(a, y, x):
    h, w = a.shape; x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = x - x0; fy = y - y0
    g = lambda j, i: a[j % h, i % w]; return (g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy) + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def normals(H, s, h, w):
    dx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * s; dy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * s
    n = np.stack([-dx, dy, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * .5 + .5
save = lambda a, n, q=86: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, n), quality=q)

# ---- timber: 2 m along, 1 m round ----
def timber():
    h, w = 1024, 2048; V, U = np.mgrid[0:h, 0:w].astype(float)
    warp = noise(h, w, 3, 3, 1.2) * 9 + noise(h, w, 9, 8, 1.2) * 2.2
    dark = np.zeros((h, w)); dip = np.zeros((h, w)); ring = np.zeros((h, w))
    # knots: the grain parts round each
    for _ in range(15):
        cx, cy, r = R.uniform(0, w), R.uniform(0, h), R.uniform(9, 21); dx = (U - cx + w / 2) % w - w / 2; dy = (V - cy + h / 2) % h - h / 2
        e = np.hypot(dx / 1.35, dy); warp += np.sign(dy) * r * 1.5 * np.exp(-(dx / (r * 4.2)) ** 2) * np.exp(-np.abs(dy) / (r * 2.6)) * (np.abs(dy) > .2)
        k = ss(r * 1.05, r * .8, e + noise(h, w, 60, 60, .8)[:1, :1] * 1.5); dark = np.maximum(dark, k * (.62 + .2 * np.sin(e * 1.1))); dark = np.maximum(dark, .5 * np.exp(-((e - r) / 3.2) ** 2)); dip += k * np.clip(1 - e / r, 0, 1) * .6 - .35 * np.exp(-((e - r * 1.1) / 4) ** 2) * -1
    # the grain: streaks fifty times as long as they're broad, early wood and late, and the fine fibre over them
    G1 = noise(h, w, 2.2, 55, .55); G2 = noise(h, w, 5, 230, .5); G3 = noise(h, w, 26, 420, .25); y = V - warp
    g1, g2, g3 = sample(G1, y, U), sample(G2, y, U), sample(G3, y, U); flow = .5 * g1 + .42 * g2 + .3 * g3
    # splits: long, tapering, along the grain, and gathered where the log dries fastest
    crack = np.zeros((h, w)); lip = np.zeros((h, w))
    for n in range(46):
        L = R.uniform(120, 900) * (1.25 if n < 8 else .7); cx, cy = R.uniform(0, w), R.uniform(0, h); wd = R.uniform(1., 2.2) * (2.3 if n < 8 else .8); dx = (U - cx + w / 2) % w - w / 2
        if abs(L) > w * .9: L = w * .9
        wob = (noise(1, w, 12, 1, .8, 900 + n) * 1.6 + noise(1, w, 40, 1, .7, 1900 + n) * .7)[0]; dy = (y - cy - wob[None] + h / 2) % h - h / 2; t = np.clip(1 - (2 * dx / L) ** 2, 0, 1); q = wd * np.sqrt(t) * (1 + .3 * noise(1, w, 50, 1, .6, 2900 + n)[0][None])
        m = (t > 0) & (q > .05); crack = np.maximum(crack, np.where(m, np.exp(-(dy / np.maximum(q, .3)) ** 2) * ss(0, .25, t), 0)); lip += np.where(m, np.exp(-(np.abs(dy) - q * 2.4) ** 2 / (2 * (q + 1) ** 2)) * .18 * ss(0, .3, t), 0)
    # the axe's long flat facets, and where the sap ran and the weather got at it
    facet = noise(h, w, 9, 7, 2.2); blot = noise(h, w, 4, 5, .9); stain = noise(h, w, 2, 11, .7)
    base = np.array([.49, .415, .325]); grey = np.array([.475, .445, .40]); honey = np.array([.545, .435, .31]); umber = np.array([.245, .175, .12])
    k = ss(-1.1, 1.3, blot)[..., None]; col = base * (1 - k) + grey * k; k = (ss(.5, 1.9, stain) * .65)[..., None]; col = col * (1 - k) + honey * k
    lum = 1 + .17 * np.tanh(flow) + .05 * facet * .6; col = col * lum[..., None]; k = (ss(.4, 2.2, g2 * .8 + g1 * .6) * .42)[..., None]; col = col * (1 - k) + umber * 1.45 * k
    k = np.clip(dark, 0, 1)[..., None] * .8; col = col * (1 - k) + umber * k; k = np.clip(crack, 0, 1)[..., None] * .93; col = col * (1 - k) + np.array([.06, .042, .03]) * k; col *= (1 + lip * .5)[..., None]
    H = .55 * np.tanh(g1 * .8) + .42 * np.tanh(g2) + .25 * g3 + facet * 1.5 + blot * .4 - crack * 5.5 - dark * .8 + lip * 1.6 + dip * .7
    save(col, 'timber.jpg'); save(normals(H, .42, h, w), 'timber_n.jpg', 84); print('timber', col.mean((0, 1)))

# ---- field stone: 1 m square ----
def stone():
    h = w = 1024; big = noise(h, w, 3, 3, 1.1); mid = noise(h, w, 14, 14, .9); fine = noise(h, w, 90, 90, .35); gr = noise(h, w, 260, 260, .2); pits = ss(1.35, 2.2, noise(h, w, 55, 55, .7)); lich = ss(.95, 1.5, noise(h, w, 9, 9, .55) + .35 * mid)
    vein = np.exp(-(noise(h, w, 4, 7, 1.3) / .05) ** 2) * ss(-.2, .8, big)
    col = np.ones((h, w, 3)) * np.array([.46, .445, .42]); col *= (1 + .10 * big + .09 * mid + .07 * fine + .085 * gr)[..., None]; k = (ss(0, 1.6, noise(h, w, 5, 5, 1.)) * .35)[..., None]; col = col * (1 - k) + np.array([.47, .40, .32]) * k
    col = col * (1 - pits[..., None] * .5); k = vein[..., None] * .35; col = col * (1 - k) + np.array([.66, .64, .60]) * k; k = lich[..., None] * .3; col = col * (1 - k) + np.array([.52, .53, .44]) * k
    H = big * 3.2 + mid * 2.4 + fine * .8 + gr * .28 - pits * 2.2 + lich * .5; save(col, 'fieldstone.jpg'); save(normals(H, .30, h, w), 'fieldstone_n.jpg', 84); print('stone', col.mean((0, 1)))
if __name__ == '__main__': timber(); stone()
