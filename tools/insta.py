"""Render 8 pre-launch Instagram posts (1080x1350) into /home/claude/insta/."""
import json, os, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, "/home/claude/designs")
from render import FONTS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = "/home/claude/insta"; os.makedirs(OUT, exist_ok=True)
P = f"file://{ROOT}/assets/p"
MONO = '<svg viewBox="0 0 120 80" class="mono"><circle cx="44" cy="40" r="28" fill="none" stroke="currentColor" stroke-width="7"/><circle cx="76" cy="40" r="28" fill="none" stroke="currentColor" stroke-width="7"/></svg>'
cat = json.load(open(f"{ROOT}/data/catalog.json", encoding="utf-8"))

CSS = FONTS + """
*{box-sizing:border-box} body{margin:0}
.s{width:1080px;height:1350px;position:relative;overflow:hidden;font-family:Outfit;color:#1E1E1C;background:#F4F0E8}
.dark{background:#1E1E1C;color:#EAE3D6}
.mono{width:120px;height:80px}
.wm{position:absolute;left:72px;top:64px;font-weight:500;letter-spacing:.32em;font-size:26px}
.tag{position:absolute;right:72px;top:66px;font-size:22px;letter-spacing:.16em;text-transform:uppercase;color:#B4572E;font-weight:500}
.foot{position:absolute;left:72px;right:72px;bottom:60px;display:flex;justify-content:space-between;font-size:24px;letter-spacing:.08em;opacity:.8}
h1{font-weight:400;margin:0;letter-spacing:-.015em}
.hi{font-family:Tiro;color:#B4572E}
.img{background:#F2F2F2;border-radius:24px;overflow:hidden}
.img img{display:block;width:100%;height:100%;object-fit:cover}
"""

def frame(inner, dark=False, tag="Vale 01"):
    return f"""<div class="s {'dark' if dark else ''}"><div class="wm">OONVALE</div><div class="tag">{tag}</div>{inner}
<div class="foot"><span>oonvale.in</span><span>@oonvale.in</span></div></div>"""

posts = []
# 1 brand
posts.append(("01-warmth-made-simple", frame(f"""
<div style="position:absolute;left:72px;top:330px;color:#EAE3D6">{MONO.replace('class="mono"','class="mono" style="width:180px;height:120px"')}</div>
<h1 style="position:absolute;left:72px;top:520px;font-size:150px;line-height:.98">Warmth,<br>made simple.</h1>
<div class="hi" style="position:absolute;left:76px;top:860px;font-size:64px;color:#E9A27F">ऊन से बना सुकून</div>
<div style="position:absolute;left:76px;top:990px;font-size:32px;font-weight:300;max-width:760px;line-height:1.45;opacity:.85">Premium heavyweight hoodies, made in India.</div>""", dark=True, tag="Coming soon")))

# 2 the drop grid
cells = "".join(f'<div class="img" style="height:440px"><img src="{P}/{p["colours"][0]["img"].split("/")[-1]}"></div>' for p in cat["products"])
posts.append(("02-vale-01-eight-designs", frame(f"""
<h1 style="position:absolute;left:72px;top:150px;font-size:84px">Vale 01 · 8 designs</h1>
<div style="position:absolute;left:72px;top:262px;font-size:30px;color:#5E5A52">One idea per hoodie. Nothing extra.</div>
<div style="position:absolute;left:72px;right:72px;top:340px;display:grid;grid-template-columns:repeat(4,1fr);gap:16px">{cells}</div>""")))

# 3 Sukoon
posts.append(("03-sukoon", frame(f"""
<div class="img" style="position:absolute;left:72px;right:72px;top:150px;height:820px"><img src="{P}/sukoon-Bk-back.jpg"></div>
<div class="hi" style="position:absolute;left:72px;top:1000px;font-size:96px;color:#1E1E1C">सुकून</div>
<div style="position:absolute;left:360px;top:1028px;font-size:28px;line-height:1.5;color:#5E5A52;max-width:640px"><i>su·koon (n.)</i> calm, comfort, peace of mind. The feeling of a heavy hoodie on a cold day.</div>""", tag="06 · Sukoon")))

# 4 Desi
posts.append(("04-desi-edition", frame(f"""
<div class="img" style="position:absolute;left:72px;top:150px;width:560px;height:700px"><img src="{P}/desi-edition-Wh-front.jpg"></div>
<div class="img" style="position:absolute;left:652px;top:150px;width:356px;height:700px"><img src="{P}/desi-edition-Mn-front.jpg"></div>
<div class="hi" style="position:absolute;left:72px;top:880px;font-size:140px;line-height:1">ऊन</div>
<div style="position:absolute;left:330px;top:905px;font-size:44px;line-height:1.2">means wool.<br><span style="color:#5E5A52;font-size:32px">The word that started the brand.</span></div>""", tag="03 · Desi Edition")))

