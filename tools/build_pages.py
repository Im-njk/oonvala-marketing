"""Build the shop, product, bag, track and policy pages from data/catalog.json.

Run:  python3 tools/build_pages.py
Every page shares the same header, footer and the icon sprite below.
"""
import json, os, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAT = json.load(open(f"{ROOT}/data/catalog.json", encoding="utf-8"))
V = "56"  # cache-busting version for css/js
EMAIL = "info@oonvale.in"
IG = "https://www.instagram.com/oonvale.in/"
SITE = "https://oonvale.in"

def esc(s):
    return html.escape(str(s), quote=True)

def inr(n):
    s = str(int(n)); head, tail = s[:-3], s[-3:]
    while len(head) > 2: tail = head[-2:] + "," + tail; head = head[:-2]
    return "₹" + (head + "," + tail if head else tail)

STYLES = CAT["styles"]
WORN = json.load(open(os.path.join(ROOT, "data", "worn_photos.json"), encoding="utf-8")) if os.path.exists(os.path.join(ROOT, "data", "worn_photos.json")) else {}
REAL = json.load(open(os.path.join(ROOT, "data", "real_photos.json"), encoding="utf-8")) if os.path.exists(os.path.join(ROOT, "data", "real_photos.json")) else {}
CATS = CAT["categories"]
# newest designs first (Vale 03, then 02, then 01); original order kept inside each vale
PRODUCTS = sorted(CAT["products"], key=lambda p: -int(p.get("vale", "01")))

def kind(p):
    """What the garment is, in lower case: hoodie, sweatshirt, varsity jacket..."""
    return STYLES[p["style"]]["name"].lower().replace("women's ", "")

def label(p):
    side = "All-over print" if p["print_view"] == "model" else ("Back print" if p["print_view"] == "back" else
            ("Left chest" if p.get("area") == "pocket" else "Front print"))
    return f"{p['no']} · {STYLES[p['style']]['name'] if p.get('vale') != '01' else 'Oversized Hoodie'} · {side}"

SPRITE = """<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<symbol id="mono" viewBox="0 0 120 80"><circle cx="44" cy="40" r="28" fill="none" stroke="currentColor" stroke-width="7"/><circle cx="76" cy="40" r="28" fill="none" stroke="currentColor" stroke-width="7"/></symbol>
<symbol id="bag" viewBox="0 0 24 24"><path d="M5 8h14l-1.2 12.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8L5 8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></symbol>
</defs></svg>"""

HEADER = """  <header class="topbar shopbar ed-bar">
    <a href="/" class="wordmark" aria-label="Oonvale home">OONVALE</a>
    <nav class="nav ed-nav" aria-label="Main">
      <a href="/shop/">Shop all</a>
      <a href="/shop/hoodies/">Hoodies</a>
      <a href="/shop/t-shirts/">T-shirts</a>
      <a href="/shop/sweatshirts/">Sweatshirts</a>
      <a href="/shop/jackets/">Jackets</a>
    </nav>
    <div class="ed-icons">
      <a href="/shop/" class="icon-link" aria-label="Search the shop"><svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></a>
      <a href="/track/" class="icon-link" aria-label="Track your order"><svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 20.5c1.2-3.8 4-5.6 7.5-5.6s6.3 1.8 7.5 5.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></a>
      <a href="/bag/" class="bag-link" aria-label="Bag"><svg width="22" height="22" aria-hidden="true"><use href="#bag"/></svg><span class="bag-count" data-bag-count hidden>0</span></a>
    </div>
  </header>
"""
FONTS = '<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300;9..144,400;9..144,500&family=Outfit:wght@300;400;500&family=Tiro+Devanagari+Hindi&display=swap" rel="stylesheet">'

def head(title, desc, path, og_img=None, extra=""):
    og = f'<meta property="og:image" content="{SITE}{og_img}">' if og_img else ""
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{esc(title)}</title>
  <meta name="description" content="{esc(desc)}">
  <meta name="theme-color" content="#1E1E1C">
  <link rel="canonical" href="{SITE}{path}">
  <meta property="og:title" content="{esc(title)}">
  <meta property="og:description" content="{esc(desc)}">
  <meta property="og:url" content="{SITE}{path}">
  <meta property="og:site_name" content="Oonvale">
  <meta property="og:type" content="website">
  {og}
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  {FONTS}
  <link rel="stylesheet" href="/style.css?v={V}">
  <link rel="stylesheet" href="/shop.css?v={V}">
  {extra}
</head>
<body>
{SPRITE}
<main class="page">
{HEADER}"""

FOOT = f"""
  <footer class="footer shopfoot">
    <div class="foot-brand">
      <svg width="40" height="27" aria-hidden="true"><use href="#mono"/></svg>
      <span>© 2026 Oonvale · Made in India</span>
    </div>
    <nav class="foot-links" aria-label="Help">
      <a href="/policies/shipping/">Shipping</a>
      <a href="/policies/returns/">Returns &amp; exchanges</a>
      <a href="/claim/">Report a problem</a>
      <a href="/policies/privacy/">Privacy</a>
      <a href="/policies/terms/">Terms</a>
      <a href="/contact/">Contact</a>
      <a href="{IG}" target="_blank" rel="noopener noreferrer">Instagram</a>
    </nav>
  </footer>
