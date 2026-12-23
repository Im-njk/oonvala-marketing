"""Meta (Facebook / Instagram) catalogue feed: one row per product colour, ids match the pixel (slug-colour).
python3 tools/meta_feed.py -> data/meta-feed.csv, served at https://oonvale.in/data/meta-feed.csv
Commerce Manager > Catalogue > Data sources > Data feed > scheduled, daily, that URL."""
import csv, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://oonvale.in"
cat = json.load(open(f"{ROOT}/data/catalog.json", encoding="utf-8"))
offer = cat.get("offer") or {}
CATEGORY = {"jackets": "Apparel & Accessories > Clothing > Outerwear > Coats & Jackets"}
DEFAULT_CAT = "Apparel & Accessories > Clothing > Activewear > Sweatshirts"


def off_price(price, pct):
    return round(price * (100 - pct) / 100 / 10) * 10 - 1


def main():
    tiers = offer.get("tiers") or []
    pct1 = next((p for n, p in tiers if n == 1), 0)
    rows = []
    for p in cat["products"]:
        st = cat["styles"][p["style"]]
        for c in p["colours"]:
            extra = [c[k] for k in ("img_alt", "img_sleeve", "img_detail") if c.get(k)]
            row = {
                "id": f"{p['slug']}-{c['code']}",
                "item_group_id": p["slug"],
                "title": f"{p['name']}, {c['name']}"[:150],
                "description": f"{p['long']} {st['fabric'][0].upper()}{st['fabric'][1:]}. {st['fit']}. Made to order in India by OONVALE."[:5000],
                "availability": "in stock",
                "condition": "new",
                "price": f"{p['price']:.2f} INR",
                "link": f"{SITE}/shop/{p['slug']}/?c={c['code']}",
                "image_link": SITE + c["img"],
                "additional_image_link": ",".join(SITE + u for u in extra),
                "brand": "OONVALE",
                "color": c["name"],
                "gender": "female" if p["style"] == "FA30" else "unisex",
                "age_group": "adult",
                "google_product_category": CATEGORY.get(p["category"], DEFAULT_CAT),
                "product_type": st["name"],
                "custom_label_0": f"vale {p.get('vale', '01')}",
                "sale_price": "",
                "sale_price_effective_date": "",
            }
            if p.get("mrp", p["price"]) > p["price"]:      # struck-through MRP as price, what customers pay as sale price
                row["price"] = f"{p['mrp']:.2f} INR"
                row["sale_price"] = f"{p['price']:.2f} INR"
            elif pct1 and offer.get("ends"):
                row["sale_price"] = f"{off_price(p['price'], pct1):.2f} INR"
                row["sale_price_effective_date"] = f"2026-12-20T00:00+05:30/{offer['ends'][:16]}+05:30"
            rows.append(row)
    out = f"{ROOT}/data/meta-feed.csv"
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    print(len(rows), "rows ->", out)


if __name__ == "__main__":
    main()
