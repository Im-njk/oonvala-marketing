"""Product photos for Vale 02: each design printed on Qikink's own garment photos.

Inputs (made once from Qikink's designer, see README):
  /home/claude/qkblanks/full/<STYLE>-<view>.png       R = garment mask, G = fabric shading
  /home/claude/qkblanks/full/<STYLE>-<view>-rgb.png   the photo as shot (model, trousers, white garment)
  /home/claude/qkblanks/full/UH62-<colour>-<view>.png real acid-wash photos per colour
  /home/claude/qkblanks/full/<STYLE>-model*.png       all-over-print styles: R = garment transparency
Writes assets/p/<slug>-<colour>-<view>.jpg (784 x 980).
"""
import json, os, sys
import numpy as np
import cv2
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BL = "/home/claude/qkblanks/full"
PF = "/home/claude/designs/print-files-v2"
OUT = f"{ROOT}/assets/p"
OAT = np.array([234, 227, 214], np.float32) / 255
os.makedirs(OUT, exist_ok=True)

cat = json.load(open(f"{ROOT}/data/catalog.json", encoding="utf-8"))

# where prints sit on each photo: view -> placement -> (centre x, top y, pixels per inch). Photos are 784 x 1006.
PPI = 24
SPOTS = {
    "UH24": {"front": {"fr": (392, 290, PPI), "lp": (470, 300, PPI)}, "back": {"bk": (392, 290, PPI)},
             "sleeve": {"ls": (385, 330, 30)}},
    "UH83": {"front": {"fr": (392, 405, PPI), "lp": (470, 415, PPI)}, "back": {"bk": (392, 335, PPI)},
             "sleeve": {"ls": (385, 330, 30)}},
    "UH38": {"front": {"lp": (472, 330, PPI)}, "back": {"bk": (392, 300, PPI)},
             "sleeve": {"ls": (352, 360, 30)}},
    "UH62": {"front": {"fr": (392, 300, PPI)}, "back": {"bk": (392, 350, PPI)}},
    "FC32": {"front": {"fr": (369, 300, 28), "lp": (452, 312, 26)}, "back": {"bk": (369, 390, 28)}},
    "UH26": {"front": {"fr": (392, 240, 26), "lp": (468, 262, 24)}, "back": {"bk": (392, 220, 26)}, "sleeve": {"ls": (398, 330, 30)}},
    "UH35": {"front": {"fr": (392, 232, 26), "lp": (470, 255, 24)}, "back": {"bk": (392, 212, 26)}},
    "UH32": {"front": {"fr": (392, 300, PPI), "lp": (462, 335, PPI)}, "back": {"bk": (392, 300, PPI)}},
    "UJ31": {"front": {"lp": (497, 292, PPI)}, "back": {"bk": (392, 232, PPI)}},
    # oversized tees (blanks made by tools/tee_blanks.py): garment ~23 px per inch
    "UC22": {"front": {"fr": (392, 275, 22)}, "back": {}},
    "UC61": {"front": {"fr": (392, 275, 22)}, "back": {}},
}
AOP_TILE_PX = {"UA26": 300, "UA30": 300, "FA30": 280}  # size of one 10-inch pattern tile on the photo

_cache = {}
def load(path, mode="RGB"):
    k = (path, mode)
    if k not in _cache:
        _cache[k] = np.asarray(Image.open(path).convert(mode)).astype(np.float32) / 255
    return _cache[k]

def design(code, ppi):
    """Print file scaled to the photo: the file is 300 DPI."""
    path = f"{PF}/{code}.png"
    if not os.path.exists(path):
        path = f"{PF}/../print-files-v3/{code}.png"
    if not os.path.exists(path):
        path = f"{PF}/../print-files-v4/{code}.png"
    if not os.path.exists(path):
        path = f"/home/claude/tees5/{code}.png"
    im = Image.open(path).convert("RGBA")
    s = ppi / 300.0
    im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255

# Studio backdrops instead of a flat colour: a soft lit plaster wall, picked per product so the shop grid varies.
BACKDROPS = [("#E7DDCC", "#CFC2AC"), ("#D5D9CC", "#B5BBA9"), ("#E3CDBB", "#C9AC95"),
             ("#DAD6CF", "#BDB7AD"), ("#D2D8DE", "#B3BBC4")]