</main>
<script src="/env.js?v=7"></script>
<script src="/shop.js?v={V}"></script>
</body>
</html>
"""

def write(path, content):
    full = f"{ROOT}{path}index.html"
    os.makedirs(os.path.dirname(full), exist_ok=True)
    open(full, "w", encoding="utf-8").write(content)

def price_html(p):
    """Struck-through MRP, the real price and the % off, when the piece sells below its MRP."""
    mrp, now = p.get("mrp", p["price"]), p["price"]
    if mrp <= now:
        return inr(now)
    return (f'<s class="was">{inr(mrp)}</s> <span class="now">{inr(now)}</span> '
            f'<span class="off">{round((mrp - now) / mrp * 100)}% off</span>')


FEATURES = [  # (key, label, test) for the shop's Feature filter
    ("chest", "Small chest print", lambda p, st: p["area"] == "pocket"),
    ("front", "Big front print", lambda p, st: p["area"] in ("a4", "crop-a4") and p.get("print_view") != "back"),
    ("back", "Back print", lambda p, st: p.get("print_view") == "back"),
    ("aop", "All-over print", lambda p, st: p["area"] == "aop"),
    ("heavy", "Heavyweight 400 GSM", lambda p, st: st["fabric"].startswith("400")),
    ("oversized", "Oversized fit", lambda p, st: p["style"] in ("UH32", "UH35")),
    ("zip", "Zip-up", lambda p, st: p["style"] == "UH38"),
]


def card(p):
    st = CAT["styles"][p["style"]]
    feats = ",".join(k for k, _, f in FEATURES if f(p, st))
    c = p["colours"][0]
    m = MODEL.get(p["slug"])
    if m:   # show the AI model photo on the card, labelled
        c = next((x for x in p["colours"] if x["code"] == m[0]), c)
    pic = (f'<img src="{m[1]}" alt="AI model photo: {WHO.get(p['slug'] + '-' + m[0], 'a woman' if p['style'] == 'FC32' else 'a man')} wearing the {esc(p["name"])} in {esc(c["name"])}" loading="lazy" width="784" height="980">'
           if m else f'<img src="{c["img"]}" alt="{esc(p["name"])} in {esc(c["name"])}" loading="lazy" width="784" height="980">')
    cut = CUT.get(f"{p['slug']}-{m[0]}") if m else None
    pop = ""
    if cut:   # model "steps out" of the card: background removed, head and shoulders above the card's top edge
        t1, t2 = card_tint(cut["rgb"])
        pic = (f'<span class="pop-panel" style="--c1:{t1};--c2:{t2}"></span>'
               f'<img class="pop-img" src="/assets/m/{p["slug"]}-{m[0]}-cut.webp" alt="AI model photo: {"a woman" if p["style"] == "FC32" else "a man"} wearing the {esc(p["name"])} in {esc(c["name"])}" loading="lazy" width="{cut["w"]}" height="{cut["h"]}">')
        pop = " pop"
    dots = "".join(f'<span class="dot" style="--c:{x["hex"]}" title="{esc(x["name"])}"></span>' for x in p["colours"])
    return f"""<li class="card{pop}" data-slug="{p['slug']}" data-type="{esc(st['name'])}" data-cost="{p['price']}" data-feat="{feats}">
      <a href="/shop/{p['slug']}/">
        <div class="card-img">{pic}</div>
        <div class="card-meta">
          <span class="no">{esc(label(p))}</span>
          <span class="name">{esc(p['name'])}</span>
          <span class="short">{esc(p['short'])}</span>
          <span class="row"><span class="price" data-price="{p['price']}" data-mrp="{p.get('mrp', p['price'])}">{price_html(p)}</span><span class="dots">{dots}</span></span>
        </div>
      </a>
    </li>"""

# ---------------------------------------------------------------- shop grid + categories
def chips(active):
    items = [("", "All", "/shop/")] + [(c["slug"], c["name"], f"/shop/{c['slug']}/") for c in CATS]
    return '<nav class="chips" aria-label="Categories">' + "".join(
        f'<a href="{href}"{" aria-current=\"page\"" if slug == active else ""}>{esc(name)}</a>' for slug, name, href in items) + "</nav>"

# The shop's filter bar: filled in by shop.js from the cards on the page (Type, Price, Feature, Sort).
FILTER_BAR = '<div class="filters-bar" id="filters" aria-label="Filter products"></div>'


PER_SECTION = 8

def build_shop():
    sections = []
    for c in CATS:
        ps = [p for p in PRODUCTS if p["category"] == c["slug"]]
        if not ps:
            continue
        # every section shows the same number of pieces; the rest stay in the page (hidden) so the filters still see them
        cards = "\n".join(card(p) if i < PER_SECTION else card(p).replace('<li class="card', '<li class="card extra', 1)
                          for i, p in enumerate(ps))
        more = (f'<a class="cta ghost see-more" href="/shop/{c["slug"]}/">See all {len(ps)} {esc(c["name"].lower())}</a>'
                if len(ps) > PER_SECTION else "")
        sections.append(f"""
  <section class="cat" id="{c['slug']}">
    <div class="cat-head"><h2>{esc(c['name'])}</h2><a href="/shop/{c['slug']}/">See all {len(ps)}</a></div>
    <p class="cat-blurb">{esc(c['blurb'])}</p>
    <ul class="grid">
{cards}
    </ul>
    <div class="cat-more">{more}</div>
  </section>""")
    n = len(CAT["products"])
    body = f"""
  <section class="shop-head">
    <p class="eyebrow">New: pocket quotes on zip hoodies · {n} pieces</p>
    <h1 class="title">The shop.</h1>
    <p class="lede">Hoodies, sweatshirts, tees and jackets, made to order in India. One idea per piece, nothing extra. Free shipping across {AREA}.</p>
    {chips("")}
    {FILTER_BAR}
  </section>
  <section class="results" id="results" hidden><ul class="grid"></ul><p class="no-results" hidden>Nothing matches these filters. <button type="button" class="link" data-clear>Clear filters</button></p></section>
{"".join(sections)}
"""
    write("/shop/", head("Shop — Oonvale", f"{n} hoodies, sweatshirts, tees and jackets, made to order in India. Free shipping.", "/shop/",
                         PRODUCTS[0]["colours"][0]["img"]) + body + FOOT)
    for c in CATS:
        ps = [p for p in PRODUCTS if p["category"] == c["slug"]]
        cards = "\n".join(card(p) for p in ps)
        body = f"""
  <section class="shop-head">
    <p class="eyebrow"><a href="/shop/">Shop</a> · {len(ps)} pieces</p>
    <h1 class="title">{esc(c['name'])}</h1>
    <p class="lede">{esc(c['blurb'])} Made to order in India, free shipping.</p>
    {chips(c['slug'])}
    {FILTER_BAR}
  </section>
  <p class="no-results" hidden>Nothing matches these filters. <button type="button" class="link" data-clear>Clear filters</button></p>
  <ul class="grid">
{cards}
  </ul>
