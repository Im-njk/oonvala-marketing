"""All-over-print panel files for the AOP styles: the pattern tile repeated to each panel size (150 DPI),
with the OONVALE sleeve wordmark on the left sleeve."""
import json, os
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PF = "/home/claude/designs/print-files-v2"
DPI = 150
cat = json.load(open(f"{ROOT}/data/catalog.json", encoding="utf-8"))
done = set()
for p in cat["products"]:
    if p["print_type_id"] != "2":
        continue
    for c in p["colours"]:
        ink = c.get("way") or ("L" if c["ink"] == "light" else "D")
        tile = Image.open(f"{PF}/{p['tile_stem'].replace('{ink}', ink)}.png").convert("RGB")
        tile = tile.resize((DPI * 10, DPI * 10), Image.LANCZOS)
        for pr in p["prints"]:
            code = pr["stem"].replace("{ink}", ink)
            w, h = int(pr["width_in"] * DPI), int(pr["height_in"] * DPI)
            key = (code, w, h)
            if key in done:
                continue
            panel = Image.new("RGB", (w, h))
            for y in range(0, h, tile.height):
                for x in range(0, w, tile.width):
                    panel.paste(tile, (x, y))
            if pr["placement_sku"] == "ls":
                mink = "D" if ink == "D" else "L"
                mark = Image.open(f"{PF}/OVS1SleeveWordmark{mink}_1.png").convert("RGBA")
                mark = mark.resize((int(3.5 * DPI), int(12 * DPI)), Image.LANCZOS)
                hx = c["hex"].lstrip("#")
                bg = tuple(int(hx[i:i + 2], 16) for i in (0, 2, 4))
                band = Image.new("RGB", (mark.width + 60, mark.height + 60), bg)
                band.paste(mark, (30, 30), mark)
                panel.paste(band, ((w - band.width) // 2, int(2.5 * DPI)))
            # a size suffix keeps the women's and unisex panels apart
            out = f"{PF}/{code}.png"
            panel.save(out, optimize=False)
            done.add(key)
print(len(done), "panels")
