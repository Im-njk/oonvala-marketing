"""Render product images (front + back) for every colourway in data/catalog.json."""
import json, os, sys
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, "/home/claude/designs")
from mockups import FRONT, BACK  # same hoodie drawings as the brand sheet

PRINTS = "/home/claude/designs/print-files"
SMALL = "/home/claude/designs/_web-prints"
OUT = f"{ROOT}/assets/p"
os.makedirs(SMALL, exist_ok=True); os.makedirs(OUT, exist_ok=True)

# placement on the 400x430 drawing (x, y, w, h), ~14.5 px per inch
PLACE = {"pocket": (232, 128, 50, 50), "a4": (140, 136, 120, 169), "a3": (115, 92, 170, 240)}

cat = json.load(open(f"{ROOT}/data/catalog.json", encoding="utf-8"))

# downscale the 300 DPI print files once
for p in cat["products"]:
    for ink in ("light", "dark"):
        src = f"{PRINTS}/{p['file_stem']}__{ink}-ink.png"
        dst = f"{SMALL}/{p['file_stem']}__{ink}.png"
        if not os.path.exists(dst):
            im = Image.open(src); im.thumbnail((700, 700), Image.LANCZOS); im.save(dst)

PAGE = """<!doctype html><html><head><style>html,body{margin:0}
.c{width:880px;height:1100px;background:#EAE3D6;display:flex;align-items:center;justify-content:center}
svg{width:760px;height:auto;filter:drop-shadow(0 26px 30px rgba(30,30,28,.20))}</style></head>
<body><div class="c" id="c"></div></body></html>"""

with sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = b.new_page(viewport={"width": 880, "height": 1100})
    open("/home/claude/designs/_prod.html", "w").write(PAGE)
    pg.goto("file:///home/claude/designs/_prod.html")
    n = 0
    for p in cat["products"]:
        x, y, w, h = PLACE[p["area"]]
        for c in p["colours"]:
            for view in ("front", "back"):
                body = (FRONT if view == "front" else BACK).format(h=c["hex"])
                art = ""
                if view == p["print_view"]:
                    href = f"file://{SMALL}/{p['file_stem']}__{c['ink']}.png"
                    art = f'<image href="{href}" x="{x}" y="{y}" width="{w}" height="{h}"/>'
                svg = f'<svg viewBox="0 -10 400 445">{body}{art}</svg>'
                pg.evaluate("""h => new Promise(res => {
                    const c = document.getElementById('c'); c.innerHTML = h;
                    const im = c.querySelector('image');
                    if (!im) return requestAnimationFrame(() => res());
                    im.addEventListener('load', () => requestAnimationFrame(() => requestAnimationFrame(res)));
                    im.addEventListener('error', () => res());
                })""", svg)
                path = f"{OUT}/{p['slug']}-{c['code']}-{view}.jpg"
                pg.locator("#c").screenshot(path=path, type="jpeg", quality=86)
                n += 1
    b.close()
print(n, "images")