"""
        write(f"/shop/{c['slug']}/", head(f"{c['name']} — Oonvale", f"{c['blurb']} Made to order in India. Free shipping.",
                                         f"/shop/{c['slug']}/", ps[0]["colours"][0]["img"]) + body + FOOT)

# ---------------------------------------------------------------- product pages
def size_table(st):
    chart = st["size_chart_in"]
    rows = "".join(f"<tr><th>{s}</th><td>{chart[s][0]}</td><td>{chart[s][1]}</td></tr>" for s in st["sizes"])
    note = f'<p class="hint">{esc(st["chart_note"])}</p>' if st.get("chart_note") else ""
    return f"""<table class="sizes-table"><thead><tr><th>Size</th><th>Chest (in)</th><th>Length (in)</th></tr></thead><tbody>{rows}</tbody></table>{note}"""

def fit_of(p, st):
    return st["fit"] if p.get("vale") != "01" else "Unisex oversized, dropped shoulders, kangaroo pocket"

def finder_html(st, oversized):
    chart = json.dumps({s: st["size_chart_in"][s] for s in st["sizes"]})
    heights = "".join(f'<option value="{f*12+i}"{" selected" if (f, i) == (5, 7) else ""}>{f}\'{i}"</option>' for f in (4, 5, 6) for i in range(12) if 58 <= f*12+i <= 78)
    fitq = ('''<fieldset class="finder-fit"><legend>How do you like it?</legend>
        <label><input type="radio" name="fit" value="0" checked> Relaxed and roomy, as designed</label>
        <label><input type="radio" name="fit" value="-1"> A bit closer to the body</label>
      </fieldset>''' if oversized else "")
    return f"""
  <dialog class="sheet finder-sheet" id="finder-dialog" aria-labelledby="finder-title" data-chart='{esc(chart)}' data-oversized="{'1' if oversized else '0'}">
    <h2 id="finder-title">Find my size</h2>
    <form id="finder-form" novalidate>
      <div class="form-grid">
        <label><span>Height</span><select name="height">{heights}</select></label>
        <label><span>Weight (kg)</span><input name="weight" type="number" inputmode="numeric" min="30" max="160" placeholder="e.g. 68" required></label>
      </div>
      {fitq}
      <p class="error" id="finder-error" role="alert" hidden></p>
      <div class="rate-btns"><button type="button" class="link" data-close>Close</button><button type="submit" class="add">Show my size</button></div>
    </form>
    <div class="finder-result" id="finder-result" hidden>
      <p class="finder-size">We suggest <strong id="finder-pick"></strong></p>
      <p class="hint" id="finder-why"></p>
      <div class="rate-btns"><button type="button" class="link" id="finder-again">Change answers</button><button type="button" class="add" id="finder-choose">Choose this size</button></div>
    </div>
  </dialog>"""

FIT_HINT = {
    "UH32": "Oversized fit. Take your usual T-shirt size for the relaxed look, or one size down for a closer fit.",
    "UH35": "Oversized fit. Take your usual T-shirt size for the relaxed look, or one size down for a closer fit.",
    "FC32": "Cropped fit that sits at the waist. Take your usual size.",
    "FA30": "Cropped bomber that sits at the waist. Take your usual size.",
    "UC22": "Oversized fit with dropped shoulders. Take your usual size for the relaxed look, or one size down for a closer fit.",
    "UC61": "Oversized fit with dropped shoulders. Take your usual size for the relaxed look, or one size down for a closer fit.",
}

# AI model photos: assets/m/<slug>-<colour>-model.jpg (made with Google Flow, always labelled as AI on the page)
MODEL = {}
MODEL_MORE = {}
import glob as _glob
from PIL import Image as _Image
for _f in sorted(_glob.glob(os.path.join(ROOT, "assets", "m", "*-model.jpg"))):
    _name = os.path.basename(_f)
    _slug, _code = _name[:-len("-model.jpg")].rsplit("-", 1)
    # a small WebP copy (784x980, ~25 KB) is what the pages load, so the first picture shows fast on phones
    _webp = _f[:-4] + ".webp"
    if not os.path.exists(_webp) or os.path.getmtime(_webp) < os.path.getmtime(_f):
        _Image.open(_f).convert("RGB").resize((784, 980), _Image.LANCZOS).save(_webp, "WEBP", quality=80, method=6)
    if _slug in MODEL:   # a second AI photo of the same product, in another colour
        MODEL_MORE.setdefault(_slug, []).append((_code, "/assets/m/" + _name[:-4] + ".webp"))
    else:
        MODEL[_slug] = (_code, "/assets/m/" + _name[:-4] + ".webp")
# who is in each photo (default: a man), for the alt text
_whof = os.path.join(ROOT, "assets", "m", "who.json")
WHO = json.load(open(_whof)) if os.path.exists(_whof) else {}

# cut-out model photos (background removed) for the "pop-out" shop cards: assets/m/<slug>-<colour>-cut.webp + cut.json
CUT = {}
_cutmeta = os.path.join(ROOT, "assets", "m", "cut.json")
if os.path.exists(_cutmeta):
    for _k, _v in json.load(open(_cutmeta)).items():
        if os.path.exists(os.path.join(ROOT, "assets", "m", _k + "-cut.webp")):
            CUT[_k] = _v


def card_tint(rgb):
    """Two soft tones for the card behind a cut-out model, taken from the hoodie's own colour."""
    r, g, b = rgb
    if 0.299 * r + 0.587 * g + 0.114 * b > 200:      # white / very light pieces: warm sand instead of grey-white
        return "#EDE6D8", "#DDD2BC"
    mix = lambda t: "#%02X%02X%02X" % tuple(int(c + (255 - c) * t) for c in (r, g, b))
    return mix(0.80), mix(0.66)

