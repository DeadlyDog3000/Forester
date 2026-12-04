#!/usr/bin/env python3
"""Draw the ground of the colony: meadow, winter, lanes and trodden yards.

Everything here is drawn from code, so it is ours to use and can be drawn again
the same way. One palette for all of it, and one pixel size: an art pixel is
two world pixels, as the people, the trees and the spruce woods already are.

    python3 tools/ground_art.py

Writes into assets/sprites/env/:
  meadow.png, meadow_w.png      256 px seamless ground, drawn at 512 world px
  lane_0..15.png, lane_w_*.png  16 px road tiles (bitmask 1=N 2=E 4=S 8=W)
  yard.png, yard_w.png          the trodden ground before a door
  tuft.png, tuft_w.png          a tuft of wild grass (the seed patch)

The old meadow was one dark tile (#0f2f20 on average) hardly lighter than the
spruces (#1e3229), so the woods sank into it and everybody stood on carpet.
This one is a muted summer meadow a few steps lighter, mottled at three sizes
so the repeat does not show, with blades, clover and the odd flower.
"""
import math
import pathlib
import random

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "sprites" / "env"


def hexrgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


# ---- seamless value noise on a torus ----
def tor_noise(size, cell, seed):
    rnd = random.Random(seed)
    n = size // cell
    g = [[rnd.random() for _ in range(n)] for _ in range(n)]

    def at(x, y):
        fx, fy = x / cell, y / cell
        x0, y0 = int(fx) % n, int(fy) % n
        x1, y1 = (x0 + 1) % n, (y0 + 1) % n
        tx, ty = fx - int(fx), fy - int(fy)
        tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
        a = g[y0][x0] + (g[y0][x1] - g[y0][x0]) * tx
        b = g[y1][x0] + (g[y1][x1] - g[y1][x0]) * tx
        return a + (b - a) * ty
    return at


def ramp(pal, t):
    t = max(0.0, min(0.999, t))
    return pal[int(t * len(pal))]


# ---- the meadow ----
SUMMER = [hexrgb(c) for c in ("#33432b", "#394b30", "#405334", "#475b38", "#4f633d", "#576b43")]
DRY = hexrgb("#6b6c42")
WINTER = [hexrgb(c) for c in ("#b9c4cc", "#c8d2d8", "#d4dde2", "#dfe6ea", "#e8eef1", "#f1f5f6")]


def meadow(winter, seed=1683):
    S = 256
    img = Image.new("RGB", (S, S))
    px = img.load()
    big, mid, fine, dry = tor_noise(S, 64, seed), tor_noise(S, 16, seed + 1), tor_noise(S, 4, seed + 2), tor_noise(S, 32, seed + 3)
    rnd = random.Random(seed + 9)
    pal = WINTER if winter else SUMMER
    for y in range(S):
        for x in range(S):
            t = big(x, y) * 0.34 + mid(x, y) * 0.36 + fine(x, y) * 0.30
            # an ordered dither between the steps: printed, not airbrushed
            t += ((x * 3 + y * 5) % 4 - 1.5) * 0.018
            c = ramp(pal, (t - 0.18) / 0.64)
            if not winter:
                # sun-dried ground worked in a few pixels at a time, never a blot
                k = max(0.0, dry(x, y) - 0.55) * 1.6
                if k > 0 and ((x * 7 + y * 13) % 5) < k * 5:
                    c = tuple(int(a + (b - a) * 0.45) for a, b in zip(c, DRY))
            px[x, y] = c
    # blades: short upright strokes, lit at the tip
    for _ in range(5200 if not winter else 700):
        x, y = rnd.randrange(S), rnd.randrange(S)
        h = rnd.choice((2, 2, 3))
        base = px[x, y]
        lit = tuple(min(255, v + (16 if winter else 22)) for v in base)
        dark = tuple(max(0, v - (14 if winter else 18)) for v in base)
        px[x, (y + 1) % S] = dark
        for k in range(h):
            px[x, (y - k) % S] = lit if k == h - 1 else base
    if not winter:
        # clover and flowers, few and muted: cream, faded cornflower, ochre
        for _ in range(70):
            x, y = rnd.randrange(S), rnd.randrange(S)
            c = hexrgb("#5f8048")
            for dx, dy in ((0, 0), (1, 0), (0, 1)):
                px[(x + dx) % S, (y + dy) % S] = c
        for col, n in (("#d8cfa4", 40), ("#8e9cbc", 18), ("#c7a24c", 22)):
            for _ in range(n):
                x, y = rnd.randrange(S), rnd.randrange(S)
                px[x, y] = hexrgb(col)
                px[x, (y + 1) % S] = tuple(max(0, v - 60) for v in hexrgb(col))
    else:
        # grass tips through the snow, and the blue of the hollows
        for _ in range(260):
            x, y = rnd.randrange(S), rnd.randrange(S)
            px[x, y] = hexrgb("#6f7c5c")
            px[x, (y - 1) % S] = hexrgb("#8a9672")
    return img


# ---- lanes ----
DIRT = [hexrgb(c) for c in ("#4f3b27", "#5c4630", "#6a5238", "#775e41", "#836a4b")]
SNOWLANE = [hexrgb(c) for c in ("#6f665a", "#80776a", "#92897c", "#a49c90", "#b6afa4")]
L = 16
LO, HI = 3, 13          # the lane is ten art pixels wide, centred