# 5 colours
sw = "".join(f'<div style="display:flex;align-items:center;gap:22px;font-size:34px"><span style="width:64px;height:64px;border-radius:50%;background:{c["hex"]};box-shadow:inset 0 0 0 2px rgba(0,0,0,.15)"></span>{c["name"]}</div>'
             for c in [{"hex": "#1D1D1F", "name": "Black"}, {"hex": "#1F2A44", "name": "Navy Blue"}, {"hex": "#1F4D3A", "name": "Bottle Green"},
                       {"hex": "#6B1F2A", "name": "Maroon"}, {"hex": "#F2F2F0", "name": "White"}, {"hex": "#F4D4D8", "name": "Light Baby Pink"}, {"hex": "#C9BFE3", "name": "Lavender"}])
posts.append(("05-seven-colours", frame(f"""
<h1 style="position:absolute;left:72px;top:150px;font-size:96px">7 colours.</h1>
<div style="position:absolute;left:72px;top:290px;display:flex;flex-direction:column;gap:30px">{sw}</div>
<div class="img" style="position:absolute;right:72px;top:290px;width:470px;height:600px"><img src="{P}/big-rings-Lv-back.jpg"></div>
<div style="position:absolute;right:72px;top:910px;width:470px;font-size:26px;color:#5E5A52">Big Rings in Lavender</div>""", tag="Colours")))

# 6 the essential
posts.append(("06-the-essential", frame(f"""
<div class="img" style="position:absolute;left:72px;right:72px;top:150px;height:880px"><img src="{P}/the-essential-Bk-front.jpg"></div>
<h1 style="position:absolute;left:72px;top:1060px;font-size:84px">Nothing more.</h1>
<div style="position:absolute;left:72px;top:1165px;font-size:28px;color:#5E5A52">The Essential · two linked rings on the chest</div>""", tag="01 · The Essential")))

# 7 fit + size chart
rows = "".join(f'<tr><td>{s}</td><td>{v[0]}"</td><td>{v[1]}"</td></tr>' for s, v in cat["size_chart_in"].items())
posts.append(("07-the-fit", frame(f"""
<h1 style="position:absolute;left:72px;top:150px;font-size:96px;line-height:1">Cut loose.<br>Built heavy.</h1>
<div style="position:absolute;left:72px;top:380px;font-size:30px;line-height:1.55;color:#5E5A52;max-width:900px">Unisex oversized fit, dropped shoulders, brushed fleece inside. Take your usual size for the relaxed look.</div>
<table style="position:absolute;left:72px;right:72px;top:560px;width:936px;table-layout:fixed;border-collapse:collapse;font-size:36px">
<thead><tr style="color:#5E5A52;font-size:24px;letter-spacing:.12em;text-transform:uppercase"><td style="padding:14px 0">Size</td><td>Chest</td><td>Length</td></tr></thead>
<tbody>{rows.replace('<td>', '<td style="padding:18px 0;border-top:2px solid #D8D0C1">')}</tbody></table>""", tag="The fit")))

# 8 CTA
posts.append(("08-pre-orders-open", frame(f"""
<div style="position:absolute;left:72px;top:250px;color:#EAE3D6">{MONO.replace('class="mono"','class="mono" style="width:150px;height:100px"')}</div>
<div style="position:absolute;left:76px;top:400px;font-size:28px;letter-spacing:.18em;text-transform:uppercase;color:#E9A27F;font-weight:500">Vale 01</div>
<h1 style="position:absolute;left:72px;top:460px;font-size:136px;line-height:1">Pre-orders<br>are open.</h1>
<div style="position:absolute;left:76px;top:780px;font-size:34px;font-weight:300;line-height:1.55;opacity:.9">8 designs · 7 colours · S to 3XL<br>Made to order in India<br>Free shipping across India</div>
<div style="position:absolute;left:72px;top:1040px;padding:24px 44px;border-radius:999px;background:#EAE3D6;color:#1E1E1C;font-size:36px;font-weight:500">Shop at oonvale.in</div>""", dark=True, tag="Now open")))

with sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = b.new_page(viewport={"width": 1080, "height": 1350})
    for name, body in posts:
        open("/home/claude/designs/_insta.html", "w", encoding="utf-8").write(f"<!doctype html><html><head><meta charset='utf-8'><style>{CSS}</style></head><body>{body}</body></html>")
        pg.goto("file:///home/claude/designs/_insta.html")
        pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(400)
        pg.screenshot(path=f"{OUT}/{name}.png")
    b.close()
print(len(posts), "posts")