def build_products():
    for i, p in enumerate(CAT["products"]):
        c0 = p["colours"][0]
        st = STYLES[p["style"]]
        views = [("img", "Print"), ("img_alt", "Other side")] + ([("img_sleeve", "Sleeve")] if "img_sleeve" in c0 else []) + ([("img_detail", "Up close")] if "img_detail" in c0 else [])
        thumbs = "".join(f'<button type="button" class="thumb" data-view="{k}" aria-pressed="{"true" if j == 0 else "false"}"><img src="{c0[k]}" alt="{lab} view" width="784" height="980"></button>'
                         for j, (k, lab) in enumerate(views))
        has3 = "3XL" in st["sizes"] and p["price_3xl"] != p["price"]
        oversized = "oversized" in (fit_of(p, st)).lower()
        finder = not (fit_of(p, st)).lower().startswith("women")
        hint = FIT_HINT.get(p["style"], "Regular fit. Take your usual size.") + (" 3XL is ₹100 more." if has3 else "")
        where = p.get("print_desc") or {"pocket": "Small, on the left chest", "a4": "Centre chest, about 8 × 11 in", "a3": "Across the upper back, about 13 × 18 in"}[p["area"]]
        method = "printed edge to edge (sublimation)" if p["print_type_id"] == "2" else "direct-to-garment"
        fit = st["fit"] if p.get("vale") != "01" else "Unisex oversized, dropped shoulders, kangaroo pocket"
        fabric = st["fabric"] if p.get("vale") != "01" else "Heavyweight brushed fleece, 90% cotton and 10% polyester"
        same = [q for q in PRODUCTS if q["slug"] != p["slug"] and q["category"] == p["category"]]
        others = same + [q for q in PRODUCTS if q["slug"] != p["slug"] and q["category"] != p["category"]]
        catname = next(c["name"] for c in CATS if c["slug"] == p["category"])
        real = REAL.get(p["style"], []) if p.get("vale") != "01" else []
        model = MODEL.get(p["slug"])   # (colour code, path) of an AI model photo, if there is one
        mcol = c0
        if model:   # the AI model photo is the first, primary picture
            mcol = next((c for c in p["colours"] if c["code"] == model[0]), c0)
            who = WHO.get(f"{p['slug']}-{mcol['code']}", "a woman" if p["style"] == "FC32" else "a man")
            thumbs = thumbs.replace(' aria-pressed="true"', ' aria-pressed="false"', 1).replace(f'src="{c0["img"]}"', f'src="{mcol["img"]}"', 1)
            thumbs = f'<button type="button" class="thumb real model" data-src="{model[1]}" data-colour="{mcol["code"]}" aria-pressed="true"><img src="{model[1]}" alt="AI model photo: {who} wearing the {esc(p["name"])} in {esc(mcol["name"])}" width="784" height="980"></button>' + thumbs
            for mc, mp in MODEL_MORE.get(p["slug"], []):   # more AI photos, right after the first
                col2 = next((c for c in p["colours"] if c["code"] == mc), None)
                if not col2:
                    continue
                who2 = WHO.get(f"{p['slug']}-{mc}", "a man")
                extra = f'<button type="button" class="thumb real model" data-src="{mp}" data-colour="{mc}" aria-pressed="false"><img src="{mp}" alt="AI model photo: {who2} wearing the {esc(p["name"])} in {esc(col2["name"])}" width="784" height="980" loading="lazy"></button>'
                i = thumbs.find("</button>") + len("</button>")
                thumbs = thumbs[:i] + extra + thumbs[i:]
        worn = WORN.get(p["slug"], [])
        if worn:   # real photos of our own sample being worn: right after the first picture
            wb = "".join(f'<button type="button" class="thumb real worn" data-src="{w["src"]}" data-colour="{w["colour"]}" aria-pressed="false"><img src="{w["src"]}" alt="Real photo of our {esc(p["name"])} sample: {esc(w["caption"])}" width="784" height="980" loading="lazy"></button>' for w in worn)
            i = thumbs.find("</button>") + len("</button>")
            thumbs = thumbs[:i] + wb + thumbs[i:]
        if real:
            thumbs += "".join(f'<button type="button" class="thumb real" data-src="{r["src"]}" aria-pressed="false"><img src="{r["src"]}" alt="Plain {esc(st["name"].lower())}: {esc(r["caption"].lower())}" width="784" height="980" loading="lazy"></button>' for r in real)
        swatches = "".join(
            f'<button type="button" class="swatch" style="--c:{c["hex"]}" data-colour="{c["code"]}" aria-label="{esc(c["name"])}" aria-pressed="{"true" if c["code"]==mcol["code"] else "false"}"></button>'
            for j, c in enumerate(p["colours"]))
        sizes = "".join(f'<button type="button" class="size" data-size="{s}" aria-pressed="false">{s}</button>' for s in st["sizes"])
        more = "\n".join(card(q) for q in others[:4])
        data = json.dumps({"slug": p["slug"]})
        body = f"""
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/shop/">Shop</a><span>/</span><a href="/shop/{p['category']}/">{esc(catname)}</a><span>/</span><span>{esc(p['name'])}</span></nav>
  <section class="pdp" data-product='{esc(data)}'>
    <div class="gallery">
      <div class="main-img"><img id="main-img" fetchpriority="high" decoding="async" src="{model[1] if model else c0['img']}" alt="{('AI model photo: ' if model else '') + esc(p['name'])} in {esc(mcol['name'])}" width="784" height="980"></div>
      <div class="thumbs">{thumbs}</div>
      {'<p class="real-note" id="worn-note" hidden>Real photo of our own sample, taken at home.</p>' if worn else ''}
      {'<p class="real-note" id="real-note" hidden>Real photo of the plain ' + esc(st['name'].lower()) + ' from our maker, shown without the OONVALE print. Colour may differ.</p>' if real else ''}
    </div>

    <div class="buy">
      <p class="no">{esc(label(p))}</p>
      <h1 class="title">{esc(p['name'])}</h1>
      <p class="price" id="price">{price_html(p)}</p>
      <p class="eta" id="eta"><span aria-hidden="true">🚚</span> Free delivery · usually at your door in 5–8 working days<span id="eta-date"></span></p>
      <a class="pdp-rating" id="pdp-rating" href="#reviews" hidden></a>
      <p class="offer-tip" id="offer-tip" hidden></p>
      <p class="desc">{esc(p['long'])}</p>

      <div class="field">
        <div class="field-head"><span>Colour</span><span class="picked" id="colour-name">{esc(mcol['name'])}</span></div>
        <div class="swatches">{swatches}</div>
      </div>

      <div class="field">
        <div class="field-head"><span>Size</span><span class="size-links">{'<button type="button" class="link" id="open-finder">Find my size</button>' if finder else ''}<button type="button" class="link" id="open-sizes">Size chart</button></span></div>
        <div class="size-row">{sizes}</div>
        <p class="hint">{esc(hint)}</p>
      </div>

      <div class="qty-row">
        <div class="qty" aria-label="Quantity">
          <button type="button" data-step="-1" aria-label="Fewer">−</button><output id="qty">1</output><button type="button" data-step="1" aria-label="More">+</button>
        </div>
        <button type="button" class="add" id="add">Add to bag</button>
      </div>
      <div class="save-sheet" id="save-sheet" role="dialog" aria-modal="true" aria-labelledby="save-title" hidden>
        <form class="save-card" id="save-form" novalidate>
          <p class="save-title" id="save-title">Added to bag ✓ Save it with your mobile?</p>
          <p class="save-hint">Your bag stays saved, so you can come back and buy it later.</p>
          <input id="save-phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="10-digit mobile" aria-label="Mobile number">
          <p class="save-msg" id="save-msg" role="status"></p>
          <div class="save-btns"><button type="button" class="save-skip" id="save-skip">Skip</button><button type="submit" class="save-go">Save bag</button></div>
        </form>
      </div>
      <p class="error" id="add-error" role="alert" hidden></p>
      <div class="added-panel" id="added" role="status" aria-live="polite" hidden>
        <svg class="tick" viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><circle cx="12" cy="12" r="10.5"/><path d="M7.2 12.4l3.2 3.2 6.4-6.6"/></svg>
        <p class="added-text"><b>Added to your bag</b><span id="added-what"></span></p>
        <a class="go-bag" id="go-bag" href="/bag/">View bag <span class="go-bag-n" data-bag-count hidden>0</span><span class="go-arrow" aria-hidden="true">→</span></a>
      </div>

      <div class="sticky-buy" id="sticky-buy" hidden>
        <div class="sb-info"><span class="sb-name">{esc(p['name'])}</span><span class="sb-price" id="sb-price"></span></div>
        <button type="button" class="add" id="sb-add">Add to bag</button>
        <a class="add sb-bag" id="sb-bag" href="/bag/" hidden>View bag <span class="go-bag-n" data-bag-count hidden>0</span> →</a>
      </div>
      <ul class="trust" aria-label="Why shop with us">
        <li><span class="ti" aria-hidden="true">🚚</span> Free delivery across {AREA}</li>
        <li><span class="ti" aria-hidden="true">🔒</span> Secure prepaid checkout by Razorpay: UPI, cards, net banking</li>
        <li><span class="ti" aria-hidden="true">↺</span> Free replacement if it arrives damaged or misprinted</li>
        <li><span class="ti" aria-hidden="true">💬</span> Unsure about size? <a href="/contact/">Message us</a> before you order</li>
      </ul>

      <ul class="facts">
        <li><strong>Fit</strong> {esc(fit)}</li>
        <li><strong>Fabric</strong> {esc(fabric)}</li>
        <li><strong>Print</strong> {esc(where)}, {method}</li>
        <li><strong>Delivery</strong> Free within {AREA}, usually 3–5 working days after dispatch</li>
        <li><strong>Care</strong> Wash inside out in cold water. Don't iron on the print</li>
      </ul>
    </div>
  </section>

  <dialog class="sheet" id="sizes-dialog" aria-labelledby="sizes-title">
    <h2 id="sizes-title">Size chart</h2>
    <p>Garment measurements in inches, laid flat. Chest is measured all the way around.</p>
    {size_table(st)}
    <form method="dialog"><button class="add">Close</button></form>
  </dialog>
{finder_html(st, oversized) if finder else ''}

  <section class="reviews" id="reviews" aria-labelledby="reviews-title" hidden>
    <div class="reviews-head">
      <h2 id="reviews-title">Ratings &amp; reviews</h2>
      <button type="button" class="cta ghost" id="rate-open">Rate this piece</button>
    </div>
    <div class="reviews-body" id="reviews-body">
      <p class="reviews-empty" id="reviews-empty">No ratings yet. Bought it? Be the first to rate it, and add a photo of you wearing it to get <b>₹100 off</b> your next order.</p>
    </div>
  </section>

  <dialog class="sheet rate-sheet" id="rate-dialog" aria-labelledby="rate-title">
    <h2 id="rate-title">Rate the {esc(p['name'])}</h2>
    <form id="rate-check" novalidate>
      <p>Only buyers can rate. Enter the order number from your email and the mobile number you ordered with.</p>
      <div class="form-grid">
        <label><span>Order number</span><input name="order" placeholder="OV1001" autocapitalize="characters" maxlength="12" required></label>
        <label><span>Mobile number</span><input name="phone" type="tel" inputmode="numeric" maxlength="14" required></label>
      </div>
      <p class="error" id="rate-check-error" role="alert" hidden></p>
      <div class="rate-btns"><button type="button" class="link" data-close>Cancel</button><button type="submit" class="add">Continue</button></div>
    </form>
    <form id="rate-form" novalidate hidden>
      <p class="rate-hi" id="rate-hi"></p>
      <div class="star-pick" role="radiogroup" aria-label="Your rating">
        {''.join(f'<button type="button" role="radio" aria-checked="false" data-star="{n}" aria-label="{n} star{"s" if n > 1 else ""}">★</button>' for n in range(1, 6))}
        <span class="star-word" id="star-word"></span>
      </div>
      <div class="form-grid">
        <label class="span2"><span>Your review <em>(optional)</em></span><textarea name="text" rows="4" maxlength="1000" placeholder="How's the fit, fabric and print?"></textarea></label>
        <div class="span2 photo-field">
          <span class="photo-label">Photos <em>(optional, up to 3)</em></span>
          <div class="photo-row" id="photo-row">
            <label class="photo-add" id="photo-add"><input type="file" accept="image/*" multiple id="photo-input"><span aria-hidden="true">+</span><span class="visually-hidden">Add photos</span></label>
          </div>
          <p class="photo-note">Show us how it looks on you. Photos appear on the store after a quick check, and once yours is live we'll email you a <b>₹100 code</b> for your next order.</p>
        </div>
        <label class="span2"><span>Name shown <em>(first name only)</em></span><input name="name" maxlength="40" autocomplete="given-name"></label>
        <input class="hp" name="company" tabindex="-1" autocomplete="off" aria-hidden="true">
      </div>
      <p class="error" id="rate-error" role="alert" hidden></p>
      <div class="rate-btns"><button type="button" class="link" data-close>Cancel</button><button type="submit" class="add">Post rating</button></div>
    </form>
    <div id="rate-done" hidden>
      <p class="rate-thanks">Thank you! Your rating is live.</p>
      <div class="rate-btns"><button type="button" class="add" data-close>Done</button></div>
    </div>
  </dialog>

  <dialog class="photo-view" id="photo-view" aria-label="Buyer photo">
    <img id="photo-view-img" alt="">
    <form method="dialog"><button class="photo-close" aria-label="Close">×</button></form>
  </dialog>

  <section class="more">
    <h2>More {esc(catname.lower())}</h2>
    <ul class="grid grid-4">
{more}
    </ul>
  </section>
"""
        write(f"/shop/{p['slug']}/", head(f"{p['name']}{'' if p.get('vale') != '01' else ' hoodie'} — Oonvale", f"{p['short']} {st['name'] if p.get('vale') != '01' else 'Oversized heavyweight hoodie'}, {inr(p['price'])}. Free shipping across {AREA}.",
                                         f"/shop/{p['slug']}/", c0["img"],
                                         extra=f'<link rel="preload" as="image" href="{MODEL[p["slug"]][1] if p["slug"] in MODEL else c0["img"]}" fetchpriority="high">') + body + FOOT)