_bd = {}
def backdrop(i, shape=(1006, 784)):
    if i in _bd:
        return _bd[i]
    hi, lo = [np.array([int(h[k:k + 2], 16) for k in (1, 3, 5)], np.float32) / 255 for h in BACKDROPS[i]]
    H, W = shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    light = np.exp(-(((xx - W * 0.3) / (W * 0.9)) ** 2 + ((yy - H * 0.2) / (H * 0.85)) ** 2))   # soft key light, top left
    img = lo + (hi - lo) * light[..., None]
    rng = np.random.default_rng(7 + i)
    grain = cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), 1.2)
    blot = cv2.GaussianBlur(rng.normal(0, 1, (H // 8, W // 8)).astype(np.float32), (0, 0), 3)
    blot = cv2.resize(blot, (W, H))
    img = img * (1 + 0.018 * grain[..., None] + 0.03 * blot[..., None])                      # plaster texture
    floor = np.clip((yy - H * 0.86) / 40, 0, 1)[..., None]                                     # a ledge at the bottom
    img = img * (1 - 0.07 * floor)
    _bd[i] = np.clip(img, 0, 1)
    return _bd[i]

def with_backdrop(img, m, i):
    """Garment over the backdrop, with a soft contact shadow under it."""
    bd = backdrop(i).copy()
    sh = cv2.GaussianBlur(m[..., 0], (0, 0), 22)
    sh = np.roll(np.roll(sh, 16, axis=0), 10, axis=1)
    bd *= (1 - 0.32 * sh[..., None])
    return img * m + bd * (1 - m)

def tint(style, view, hexc):
    pk = load(f"{BL}/{style}-{view}.png")
    m = pk[..., 0:1] ** 1.6                       # a little tighter, so no light fringe at the edge
    S = pk[..., 1:2]
    ref = np.percentile(S[m[..., 0] > 0.9], 97) if (m > 0.9).any() else 1
    Sn = np.clip(S / max(ref, 1e-3), 0, 1.05)
    c = np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    g = np.clip(c * Sn, 0, 1)
    rgb_path = f"{BL}/{style}-{view}-rgb.png"
    base = load(rgb_path) if os.path.exists(rgb_path) else np.broadcast_to(OAT, g.shape)
    return g * m + base * (1 - m), m, Sn

def paste(img, art, cx, top, shade):
    h, w = art.shape[:2]
    x0, y0 = int(round(cx - w / 2)), int(round(top))
    H, W = img.shape[:2]
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if xa >= xb or ya >= yb:
        return img
    a = art[ya - y0:yb - y0, xa - x0:xb - x0]
    sh = shade[ya:yb, xa:xb]
    rgb = a[..., :3] * np.clip(0.55 + 0.45 * sh, 0.55, 1.05)   # ink follows the folds of the fabric
    al = a[..., 3:4] * 0.97
    img[ya:yb, xa:xb] = img[ya:yb, xa:xb] * (1 - al) + rgb * al
    return img

def shade_from(img, mask):
    L = img.mean(axis=2, keepdims=True)
    blur = cv2.GaussianBlur(L, (0, 0), 18)[..., None]
    return np.clip(L / np.maximum(blur, 1e-3), 0.7, 1.2) if mask is None else np.clip(L / np.maximum(blur, 1e-3), 0.7, 1.2)

def save(img, path):
    img = img[13:993]  # 1006 -> 980 tall, same frame as Vale 01 photos
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(path, quality=86)

def pattern(code, tile_px, shape):
    t = Image.open(f"{PF}/{code}.png").convert("RGB").resize((tile_px, tile_px), Image.LANCZOS)
    t = np.asarray(t).astype(np.float32) / 255
    reps = (shape[0] // tile_px + 2, shape[1] // tile_px + 2, 1)
    return np.tile(t, reps)[:shape[0], :shape[1]]

def render_dtg(p, c, view):
    st = p["style"]
    ink = c.get("way") or ("L" if c["ink"] == "light" else "D")
    if st in ("UH62", "UC61"):
        img = load(f"{BL}/{st}-{c['code']}-{view}.png").copy()
        shade = shade_from(img, None)
    else:
        g, m, Sn = tint(st, view, c["hex"])
        img = g.copy()
        if not os.path.exists(f"{BL}/{st}-{view}-rgb.png"):
            img = with_backdrop(img, m, p.get("_bd", 0))
        shade = np.clip(Sn / np.maximum(cv2.GaussianBlur(Sn, (0, 0), 18)[..., None], 1e-3), 0.7, 1.2)
    spots = SPOTS[st].get(view, {})
    for pr in p["prints"]:
        pl = pr["placement_sku"]
        if pl not in spots:
            continue
        cx, top, ppi = spots[pl]
        code = pr["stem"].replace("{ink}", ink)
        img = paste(img, design(code, ppi), cx, top, shade)
    return img

def render_aop(p, c):
    st = p["style"]
    ink = c.get("way") or ("L" if c["ink"] == "light" else "D")
    pk = load(f"{BL}/{st}-model.png")
    t = pk[..., 0:1]                                  # how much of the print shows through the photo
    rgb = load(f"{BL}/{st}-model-rgb.png")
    tile_code = p["tile_stem"].replace("{ink}", ink)
    pat = pattern(tile_code, AOP_TILE_PX[st], rgb.shape)
    img = np.clip(rgb - t * (1 - pat), 0, 1)
    # studio white around the model, and the frame edge, become oat like every other photo
    white = (rgb.min(axis=2) > 0.955) & (t[..., 0] < 0.02)
    img[white] = OAT
    img[:, 768:] = OAT
    return img

def render_pattern_card(p, c):
    ink = c.get("way") or ("L" if c["ink"] == "light" else "D")
    tile_code = p["tile_stem"].replace("{ink}", ink)
    pat = pattern(tile_code, 420, (1006, 784, 3))
    return pat

def main(only=None):
    n = 0
    for i, p in enumerate(cat["products"]):
        p["_bd"] = (i * 2 + len(p["slug"])) % len(BACKDROPS)
        if p.get("vale") not in ("02", "03", "04", "05") or (only and not any(o in p["slug"] for o in only)):
            continue
        if p["print_type_id"] != "2" and p["style"] not in ("UH62", "UC61") and not os.path.exists(f"{BL}/{p['style']}-front.png"):
            print("skip (no blank yet):", p["slug"]); continue
        for c in p["colours"]:
            if p["print_type_id"] == "2":
                save(render_aop(p, c), f"{OUT}/{p['slug']}-{c['code']}-model.jpg")
                save(render_pattern_card(p, c), f"{OUT}/{p['slug']}-{c['code']}-pattern.jpg")
                n += 2
                continue
            for view in ("front", "back", "sleeve"):
                key = {"front": None, "back": None, "sleeve": "img_sleeve"}[view]
                if view == "sleeve" and "img_sleeve" not in c:
                    continue
                save(render_dtg(p, c, view), f"{OUT}/{p['slug']}-{c['code']}-{view}.jpg")
                n += 1
    print(n, "images")

if __name__ == "__main__":
    main(sys.argv[1:] or None)
