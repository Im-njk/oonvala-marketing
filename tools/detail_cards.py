"""Close-up photo for every product colour: the fabric and print up close, with what it's made of underneath.
python3 tools/detail_cards.py [slug-part ...] -> assets/p/<slug>-<colour>-detail.jpg (784 x 980)"""
import json, os, sys
import numpy as np, cv2
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRINT = f"{ROOT}/assets/print"
OUT = f"{ROOT}/assets/p"
TMP = "/tmp/detail"
F = "/home/claude/fontdl/node_modules/@fontsource"
cat = json.load(open(f"{ROOT}/data/catalog.json", encoding="utf-8"))
W, HC = 784, 600          # close-up area; the rest of the 980 frame is the info panel


def hexrgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def knit(shape, seed=1, fleece=True):
    """Jersey knit seen up close: rows of small V stitches, soft fibre fuzz on top."""
    H, Wd = shape
    yy, xx = np.mgrid[0:H, 0:Wd].astype(np.float32)
    col, row = 9.0, 7.0
    u = (xx % col) / col - 0.5
    v = (yy % row) / row
    stitch = np.exp(-((np.abs(u) * 2 - v * 0.9) ** 2) / 0.05)          # one leg of the V on each side
    gap = 0.5 + 0.5 * np.cos(2 * np.pi * xx / col)
    t = 0.70 + 0.26 * stitch + 0.08 * gap
    rng = np.random.default_rng(seed)
    fuzz = cv2.GaussianBlur(rng.normal(0, 1, (H, Wd)).astype(np.float32), (0, 0), 1.4 if fleece else 0.8)
    big = cv2.resize(cv2.GaussianBlur(rng.normal(0, 1, (H // 20, Wd // 20)).astype(np.float32), (0, 0), 2), (Wd, H))
    t = t * (1 + 0.07 * fuzz + 0.04 * big)
    light = 1.06 - 0.16 * (yy / H) - 0.06 * np.abs(xx / Wd - 0.4)          # soft raking light
    return np.clip(t * light, 0, 1.2)[..., None]


def front_print(p, c):
    ink = c.get("way") or ("L" if c["ink"] == "light" else "D")
    order = {"fr": 0, "lp": 1, "bk": 2}
    prints = sorted([pr for pr in p["prints"] if pr["placement_sku"] in order], key=lambda pr: order[pr["placement_sku"]])
    return prints[0]["stem"].replace("{ink}", ink) if prints else None


def closeup_dtg(p, c):
    tex = knit((HC, W), seed=len(p["slug"]))
    img = hexrgb(c["hex"]) * tex
    code = front_print(p, c)
    if code and os.path.exists(f"{PRINT}/{code}.png"):
        art = Image.open(f"{PRINT}/{code}.png").convert("RGBA")
        bb = art.getbbox()
        if bb:
            x0, y0, x1, y1 = bb
            # the whole artwork with fabric around it, centred
            span = int(max(x1 - x0, (y1 - y0) * W / HC) * 1.3)
            cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
            box = (cx - span // 2, cy - span * HC // W // 2, cx + span // 2, cy + span * HC // W // 2)
            crop = art.crop(box).resize((W, HC), Image.LANCZOS)
            a = np.asarray(crop).astype(np.float32) / 255
            al = a[..., 3:4] * 0.96
            ink_rgb = a[..., :3] * (0.82 + 0.2 * tex)                       # the knit shows through the ink
            img = img * (1 - al) + ink_rgb * al
    return img


def closeup_aop(p, c):
    way = c.get("way") or ("L" if c["ink"] == "light" else "D")
    tile = Image.open(f"{PRINT}/{p['tile_stem'].replace('{ink}', way)}.png").convert("RGB")
    t = tile.crop((180, 200, 180 + 640, 200 + 490)).resize((W, HC), Image.LANCZOS)   # ~4.7 in across
    pat = np.asarray(t).astype(np.float32) / 255
    return pat * knit((HC, W), seed=3, fleece=False)


def info(p):
    st = cat["styles"][p["style"]]
    fab = st["fabric"]
    gsm = fab.split(",")[0]
    blend = fab.split(",", 1)[1].strip() if "," in fab else ""
    if "polyester fleece" in gsm:
        blend = "100% polyester, soft brushed inside"
    aop = p["print_type_id"] == "2"
    rows = [("Fabric", gsm[0].upper() + gsm[1:]),
            ("Made of", blend[0].upper() + blend[1:] if blend else "Cotton rich"),
            ("Print", "Sublimation, edge to edge. Won't crack or peel" if aop else "Direct to garment, soft water-based inks"),
            ("Fit", st["fit"].split(",")[0]),
            ("Care", "Wash cold, inside out. Don't iron on the print")]
    return rows


PAGE = """<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:'Outfit';font-weight:400;src:url('file://{F}/outfit/files/outfit-latin-400-normal.woff2')}}
@font-face{{font-family:'Outfit';font-weight:500;src:url('file://{F}/outfit/files/outfit-latin-500-normal.woff2')}}
@font-face{{font-family:'Fraunces';font-weight:400;src:url('file://{F}/fraunces/files/fraunces-latin-400-normal.woff2')}}
html,body{{margin:0}}
.card{{width:784px;height:980px;background:#F3EEE6;color:#1E1E1C;position:relative;overflow:hidden}}
.ph{{width:784px;height:600px;background:url('{img}') center/cover}}
.tag{{position:absolute;left:28px;top:28px;font:500 13px Outfit;letter-spacing:.24em;text-transform:uppercase;
      background:rgba(243,238,230,.92);padding:9px 14px;border-radius:999px}}
.inf{{padding:30px 44px 0}}
.t{{font:400 30px/1.15 Fraunces;margin:0 0 18px}}
.r{{display:flex;border-top:1px solid #DDD4C6;padding:11px 0;font:400 17px/1.35 Outfit}}
.r b{{font-weight:500;width:120px;flex:none;letter-spacing:.06em;text-transform:uppercase;font-size:13px;padding-top:3px;color:#7A7266}}
</style></head><body><div class="card"><div class="ph"></div><div class="tag">Up close</div>
<div class="inf"><p class="t">{name}</p>{rows}</div></div></body></html>"""


def main(only):
    os.makedirs(TMP, exist_ok=True)
    n = 0
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        pg = b.new_page(viewport={"width": 784, "height": 980})
        for p in cat["products"]:
            if (only and not any(o in p["slug"] for o in only)):
                continue
            rows = "".join(f'<div class="r"><b>{k}</b><span>{v}</span></div>' for k, v in info(p))
            for c in p["colours"]:
                img = closeup_aop(p, c) if p["print_type_id"] == "2" else closeup_dtg(p, c)
                ph = f"{TMP}/{p['slug']}-{c['code']}.jpg"
                Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(ph, quality=92)
                html = PAGE.format(F=F, img="file://" + ph, name=f"{p['name']}, {c['name']}", rows=rows)
                src = f"{TMP}/page.html"
                open(src, "w", encoding="utf-8").write(html)
                pg.goto("file://" + src); pg.evaluate("document.fonts.ready")
                pg.locator(".card").screenshot(path=f"{OUT}/{p['slug']}-{c['code']}-detail.jpg", type="jpeg", quality=86)
                n += 1
        b.close()
    print(n, "close-ups")


if __name__ == "__main__":
    main(sys.argv[1:])