# ---------------------------------------------------------------- bag + checkout
# Delivery area. Without a GSTIN we sell only inside Rajasthan; set to None to ship across India again.
SHIP_ONLY = "Rajasthan"
AREA = SHIP_ONLY or "India"

STATES = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh",
  "Uttarakhand", "West Bengal"]

def build_bag():
    opts = "".join(f"<option>{s}</option>" for s in STATES) if not SHIP_ONLY else f"<option selected>{SHIP_ONLY}</option>"
    body = f"""
  <section class="bag-page">
    <h1 class="title">Your bag</h1>

    <div class="bag-empty" id="bag-empty" hidden>
      <p>Your bag is empty.</p>
      <a class="cta" href="/shop/">Go to the shop</a>
      <form class="save-bag restore" id="restore-bag" novalidate>
        <label for="restore-phone">Saved a bag before? Enter that mobile number.</label>
        <div class="save-row"><input id="restore-phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="10-digit mobile"><button type="submit">Get my bag</button></div>
        <p class="save-msg" id="restore-msg" role="status"></p>
      </form>
    </div>

    <div class="bag-layout" id="bag-layout" hidden>
      <div>
        <ul class="bag-items" id="bag-items"></ul>

        <form class="checkout" id="checkout" novalidate>
          <h2>Delivery details</h2>
          <div class="form-grid">
            <label class="span2"><span>Full name</span><input name="name" autocomplete="name" maxlength="60" required></label>
            <label><span>Email</span><input name="email" type="email" autocomplete="email" maxlength="120" required></label>
            <label><span>Mobile number</span><input name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="14" placeholder="10-digit mobile" required></label>
            <label class="span2"><span>House no., building, street</span><input name="address1" autocomplete="address-line1" maxlength="90" required></label>
            <label class="span2"><span>Area, landmark <em>(optional)</em></span><input name="address2" autocomplete="address-line2" maxlength="120"></label>
            <label><span>City</span><input name="city" autocomplete="address-level2" maxlength="60" required></label>
            <label><span>Pincode</span><input name="pin" inputmode="numeric" autocomplete="postal-code" maxlength="6" required></label>
            <label class="span2"><span>State</span><select name="state" autocomplete="address-level1" required><option value="">Choose your state</option>{opts}</select></label>
          </div>
          <input class="hp" name="company" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">
          <div class="pay-note">
            <strong>Payment</strong>
            <p>Pay securely with UPI, cards, netbanking or wallets through Razorpay. Your order goes to print as soon as payment is in.</p>
          </div>
          <button type="submit" class="add wide" id="place">Place order and pay</button>
          <p class="error" id="checkout-error" role="alert" hidden></p>
          <p class="fine">By placing an order you agree to our <a href="/policies/terms/">terms</a> and <a href="/policies/returns/">returns policy</a>.</p>
        </form>
      </div>

      <aside class="summary" aria-label="Order summary">
        <h2>Summary</h2>
        <dl>
          <div><dt>Subtotal</dt><dd id="sum-sub">₹0</dd></div>
          <div id="sum-offer-row" class="offer-row" hidden><dt id="sum-offer-label">Launch offer</dt><dd id="sum-offer">−₹0</dd></div>
          <div id="sum-code-row" class="offer-row" hidden><dt id="sum-code-label">Code</dt><dd id="sum-code">−₹0</dd></div>
          <div><dt>Shipping</dt><dd>Free</dd></div>
          <div class="total"><dt>Total</dt><dd id="sum-total">₹0</dd></div>
        </dl>
        <details class="code-box" id="code-box">
          <summary>Have a code?</summary>
          <div class="code-row">
            <input id="code-input" aria-label="Code" placeholder="e.g. THANKS7K2M9Q" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="20">
            <button type="button" class="code-apply" id="code-apply">Apply</button>
          </div>
          <p class="code-msg" id="code-msg" role="status" hidden></p>
        </details>
        <p class="offer-nudge" id="offer-nudge" hidden></p>
        <ul class="ticks">
          <li>Made to order in India</li>
          <li>Free shipping across {AREA}</li>{"<li>All-India delivery coming soon</li>" if SHIP_ONLY else ""}
          <li>Free replacement if it arrives damaged or misprinted</li>
        </ul>
      </aside>
    </div>

    <div class="placed" id="placed" hidden>
      <svg width="72" height="48" aria-hidden="true"><use href="#mono"/></svg>
      <h2>Thank you. Order <span id="placed-no"></span> is in.</h2>
      <p>We've emailed the details to <strong id="placed-email"></strong>. <span id="placed-msg"></span></p>
      <p class="placed-actions"><a class="cta" id="placed-track" href="/track/">Track this order</a> <button type="button" class="cta ghost" id="placed-invoice" hidden>Download invoice</button></p>
    </div>
  </section>
"""
    write("/bag/", head("Your bag — Oonvale", "Your OONVALE bag and checkout.", "/bag/", extra='<meta name="robots" content="noindex">') + body + FOOT)

