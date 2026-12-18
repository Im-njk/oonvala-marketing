"""Single source of truth for the Vale 01 catalogue.

Writes:
  data/catalog.json      - used by the shop pages
  backend/Catalog.gs   - same data for the Apps Script backend
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

COLOURS = {
    "Bk":  {"name": "Black",           "hex": "#1D1D1F"},
    "Nb":  {"name": "Navy Blue",       "hex": "#1F2A44"},
    "Gn":  {"name": "Bottle Green",    "hex": "#1F4D3A"},
    "Mn":  {"name": "Maroon",          "hex": "#6B1F2A"},
    "Wh":  {"name": "White",           "hex": "#F2F2F0"},
    "LBp": {"name": "Light Baby Pink", "hex": "#F4D4D8"},
    "Lv":  {"name": "Lavender",        "hex": "#C9BFE3"},
}
SIZES = ["S", "M", "L", "XL", "XXL", "3XL"]
# Qikink UH32 size chart (inches, garment measurements)
SIZE_CHART = {"S": [40, 27], "M": [42, 28], "L": [44, 29], "XL": [46, 30], "XXL": [48, 31], "3XL": [50, 32]}

# area -> (Qikink placement_sku, width in, height in, view)
AREAS = {
    "pocket": ("lp", 4, 4, "front"),
    "a4": ("fr", 7.8, 11, "front"),
    "a3": ("bk", 12.76, 18, "back"),
}

# slug, no, name, file stem, area, price, light-ink colours, dark-ink colours, short line, long text
DESIGNS = [
    ("the-essential", "01", "The Essential", "01-the-essential", "pocket", 1699,
     ["Bk", "Nb", "Gn", "Mn"], ["Wh"],
     "Two linked rings on the chest. Nothing more.",
     "Our quietest piece. The OONVALE rings sit small on the left chest, so the hoodie does the talking: heavy, soft and cut loose."),
    ("the-signature", "02", "The Signature", "02-the-signature", "a3", 1899,
     ["Bk", "Gn", "Nb"], ["Wh"],
     "OONVALE across the shoulders.",
     "A clean, wide OONVALE wordmark across the upper back, with EST. 2026 underneath. Plain front, so it works for office days and weekends alike."),
    ("desi-edition", "03", "Desi Edition", "03-desi-edition", "a4", 1799,
     ["Bk", "Mn"], ["Wh", "Lv"],
     "ऊन on the chest.",
     "ऊन means wool. The word that started the brand, set large on the chest in Devanagari with a small OONVALE beneath it."),
    ("the-statement", "04", "The Statement", "04-the-statement", "a3", 1899,
     ["Nb", "Bk"], ["Wh"],
     "Warmth, made simple. On the back.",
     "Our line, said once and small, under the rings on the upper back. For people who like a message that doesn't shout."),
    ("pocket-tag", "05", "Pocket Tag", "05-pocket-tag", "pocket", 1699,
     ["Mn", "Bk", "Gn"], ["Wh"],
     "OONVALE and ऊन on the chest.",
     "A small two-line tag on the left chest: OONVALE in English and ऊन in Hindi. Easy to wear every day."),
    ("sukoon", "06", "Sukoon", "06-sukoon", "a3", 1899,
     ["Bk", "Nb"], ["Wh"],
     "सुकून, with its meaning.",
     "सुकून across the back, with a dictionary-style meaning: calm, comfort, peace of mind. The feeling of a heavy hoodie on a cold day."),
    ("big-rings", "07", "Big Rings", "07-big-rings", "a3", 1899,
     ["Bk"], ["Lv", "LBp", "Wh"],
     "The rings, large on the back.",
     "The OONVALE monogram at full size across the back, with the wordmark beneath. Our boldest piece."),
    ("the-label", "08", "The Label", "08-label", "a4", 1799,
     ["Bk"], ["Wh", "LBp"],
     "A boxed label on the chest.",
     "Styled like a garment label: OONVALE, VALE 01 · EST. 2026 and ऊन से बना सुकून inside a thin box on the chest."),
]

HERO = {"the-essential": "Bk", "the-signature": "Gn", "desi-edition": "Wh", "the-statement": "Nb",
        "pocket-tag": "Mn", "sukoon": "Bk", "big-rings": "Lv", "the-label": "LBp"}

def design_code(no, stem, ink):
    # codes exactly as they sit in Qikink > My Designs
    base = {"01": "OV01Essential", "02": "OV02Signature", "03": "OV03Desi", "04": "OV04Statement",
            "05": "OV05PocketTag", "06": "OV06Sukoon", "07": "OV07BigRings", "08": "OV08Label"}[no]
    return f"{base}{'L' if ink == 'light' else 'D'}_1"

def build():
    products = []
    for slug, no, name, stem, area, price, light, dark, short, long in DESIGNS:
        placement, w, h, view = AREAS[area]
        colours = []
        for code in light + dark:
            ink = "light" if code in light else "dark"
            colours.append({
                "code": code, "name": COLOURS[code]["name"], "hex": COLOURS[code]["hex"],
                "ink": ink, "design_code": design_code(no, stem, ink),
                "img": f"/assets/p/{slug}-{code}-{view}.jpg",
                "img_alt": f"/assets/p/{slug}-{code}-{'back' if view == 'front' else 'front'}.jpg",
            })
        hero = HERO[slug]
        colours.sort(key=lambda c: c["code"] != hero)  # hero colour first: shown on cards and as the default
        products.append({
            "slug": slug, "no": no, "name": name, "short": short, "long": long,
            "price": price, "price_3xl": price + 100,
            "area": area, "print_view": view, "placement_sku": placement,
            "width_in": w, "height_in": h, "file_stem": stem,
            "colours": colours,
        })
    catalog = {"product": "UH32 TriLayer Comfort Oversized Hoodie", "sku_prefix": "UOsHd",
               "sizes": SIZES, "size_chart_in": SIZE_CHART, "products": products}
    os.makedirs(f"{ROOT}/data", exist_ok=True)
    with open(f"{ROOT}/data/catalog.json", "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=1)
    os.makedirs(f"{ROOT}/backend", exist_ok=True)
    with open(f"{ROOT}/backend/Catalog.gs", "w", encoding="utf-8") as f:
        f.write("// Generated by tools/catalog.py from the same data as data/catalog.json. Do not edit by hand.\n")
        f.write("var CATALOG = " + json.dumps(catalog, ensure_ascii=False, indent=1) + ";\n")
    return catalog

if __name__ == "__main__":
    c = build()
    print(len(c["products"]), "products,", sum(len(p["colours"]) for p in c["products"]), "colourways")
