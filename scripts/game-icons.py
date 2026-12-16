#!/usr/bin/env python3
"""Builds the home screen icons for each game in src/games/catalog.ts.

A game with its own painted icon in scripts/icons/<slug>.png uses it; any other game
uses the middle square of its cover. Each icon is written at 192 and 512 pixels to
public/games/icons/. A maskable copy goes next to each one: Android crops those to a
circle or squircle that keeps only the middle 80 percent, so the art is shrunk to fit it
and a blurred, enlarged copy of the same art fills the edge that the launcher may cut.

Run from the repository root: python3 scripts/game-icons.py
"""
import re
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/games/icons"
SIZES = (192, 512)
# Share of the maskable icon the art keeps. The very corner of the art then lands 0.44 of the
# side from the centre, and anything 7 percent in from the corner (Rollbound's dice) about
# 0.38, inside the 0.4 radius circle that every launcher mask keeps.
SAFE = 0.62


def source(slug: str) -> Image.Image:
    own = ROOT / "scripts/icons" / f"{slug}.png"
    if own.exists():
        im = Image.open(own).convert("RGB")
    else:
        im = Image.open(ROOT / "public/games/covers" / f"{slug}.webp").convert("RGB")
    side = min(im.size)
    left, top = (im.width - side) // 2, (im.height - side) // 2
    return im.crop((left, top, left + side, top + side))


def maskable(im: Image.Image, size: int) -> Image.Image:
    back = im.resize((size, size), Image.LANCZOS).filter(ImageFilter.GaussianBlur(size / 24))
    inner = round(size * SAFE)
    at = (size - inner) // 2
    back.paste(im.resize((inner, inner), Image.LANCZOS), (at, at))
    return back


def main() -> None:
    catalog = (ROOT / "src/games/catalog.ts").read_text()
    slugs = re.findall(r'^\s+slug: "([a-z0-9-]+)",$', catalog, re.M)
    OUT.mkdir(parents=True, exist_ok=True)
    for slug in slugs:
        im = source(slug)
        for size in SIZES:
            im.resize((size, size), Image.LANCZOS).save(OUT / f"{slug}-{size}.png", optimize=True)
            maskable(im, size).save(OUT / f"{slug}-{size}-maskable.png", optimize=True)
        print(slug)


if __name__ == "__main__":
    main()