def build_track():
    body = """
  <section class="narrow">
    <h1 class="title">Track your order</h1>
    <p class="lede">Enter the order number from your email and the mobile number you ordered with.</p>
    <form class="checkout" id="track-form" novalidate>
      <div class="form-grid">
        <label><span>Order number</span><input name="order" placeholder="OV1001" autocapitalize="characters" maxlength="12" required></label>
        <label><span>Mobile number</span><input name="phone" type="tel" inputmode="numeric" maxlength="14" required></label>
      </div>
      <button type="submit" class="add wide">Check status</button>
      <p class="error" id="track-error" role="alert" hidden></p>
    </form>
    <div class="track-result" id="track-result" hidden></div>
  </section>
"""
    write("/track/", head("Track your order — Oonvale", "Check the status of your OONVALE order.", "/track/") + body + FOOT)

def build_claim():
    reasons = [
        ("damaged", "Arrived damaged", "Torn, stained, a hole, or damaged in transit", True),
        ("misprint", "Print is wrong", "Misprinted, faded, cracked, or the wrong design or placement", True),
        ("wrong_item", "Wrong item", "A different product, colour or size from what I ordered", True),
        ("missing_item", "Something is missing", "An item from my order wasn't in the parcel", True),
        ("size", "It doesn't fit", "The size I chose is too big or too small", False),
        ("colour_screen", "Colour looks different from the photos", "", False),
        ("changed_mind", "I changed my mind", "", False),
    ]
    opts = "".join(
        f'<label class="reason{"" if ok else " no"}"><input type="radio" name="reason" value="{v}" required>'
        f'<span><strong>{esc(t)}</strong>{f"<em>{esc(d)}</em>" if d else ""}</span></label>'
        for v, t, d, ok in reasons)
    body = f"""
  <section class="narrow">
    <h1 class="title">Report a problem</h1>
    <p class="lede">If your hoodie arrived damaged, misprinted, wrong or incomplete, tell us here within {7} days of delivery and we'll put it right. Please read our <a href="/policies/returns/">returns policy</a> first.</p>

    <form class="checkout" id="claim-find" novalidate>
      <h2>1. Your order</h2>
      <div class="form-grid">
        <label><span>Order number</span><input name="order" placeholder="OV1001" autocapitalize="characters" maxlength="12" required></label>
        <label><span>Mobile number</span><input name="phone" type="tel" inputmode="numeric" maxlength="14" required></label>
      </div>
      <button type="submit" class="add wide">Continue</button>
      <p class="error" id="claim-find-error" role="alert" hidden></p>
    </form>

    <form class="checkout" id="claim-form" novalidate hidden>
      <div class="track-result claim-order"><p class="no"></p><p class="items"></p><p class="until"></p></div>

      <h2>2. What went wrong?</h2>
      <div class="reasons">{opts}</div>
      <p class="notice" id="claim-not-covered" hidden></p>

      <div id="claim-more" hidden>
        <div class="form-grid">
          <label class="span2" id="received-wrap" hidden><span>What did you receive instead?</span><input name="received" maxlength="200" placeholder="e.g. Navy instead of Black, or M instead of L"></label>
          <label class="span2"><span>Describe the problem</span><textarea name="details" rows="4" maxlength="1500" placeholder="Where is the problem, what does it look like, and when did you notice it?"></textarea></label>
        </div>

        <h2>3. Show us</h2>
        <div class="howto">
          <p><strong>Unboxing video (required).</strong> It must start with the sealed parcel and its label, then show the problem. Upload it to Google Drive, Google Photos or YouTube (unlisted), set it to "Anyone with the link", and paste the link.</p>
          <p><strong>Photos (required).</strong> Clear photos of the problem and of the size and print labels, in a Drive or Photos album link.</p>
        </div>
        <div class="form-grid">
          <label class="span2"><span>Unboxing video link</span><input name="video" type="url" inputmode="url" placeholder="https://drive.google.com/…" maxlength="500"></label>
          <label class="span2"><span>Photos link</span><input name="photos" type="url" inputmode="url" placeholder="https://photos.app.goo.gl/…" maxlength="500"></label>
        </div>

        <h2>4. What would you like?</h2>
        <div class="reasons two">
          <label class="reason"><input type="radio" name="wants" value="replacement"><span><strong>A replacement</strong><em>Same hoodie, reprinted and sent free</em></span></label>
          <label class="reason"><input type="radio" name="wants" value="refund"><span><strong>A refund</strong><em>Back to your original payment method in 5–7 working days</em></span></label>
        </div>

        <div class="confirms">
          <label><input type="checkbox" name="sealed"> My video starts with the sealed parcel and shows the problem.</label>
          <label><input type="checkbox" name="unworn"> The hoodie is unwashed and unworn, apart from trying it on.</label>
          <label><input type="checkbox" name="packaging"> I've kept the original packaging and will keep the hoodie until OONVALE replies.</label>
        </div>
        <input class="hp" name="company" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">
        <button type="submit" class="add wide" id="claim-submit">Submit claim</button>
        <p class="error" id="claim-error" role="alert" hidden></p>
        <p class="fine">We check every claim by hand and reply by email within 2 working days. Claims without an unboxing video can't be approved.</p>
      </div>
    </form>

    <div class="placed" id="claim-done" hidden>
      <h2>Claim <span id="claim-no"></span> received.</h2>
      <p>We've emailed you a copy. We'll check your video and photos and reply within 2 working days. Please keep the hoodie and its packaging until then.</p>
    </div>
  </section>
"""
    write("/claim/", head("Report a problem — Oonvale", "Report a damaged, misprinted, wrong or missing item from your OONVALE order.", "/claim/", extra='<meta name="robots" content="noindex">') + body + FOOT)