def lane(bits, winter):
    """One tile. Inside two pixels of any edge the lane is exactly LO..HI wide,
    so every tile meets its neighbour on the same pixels; in between, its sides
    are ragged and the ruts run along it."""
    rnd = random.Random(bits * 31 + (7 if winter else 0))
    img = Image.new("RGBA", (L, L), (0, 0, 0, 0))
    px = img.load()
    n, e, s, w = bits & 1, bits & 2, bits & 4, bits & 8
    pal = SNOWLANE if winter else DIRT
    tex = tor_noise(16, 4, 40 + bits)
    c = L / 2

    def inside(x, y):
        X, Y = x + 0.5, y + 0.5
        r = 5.6 if bits else 4.4                 # a lone tile is a worn patch
        if (X - c) ** 2 + (Y - c) ** 2 <= r * r:
            return True
        if n and Y <= c and LO <= x < HI: return True
        if s and Y >= c and LO <= x < HI: return True
        if w and X <= c and LO <= y < HI: return True
        if e and X >= c and LO <= y < HI: return True
        return False

    for y in range(L):
        for x in range(L):
            ok = inside(x, y)
            # ragged sides, but never within two pixels of a joining edge
            near_edge = x < 2 or y < 2 or x > L - 3 or y > L - 3
            if not near_edge and rnd.random() < 0.22:
                nb = [inside(x + 1, y), inside(x - 1, y), inside(x, y + 1), inside(x, y - 1)]
                if ok and not all(nb):
                    ok = False
                elif not ok and any(nb) and rnd.random() < 0.5:
                    ok = True
            if not ok:
                continue
            t = tex(x, y) * 0.7 + rnd.random() * 0.3
            col = ramp(pal, t * 0.8 + 0.15)
            # the ruts: a darker line a pixel in from each side, along the lane
            horiz = (w or e) and not (n or s)
            vert = (n or s) and not (w or e)
            if ((vert and x in (LO + 2, HI - 3)) or (horiz and y in (LO + 2, HI - 3))) and rnd.random() < 0.7:
                col = pal[1]
            px[x, y] = col + (255,)
    # a pebble or two
    for _ in range(2):
        x, y = rnd.randrange(5, 11), rnd.randrange(5, 11)
        if px[x, y][3]:
            px[x, y] = hexrgb("#9a8f7c" if not winter else "#7d776c") + (255,)
    return img


# ---- the yard before a door ----
def yard(winter):
    W, H = 64, 30
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = img.load()
    rnd = random.Random(77 + winter)
    pal = SNOWLANE if winter else DIRT
    tex = tor_noise(64, 8, 91)
    for y in range(H):
        for x in range(W):
            d = ((x - W / 2 + 0.5) / (W / 2)) ** 2 + ((y - H / 2 + 0.5) / (H / 2)) ** 2
            edge = 0.55 + tex(x, y) * 0.5
            if d > edge:
                continue
            # thinning toward the rim in a dither, so it wears into the grass
            if d > edge - 0.28 and ((x + y * 2) % 3 == 0 or rnd.random() < (d - edge + 0.28) * 2.2):
                continue
            a = 175 if d < edge - 0.3 else 130
            px[x, y] = ramp(pal, tex(x * 2 % 64, y * 2 % 64) * 0.6 + 0.4) + (a,)
    return img


# ---- the seed patch: wild grass in the meadow's own greens ----
def tuft(winter):
    S = 32
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    px = img.load()
    rnd = random.Random(5 + winter)
    stem = [hexrgb(c) for c in (("#5e6a3a", "#76824a", "#93995c", "#b5ae6d") if not winter else ("#7c8466", "#959b7c", "#b0b496", "#cfd1c0"))]
    for _ in range(15):
        bx = rnd.uniform(9, 23)
        lean = rnd.uniform(-0.45, 0.45)
        h = rnd.randint(9, 17)
        for k in range(h):
            x = int(round(bx + lean * k + 0.15 * lean * k * k / h))
            y = S - 3 - k
            if 0 <= x < S and 0 <= y < S:
                px[x, y] = stem[min(3, k * 4 // h)] + (255,)
        # the seed head, which is what the colony comes for
        tx = int(round(bx + lean * h + 0.15 * lean * h))
        for dy in (0, 1, 2):
            y = S - 3 - h - dy
            if 0 <= tx < S and 0 <= y < S:
                px[tx, y] = hexrgb("#c9b46a" if not winter else "#d8d2b4") + (255,)
    # a shadow at the root
    for x in range(10, 23):
        if not px[x, S - 2][3]:
            px[x, S - 2] = (20, 30, 18, 90)
    return img


def main():
    meadow(False).save(OUT / "meadow.png")
    meadow(True).save(OUT / "meadow_w.png")
    for b in range(16):
        lane(b, False).save(OUT / f"lane_{b}.png")
        lane(b, True).save(OUT / f"lane_w_{b}.png")
    yard(0).save(OUT / "yard.png")
    yard(1).save(OUT / "yard_w.png")
    tuft(0).save(OUT / "tuft.png")
    tuft(1).save(OUT / "tuft_w.png")
    print("ground drawn")


if __name__ == "__main__":
    main()
