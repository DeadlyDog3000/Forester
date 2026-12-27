#!/usr/bin/env python3
"""Redraw the story scenes with Nano Banana, then cut each to 480x270 pixels and a locked
palette, saved at twice that so it shows large and crisp in the game.

    python3 tools/redo_scenes.py            every scene
    python3 tools/redo_scenes.py cut3_flight vig_village

The prompts are art/prompts/<scene>.txt; the full-size pictures land in
art/scenes_raw/ (not kept in git), the game's in assets/sprites/ui/.
"""
import concurrent.futures as cf
import pathlib
import sys

from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import gen_art

ROOT = pathlib.Path(__file__).resolve().parent.parent
UI, RAW, PROMPTS = ROOT / "assets/sprites/ui", ROOT / "art/scenes_raw", ROOT / "art/prompts"
SCENES = ("cut1_hamburg cut2_accusation cut3_flight cut4_clearing ruins_scene vig_cabindone vig_firstchild "
          "vig_firstrecruit vig_firstwar vig_firstwinter vig_settlement vig_village").split()
MODEL = "gemini-nano-banana-3"


def palette(im, area=56, accents=40):
    """A palette voted on by area loses every candle, torch and lit window to the
    acres of dark round it, and they come back grey. So after the first vote,
    the pixels it served worst get a vote of their own."""
    q = im.quantize(colors=area, method=Image.MEDIANCUT, dither=Image.NONE).convert("RGB")
    a, b = im.load(), q.load()
    miss = sorted(((sum((x - y) ** 2 for x, y in zip(a[i, j], b[i, j])), a[i, j])
                   for j in range(im.height) for i in range(im.width)), reverse=True)[:im.width * im.height // 25]
    strip = Image.new("RGB", (len(miss), 1)); strip.putdata([c for _, c in miss])
    cols = [c for _, c in q.getcolors(1 << 20)]
    cols += [c for _, c in strip.quantize(colors=accents, method=Image.MEDIANCUT, dither=Image.NONE).convert("RGB").getcolors(1 << 20)]
    pal = Image.new("P", (1, 1)); flat = [v for c in cols for v in c]
    pal.putpalette(flat + flat[:3] * (256 - len(cols)))
    return pal


def cut(k):
    im = Image.open(RAW / f"{k}.png").convert("RGB")
    w, h = im.size
    if w * 9 > h * 16:
        nw = h * 16 // 9; im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = w * 9 // 16; im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    im = im.resize((480, 270), Image.LANCZOS)
    im.quantize(palette=palette(im), dither=Image.NONE).resize((960, 540), Image.NEAREST).save(UI / f"{k}.png", optimize=True)


def redo(k):
    gen_art.generate((PROMPTS / f"{k}.txt").read_text(), RAW / f"{k}.png", model=MODEL, aspect="16:9")
    cut(k)
    return k


if __name__ == "__main__":
    want = sys.argv[1:] or SCENES
    with cf.ThreadPoolExecutor(12) as ex:
        jobs = {ex.submit(redo, k): k for k in want}
        for j in cf.as_completed(jobs):
            try: print("drew", j.result())
            except BaseException as e: print("FAILED", jobs[j], repr(e)[:200])