# ---------------------------------------------------------------- policies
POLICIES = {
"/policies/shipping/": ("Shipping policy", "How and when OONVALE orders ship.", f"""
<p>Every OONVALE hoodie is made to order in India and shipped by our print and fulfilment partner.</p>
<h2>Where we ship</h2>
<p>We ship to all serviceable pincodes in India. We don't ship outside India yet.</p>
<h2>Shipping cost</h2>
<p>Shipping is free on every order.</p>
<h2>How long it takes</h2>
<ul>
  <li><strong>Printing:</strong> your order is printed and dispatched within 2–3 working days of payment.</li>
  <li><strong>Delivery:</strong> usually 3–5 working days after dispatch. Remote pincodes can take a few days longer.</li>
  <li>Working days are Monday to Saturday, excluding public holidays.</li>
</ul>
<h2>Tracking</h2>
<p>When your order ships, we email you the courier name and tracking number. You can also check any time on the <a href="/track/">Track order</a> page.</p>
<h2>Payment</h2>
<p>All orders are prepaid. We don't offer cash on delivery.</p>
<h2>Wrong address or failed delivery</h2>
<p>Please check your address before placing the order. To change it, email us within 12 hours of paying. If a parcel comes back to us because the address was wrong or nobody accepted it, we can ship it again once you pay the re-shipping cost.</p>
<p>Questions? Email <a href="mailto:{EMAIL}">{EMAIL}</a> with your order number.</p>
"""),
"/policies/returns/": ("Returns, exchanges and refunds", "OONVALE's return, exchange, cancellation and refund policy.", f"""
<p>Each OONVALE hoodie is printed just for you after you order. Because of that, we can't take back pieces that arrive as ordered. If something is wrong with your order, we'll fix it for free.</p>
<h2>Damaged, defective, misprinted or wrong item</h2>
<ul>
  <li>Record a video while you open the parcel, starting with the sealed package and its label. <strong>We need this unboxing video to approve any claim</strong>, so please don't skip it.</li>
  <li>Within 7 days of delivery, <a href="/claim/">report the problem here</a> with your order number, the unboxing video and clear photos. Keep the original packaging until we reply.</li>
  <li>Once we confirm the problem, we'll send a free replacement, or give you a full refund if you prefer. You don't need to send the item back unless we ask.</li>
  <li>The item must be unwashed and unworn, apart from trying it on.</li>
  <li>If the parcel looks damaged when it arrives, tell the delivery person and take a photo before opening it.</li>
</ul>
<h2>Size and change of mind</h2>
<p>We don't offer returns or exchanges for the wrong size or a change of mind. Please check the size chart on each product page before ordering. If you're unsure, email us and we'll help you choose.</p>
<p>Small differences of up to about half an inch from the size chart are normal for made-to-order clothing and aren't a defect.</p>
<h2>Wrong address or refused delivery</h2>
<p>If a parcel comes back to us because the address or phone number was wrong or incomplete, nobody was available, or the delivery was refused, we keep it for you. We can ship it again once you pay the re-shipping cost, or refund the order amount minus the shipping and printing costs we've already paid. A parcel that isn't claimed within 60 days can't be refunded.</p>
<h2>Cancelling an order</h2>
<ul>
  <li>You can cancel free of charge before your order goes to print, usually within 12 hours of payment. Email us with your order number.</li>
  <li>Once printing has started, the order can't be cancelled.</li>
  <li>If an order isn't paid within 3 days, we may cancel it.</li>
</ul>
<h2>Refunds</h2>
<p>Approved refunds go back to your original payment method within 5–7 working days. Your bank may take a few more days to show it.</p>
"""),
"/policies/privacy/": ("Privacy policy", "How OONVALE collects and uses your information.", f"""
<p>This policy explains what information OONVALE collects on oonvale.in and how we use it. We follow India's Digital Personal Data Protection Act, 2023.</p>
<h2>What we collect</h2>
<ul>
  <li><strong>When you order:</strong> your name, email, mobile number, delivery address and what you ordered.</li>
  <li><strong>When you join our mailing list:</strong> your name and email or WhatsApp number.</li>
  <li><strong>Your bag:</strong> the items in your bag are stored only in your own browser, so they're still there when you come back.</li>
  <li><strong>How you use the site:</strong> pages you visit, products you view or add to your bag, and anonymous recordings of how the page is used (what's typed into forms and personal details on order pages are hidden). This helps us fix problems and improve the shop.</li>
</ul>
<h2>Cookies and analytics</h2>
<p>We use two analytics tools that set cookies or similar browser storage:</p>
<ul>
  <li><strong>PostHog</strong>, to understand how the site is used and fix problems. It doesn't build a profile with your name or contact details.</li>
  <li><strong>Meta Pixel</strong>, to measure our Facebook and Instagram ads. When you place an order, Meta also receives a scrambled (hashed) copy of your contact details so it can match the sale to an ad.</li>
</ul>
<p>To see which towns and states our visitors come from, the shop also looks up your approximate location (city, state and country) from your internet address using GeoJS. We save only the place name with the pages you view, never your exact address or internet address, and keep it in your browser for 12 hours so we don't look it up again.</p>
<p>If you choose to save your bag with your mobile number (the optional box after Add to bag), we keep that number with the items in your bag so you can get the bag back on any phone. We may send you one message about that bag. We don't share the number or use it for ads. Write to us to have it deleted.</p>
<p>You can block or clear these cookies in your browser settings; the shop still works without them.</p>
<h2>How we use it</h2>
<ul>
  <li>To make, ship and support your order, and to send you order and payment emails.</li>
  <li>To tell people on our mailing list about offers and new drops.</li>
</ul>
<h2>Who we share it with</h2>
<ul>
  <li>Our print and fulfilment partner, Qikink, and the courier delivering your order, only what they need to deliver it.</li>
  <li>Our payment provider, Razorpay, when you pay. Card and bank details go straight to Razorpay; we never see or store them.</li>
  <li>Google, which stores our order records (Google Sheets and Gmail).</li>
  <li>PostHog, Meta and GeoJS, for the analytics described above.</li>
</ul>
<p>We never sell your information.</p>
<h2>How long we keep it</h2>
<p>We keep order records for as long as the law requires for accounts and taxes. Mailing list details are kept until you ask us to remove them.</p>
<h2>Your choices</h2>
<p>You can ask to see, correct or delete your information, or to leave the mailing list, by emailing <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>
"""),
"/policies/terms/": ("Terms of use", "Terms for shopping at oonvale.in.", f"""
<p>These terms apply when you use oonvale.in or buy from OONVALE. By placing an order you agree to them.</p>
<h2>Products</h2>
<ul>
  <li>Our hoodies are made to order. Product images are mockups of the actual hoodie and print; the real colour can look slightly different on your screen.</li>
  <li>Sizes follow the size chart on each product page.</li>
</ul>
<h2>Prices and payment</h2>
<ul>
  <li>Prices are in Indian rupees and shipping within India is free.</li>
  <li>All orders are prepaid. An order is confirmed only after we receive payment.</li>
  <li>If we can't fulfil an order, for example because a colour or size is out of stock or a price was shown in error, we'll tell you and refund anything you paid in full.</li>
</ul>
<h2>Photo review thank-you codes</h2>
<ul>
  <li>When a verified buyer's review photo is approved and shown on the store, we email them a code for ₹100 off one future order.</li>
  <li>Each code works once, is valid for 90 days, can be shared with someone else, and can't be exchanged for cash. One code per order.</li>
  <li>We approve photos that show the product as received. We may decline photos that are unclear, not of the product, or not suitable to show publicly.</li>
</ul>
<h2>Shipping, returns and privacy</h2>
<p>See our <a href="/policies/shipping/">shipping policy</a>, <a href="/policies/returns/">returns policy</a> and <a href="/policies/privacy/">privacy policy</a>.</p>
<h2>Designs</h2>
<p>The OONVALE name, logo and all designs on this site belong to OONVALE. Please don't copy or sell them.</p>
<h2>Liability</h2>
<p>If something goes wrong with an order, our responsibility is limited to replacing the item or refunding what you paid for it.</p>
<h2>Law</h2>
<p>These terms are governed by the laws of India. We may update them from time to time; the version on this page applies to new orders.</p>
<p>Questions: <a href="mailto:{EMAIL}">{EMAIL}</a></p>
"""),
"/contact/": ("Contact us", "Get in touch with OONVALE.", f"""
<p>We're a small team and we read every message. Send us a note below and we'll reply by email within 24–48 hours.</p>
<form class="checkout" id="contact-form" novalidate>
  <div class="form-grid">
    <label><span>Your name</span><input name="name" autocomplete="name" maxlength="80" required></label>
    <label><span>Email</span><input name="email" type="email" autocomplete="email" maxlength="120" required></label>
    <label><span>Mobile number <em>(optional)</em></span><input name="phone" type="tel" inputmode="numeric" maxlength="14"></label>
    <label><span>Order number <em>(if it's about an order)</em></span><input name="order" placeholder="OV1001" autocapitalize="characters" maxlength="12"></label>
    <label class="span2"><span>What's it about?</span><select name="topic">
      <option>Order status</option><option>Size help</option><option>Payment</option>
      <option>Damaged or wrong item</option><option>Bulk or collab</option><option selected>Something else</option></select></label>
    <label class="span2"><span>Message</span><textarea name="message" rows="5" maxlength="2000" required></textarea></label>
  </div>
  <input class="hp" name="company" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">
  <button type="submit" class="add wide">Send message</button>
  <p class="error" id="contact-error" role="alert" hidden></p>
  <p class="fine" id="contact-claim" hidden>For a damaged, misprinted or wrong item, please <a href="/claim/">report it here</a> with your unboxing video. That's the fastest way to get it fixed.</p>
</form>
<div class="placed" id="contact-done" hidden><h2>Message sent.</h2><p>Thanks! We've emailed you a copy and we'll reply within 24–48 hours. Your reference is <strong id="contact-no"></strong>.</p></div>
<h2>Other ways to reach us</h2>
<ul class="contact-list">
  <li><strong>Email</strong> <a href="mailto:{EMAIL}">{EMAIL}</a></li>
  <li><strong>Instagram</strong> <a href="{IG}" target="_blank" rel="noopener noreferrer">@oonvale.in</a></li>
</ul>
<p>We reply within 24–48 hours. For anything about an order, please include your order number (it starts with OV).</p>
"""),
}

