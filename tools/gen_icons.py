#!/usr/bin/env python3
"""Make the app's icons from the Family Hub logo the Home Assistant integration uses.

Run from the app folder:  python3 tools/gen_icons.py [path to the integration repo, default ../ksh-family-hub]
"""
import sys
from pathlib import Path

from PIL import Image

APP = Path(__file__).resolve().parent.parent
HUB = Path(sys.argv[1] if len(sys.argv) > 1 else APP.parent / "ksh-family-hub")
OUT = APP / "assets" / "images"

logo = Image.open(HUB / "custom_components" / "ksh_family_hub" / "brand" / "icon@2x.png").convert("RGB")
# the background is not quite flat, so take the usual colour around the edge
ring = [logo.getpixel((x, y)) for x in range(4, logo.width - 4, 7) for y in (4, logo.height - 5)]
BG = tuple(sorted(p[c] for p in ring)[len(ring) // 2] for c in range(3))


def cut_out(image):
    """The mark and the words without their dark background."""
    out = image.convert("RGBA")
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, _ = px[x, y]
            distance = max(abs(r - BG[0]), abs(g - BG[1]), abs(b - BG[2]))
            alpha = max(0, min(255, (distance - 12) * 255 // 40))
            px[x, y] = (r, g, b, alpha)
    return out


def centred(art, canvas, side, background=(0, 0, 0, 0)):
    """`art` scaled to `side` pixels (its longer edge) in the middle of a square canvas."""
    scale = side / max(art.size)
    art = art.resize((round(art.width * scale), round(art.height * scale)), Image.LANCZOS)
    out = Image.new("RGBA", (canvas, canvas), background)
    out.alpha_composite(art, ((canvas - art.width) // 2, (canvas - art.height) // 2))
    return out


def white(art):
    out = Image.new("RGBA", art.size, (255, 255, 255, 0))
    out.putalpha(art.getchannel("A"))
    return out


full = cut_out(logo)
# the house mark alone, without the words under it: for places too small to read them
mark = full.crop((0, 0, full.width, round(full.height * 0.72)))
mark = mark.crop(mark.getchannel("A").point(lambda a: 255 if a > 60 else 0).getbbox())

logo.resize((1024, 1024), Image.LANCZOS).save(OUT / "icon.png")
# Android may cut an adaptive icon to a circle, so the art stays inside the middle of the picture
centred(full, 1024, 600).save(OUT / "android-icon-foreground.png")
Image.new("RGB", (1024, 1024), BG).save(OUT / "android-icon-background.png")
centred(white(full), 1024, 600).save(OUT / "android-icon-monochrome.png")
centred(full, 512, 512).save(OUT / "splash-icon.png")
centred(white(mark), 96, 88).save(OUT / "notification-icon.png")
print("background #%02X%02X%02X" % BG)
