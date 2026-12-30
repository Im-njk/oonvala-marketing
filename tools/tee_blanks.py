"""Turn Qikink's own oversized-tee photos (incoming/qk, from their designer) into render_v2 blanks.

UC22 Classic: one white photo + a garment mask -> /home/claude/qkblanks/full/UC22-<view>.png (R = mask, G = shading)
UC61 Acid Wash: real photos per colour -> /home/claude/qkblanks/full/UC61-<code>-<view>.png (784 x 1006 on a backdrop)
"""
import os, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
SRC = "/home/claude/qkblanks/tee"
BL = "/home/claude/qkblanks/full"
W, H = 784, 1006
GARMENT_W = 660          # garment width on the photo, sleeve to sleeve
CENTRE_Y = 500


def place(rgba, bbox_w, bbox):
    """Scale so the garment is GARMENT_W wide and centre it in a 784 x 1006 frame."""
    s = GARMENT_W / bbox_w
    im = rgba.resize((round(rgba.width * s), round(rgba.height * s)), Image.LANCZOS)
    x0, y0, x1, y1 = [round(v * s) for v in bbox]
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    canvas.alpha_composite(im, (W // 2 - (x0 + x1) // 2, CENTRE_Y - (y0 + y1) // 2))
    return canvas


def uc22():
    for view in ("front", "back"):
        white = Image.open(f"{SRC}/UC22-{view}-white.webp").convert("RGBA")
        mask = Image.open(f"{SRC}/UC22-{view}-color.png").convert("RGBA")
        bbox = mask.getchannel("A").point(lambda a: 255 if a > 128 else 0).getbbox()
        w = place(white, bbox[2] - bbox[0], bbox)
        m = place(mask, bbox[2] - bbox[0], bbox)
        a = np.asarray(w).astype(np.float32)
        L = a[..., :3].mean(axis=2)
        R = np.asarray(m.getchannel("A"))
        G = np.clip(L, 0, 255).astype(np.uint8)
        G[R < 8] = 0
        Image.fromarray(np.dstack([R, G, np.zeros_like(R)]).astype(np.uint8)).save(f"{BL}/UC22-{view}.png")


def uc61():
    import render_v2 as rv
    names = {"Bk": "Black", "Mn": "Maroon", "Nb": "Navy", "OG": "OliveGreen", "Gn": "Green"}
    for i, (code, name) in enumerate(names.items()):
        for view in ("front", "back"):
            im = Image.open(f"{SRC}/UC61-{name}-{view}.webp").convert("RGBA")
            bbox = im.getchannel("A").point(lambda a: 255 if a > 128 else 0).getbbox()
            g = place(im, bbox[2] - bbox[0], bbox)
            a = np.asarray(g).astype(np.float32) / 255
            m = a[..., 3:4]
            out = rv.with_backdrop(a[..., :3], m, i % len(rv.BACKDROPS))
            Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(f"{BL}/UC61-{code}-{view}.png")


if __name__ == "__main__":
    uc22(); uc61(); print("ok")