def build_policies():
    for path, (title, desc, content) in POLICIES.items():
        body = f"""
  <article class="narrow prose">
    <h1 class="title">{esc(title)}</h1>
    <p class="updated">Last updated 19 December 2026</p>
    {content}
  </article>
"""
        write(path, head(f"{title} — Oonvale", desc, path) + body + FOOT)

# ---------------------------------------------------------------- home page (editorial layout, prices from the catalogue)
def slide(p):
    c = p["colours"][0]
    catname = next(x["name"] for x in CATS if x["slug"] == p["category"])
    return f"""<li class="slide">
        <a href="/shop/{p['slug']}/">
          <div class="slide-img"><img src="{c['img']}" alt="{esc(p['name'])} in {esc(c['name'])}" loading="lazy" width="784" height="980"></div>
          <span class="slide-cat">{esc(catname)}</span>
          <span class="slide-name">{esc(p['name'])}</span>
          <span class="price" data-price="{p['price']}" data-mrp="{p.get('mrp', p['price'])}">{price_html(p)}</span>
        </a>
      </li>"""

def build_home():
    pick = []
    for c in CATS:   # two pieces from every category for the slider
        pick += [q for q in PRODUCTS if q["category"] == c["slug"]][:2]
    newest = max(int(q.get("vale", "01")) for q in PRODUCTS)
    new_in = [q for q in PRODUCTS if int(q.get("vale", "01")) == newest][:8]
    new_cat = next(x for x in CATS if x["slug"] == new_in[0]["category"])
    cats = "".join(f'<a class="cat-tile" href="/shop/{c["slug"]}/"><span>{esc(c["name"])}</span><span class="n">{sum(1 for q in PRODUCTS if q["category"] == c["slug"])} pieces</span></a>' for c in CATS if any(q["category"] == c["slug"] for q in PRODUCTS))
    lowest = min(q["price"] for q in PRODUCTS)
    page = head("Oonvale — Made slow. Worn often.",
                "Heavyweight hoodies, oversized tees, sweatshirts and jackets with quiet, minimal prints. Made to order in India. Free delivery.",
                "/", "/assets/home/hero.jpg",
                '<meta name="facebook-domain-verification" content="mldepx5ngnl6dagdkx4j8tr7q4hzzl">\n  <link rel="preload" as="image" href="/assets/home/hero.webp" media="(min-width: 761px)">')
    page = page.replace('<main class="page">', '<main class="page home">', 1)
    page += f"""
  <section class="ed-hero">
    <picture class="ed-hero-img">
      <source media="(max-width: 760px)" srcset="/assets/home/hero-m.webp">
      <source srcset="/assets/home/hero-1400.webp 1400w, /assets/home/hero.webp 2400w" sizes="(max-width: 1200px) 100vw, 1200px" type="image/webp">
      <img src="/assets/home/hero.jpg" alt="An off-white Karma Never Misses tee, a white Chai Hours hoodie and a black varsity jacket, folded on a stone plinth" width="2400" height="1350" fetchpriority="high">
    </picture>
    <div class="ed-hero-copy">
      <p class="ed-label">Oonvale · Made in India</p>
      <h1>Made slow.<br><em>Worn often.</em></h1>
      <p class="ed-sub">Heavy fabric, quiet prints and an easy fit. Printed to order for you, with free delivery.</p>
      <div class="ed-ctas"><a class="ed-btn" href="/shop/">Shop now</a><a class="ed-link" href="/shop/{new_cat['slug']}/">New: {esc(new_cat['name'].lower())} →</a></div>
    </div>
  </section>

  <section class="ed-slider" aria-labelledby="pick-title">
    <div class="ed-head">
      <div><p class="ed-label">The collection</p><h2 id="pick-title">Pick your piece</h2></div>
      <div class="slider-arrows"><button type="button" class="arrow" data-dir="-1" aria-label="Previous">←</button><button type="button" class="arrow" data-dir="1" aria-label="Next">→</button></div>
    </div>
    <ul class="slides" id="slides">
      {"".join(slide(q) for q in pick)}
    </ul>
    <div class="slider-dots" id="slider-dots" aria-hidden="true"></div>
  </section>

  <section class="ed-cats" aria-label="Shop by category">{cats}</section>

  <section class="drop ed-new" aria-labelledby="drop-title">
    <div class="ed-head">
      <div><p class="ed-label">New in</p><h2 id="drop-title">{esc(new_cat['name'])}</h2></div>
      <a class="ed-link" href="/shop/{new_cat['slug']}/">See all →</a>
    </div>
    <ul class="grid">
{chr(10).join(card(q) for q in new_in)}
    </ul>
    <div class="shop-cta"><a class="ed-btn" href="/shop/">Shop all {len(PRODUCTS)} pieces</a></div>
  </section>

  <section class="ed-promise" aria-label="Why Oonvale">
    <div><b>Free delivery</b><span>Every order, from {inr(lowest)}.</span></div>
    <div><b>Made to order</b><span>Printed for you, so nothing sits in a warehouse.</span></div>
    <div><b>Secure prepaid checkout</b><span>UPI, cards and net banking by Razorpay.</span></div>
    <div><b>Damaged or misprinted?</b><span>We replace it free.</span></div>
  </section>

  <section class="waitlist" id="waitlist" aria-labelledby="waitlist-title">
    <div class="waitlist-copy">
      <h2 id="waitlist-title">Get offers and new drops first.</h2>
      <p>Join the list and we'll tell you about offers, new colours and the next drop before anyone else.</p>
    </div>
    <form class="form" id="waitlist-form" novalidate>
      <label>
        <span>Name</span>
        <input name="name" type="text" autocomplete="name" maxlength="80" placeholder="Your name">
      </label>
      <label>
        <span>Email or WhatsApp number</span>
        <input name="contact" type="text" inputmode="email" autocomplete="email" required maxlength="120" placeholder="you@email.com or 98XXXXXXXX">
      </label>
      <input class="hp" name="company" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button type="submit">Join the list</button>
      <p class="fine">Offers and new drops only. No spam.</p>
      <p class="error" role="alert" hidden></p>
    </form>
    <div class="form-done" id="waitlist-done" role="status" hidden>
      <strong>You're on the list. 🙌</strong>
      <span>We'll keep you posted on offers and new drops.</span>
    </div>
  </section>
"""
    page += FOOT.replace('<script src="/shop.js', '<script src="/script.js?v=6"></script>\n<script src="/shop.js', 1)
    open(f"{ROOT}/index.html", "w", encoding="utf-8").write(page)


if __name__ == "__main__":
    build_shop(); build_products(); build_bag(); build_track(); build_claim(); build_policies(); build_home()
    print("built")
