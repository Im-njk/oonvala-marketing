"""Single source of truth for the whole catalogue (Vale 01 + Vale 02).

Writes:
  data/catalog.json      - used by the shop pages
  backend/Catalog.gs     - same data for the Apps Script backend

A product is one design on one Qikink style. Each product lists its prints
(placement on Qikink + size + print-file stem); the design code for a colour is
stem + ink letter (L = light ink for dark garments, D = dark ink for light ones).
"""
import json, os, math

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

COLOURS = {
    "Bk":  {"name": "Black",           "hex": "#1D1D1F"},
    "Nb":  {"name": "Navy Blue",       "hex": "#1F2A44"},
    "Gn":  {"name": "Bottle Green",    "hex": "#1F4D3A"},
    "Mn":  {"name": "Maroon",          "hex": "#6B1F2A"},
    "Wh":  {"name": "White",           "hex": "#F2F2F0"},
    "LBp": {"name": "Light Baby Pink", "hex": "#F4D4D8"},
    "Lv":  {"name": "Lavender",        "hex": "#C9BFE3"},
    "OG":  {"name": "Olive Green",     "hex": "#4E5433"},
    "OFw": {"name": "Off White",       "hex": "#EDE8DC"},
    "MYl": {"name": "Mustard Yellow",  "hex": "#D8A630"},
    "Rd":  {"name": "Red",             "hex": "#A3232C"},
    # all-over-print colourways (the garment is printed edge to edge)
    "Ch":  {"name": "Charcoal",        "hex": "#1E1E1C"},
    "Oat": {"name": "Oat",             "hex": "#EAE3D6"},
    "Nvy": {"name": "Midnight Navy",   "hex": "#1F2A44"},
    "Olv": {"name": "Olive",           "hex": "#3D4630"},
    "Rst": {"name": "Rust",            "hex": "#A94F2A"},
}
DARK_INK_ON = {"Wh", "LBp", "Lv", "OFw", "MYl", "Oat"}  # light garments get dark ink

CATEGORIES = [
    ("hoodies", "Hoodies", "Regular, pullover, zip, acid wash and cropped."),
    ("oversized-hoodies", "Oversized hoodies", "Heavy 400 GSM, cut loose. Our first drop."),
    ("sweatshirts", "Sweatshirts", "Crew necks for every day, regular and oversized."),
    ("t-shirts", "T-shirts", "Oversized tees, classic and acid wash, with one line on the chest."),
    ("jackets", "Jackets", "A varsity jacket and printed bombers."),
]

# Qikink styles. size chart: size -> (chest, length) in inches, laid flat measurements from Qikink
STYLES = {
    "UH32": dict(name="Oversized Hoodie", category="oversized-hoodies", sku="UOsHd", cost=735,
                 sizes=["S", "M", "L", "XL", "XXL", "3XL"],
                 chart={"S": (40, 27), "M": (42, 28), "L": (44, 29), "XL": (46, 30), "XXL": (48, 31), "3XL": (50, 32)},
                 fit="Unisex oversized, dropped shoulders, kangaroo pocket",
                 fabric="400 GSM brushed fleece, 90% cotton and 10% polyester", sleeve=False),
    "UH24": dict(name="Hoodie", category="hoodies", sku="UHd", cost=515,
                 sizes=["S", "M", "L", "XL", "XXL", "3XL"],
                 chart={"S": (40, 26), "M": (42, 27), "L": (44, 28), "XL": (46, 29), "XXL": (48, 30), "3XL": (50, 31)},
                 fit="Unisex regular fit, kangaroo pocket, ribbed cuffs and hem",
                 fabric="300 GSM brushed fleece, 90% cotton and 10% polyester", sleeve=True),
    "UH83": dict(name="Pullover Hoodie", category="hoodies", sku="UPuHd", cost=504,
                 sizes=["S", "M", "L", "XL", "XXL", "3XL"],
                 chart={"S": (40, 27), "M": (42, 28), "L": (44, 29), "XL": (46, 30), "XXL": (48, 31), "3XL": (50, 32)},
                 fit="Unisex regular fit, clean hood with no drawcords, kangaroo pocket",
                 fabric="260 GSM terry, 90% cotton and 10% polyester", sleeve=True),
    "UH38": dict(name="Zip Hoodie", category="hoodies", sku="UHwZHd", cost=819,
                 sizes=["S", "M", "L", "XL", "XXL", "3XL"],
                 chart={"S": (40, 26), "M": (42, 27), "L": (44, 28), "XL": (46, 29), "XXL": (48, 30), "3XL": (50, 31)},
                 chart_note="Approximate. Measurements can differ by about an inch.",
                 fit="Unisex regular fit, full-length metal zip, split kangaroo pocket",
                 fabric="400 GSM brushed fleece, 90% cotton and 10% polyester", sleeve=True),
    "UH62": dict(name="Acid Wash Hoodie", category="hoodies", sku="UAHD", cost=798,
                 sizes=["S", "M", "L", "XL", "XXL", "3XL"],
                 chart={"S": (40, 26), "M": (42, 27), "L": (44, 28), "XL": (46, 29), "XXL": (48, 30), "3XL": (50, 31)},
                 fit="Unisex regular fit, washed by hand so every piece is a little different",
                 fabric="300 GSM 100% cotton, acid washed", sleeve=False, photos=True),
    "FC32": dict(name="Cropped Hoodie", category="hoodies", sku="FCpHd", cost=362,
                 sizes=["XS", "S", "M", "L", "XL", "XXL"],
                 chart={"XS": (32, 16), "S": (34, 16.5), "M": (36, 17), "L": (38, 17.5), "XL": (40, 18), "XXL": (42, 18.5)},
                 fit="Women's cropped fit, sits at the waist, ribbed cuffs and hem",
                 fabric="300 GSM brushed fleece, 90% cotton and 10% polyester", sleeve=False),
    "UH26": dict(name="Sweatshirt", category="sweatshirts", sku="USs", cost=410,
                 sizes=["S", "M", "L", "XL", "XXL", "3XL"],
                 chart={"S": (40, 26), "M": (42, 27), "L": (44, 28), "XL": (46, 29), "XXL": (48, 30), "3XL": (50, 31)},
                 fit="Unisex regular fit crew neck, ribbed cuffs and hem",
                 fabric="300 GSM brushed fleece, 90% cotton and 10% polyester", sleeve=True),
    "UH35": dict(name="Oversized Sweatshirt", category="sweatshirts", sku="UOSs", cost=651,
                 sizes=["S", "M", "L", "XL", "XXL", "3XL"],
                 chart={"S": (40, 27), "M": (42, 28), "L": (44, 29), "XL": (46, 30), "XXL": (48, 31), "3XL": (50, 32)},
                 fit="Unisex oversized crew neck, dropped shoulders",
                 fabric="400 GSM brushed fleece, 90% cotton and 10% polyester", sleeve=False),
    "UA26": dict(name="Printed Sweatshirt", category="sweatshirts", sku="UAopUss", sku_colour="Wh", cost=572, aop=True,
                 sizes=["S", "M", "L", "XL", "XXL"],
                 chart={"S": (40, 26), "M": (42, 27), "L": (44, 28), "XL": (46, 29), "XXL": (48, 30)},
                 chart_note="Approximate. Measurements can differ by about an inch.",
                 fit="Unisex regular fit crew neck, contrast black rib at the neck, cuffs and hem",
                 fabric="240 GSM polyester fleece, printed edge to edge", sleeve=True,
                 panels={"fr": (24, 30), "bk": (24, 30), "ls": (16, 28), "rs": (16, 28)}),
    "UJ31": dict(name="Varsity Jacket", category="jackets", sku="UVarJac", cost=683,
                 sizes=["S", "M", "L", "XL", "XXL", "3XL"],
                 chart={"S": (40, 26), "M": (42, 27), "L": (44, 28), "XL": (46, 29), "XXL": (48, 30), "3XL": (50, 31)},
                 fit="Unisex varsity jacket, snap buttons, off-white sleeves, striped rib collar and cuffs",
                 fabric="300 GSM cotton fleece body", sleeve=True, sleeve_ink="D"),
    "UA30": dict(name="Bomber Jacket", category="jackets", sku="UAopBrJac", sku_colour="Bk", cost=797, aop=True,
                 sizes=["S", "M", "L", "XL", "XXL"],
                 chart={"S": (40, 26), "M": (42, 27), "L": (44, 28), "XL": (46, 29), "XXL": (48, 30)},
                 chart_note="Approximate. Measurements can differ by about an inch.",
                 fit="Unisex bomber, full zip, black rib collar, cuffs and hem, side pockets",
                 fabric="240 GSM polyester fleece, printed edge to edge", sleeve=True,
                 panels={"fr": (24, 28), "bk": (24, 28), "ls": (16, 28), "rs": (16, 28), "ypn": (24, 8), "wp": (8, 8)}),
    "FA30": dict(name="Women's Bomber Jacket", category="jackets", sku="FAopWBrJac", sku_colour="Wh", cost=750, aop=True,
                 sizes=["XS", "S", "M", "L", "XL", "XXL"],
                 chart={"XS": (32, 19), "S": (34, 20), "M": (36, 21), "L": (38, 22), "XL": (40, 23), "XXL": (42, 24)},
                 fit="Women's cropped bomber, full zip, black rib collar, cuffs and hem, side pockets",
                 fabric="240 GSM polyester fleece, printed edge to edge", sleeve=True,
                 panels={"fr": (22, 24), "bk": (22, 24), "ls": (15, 26), "rs": (15, 26), "ypn": (22, 7), "wp": (7, 7)}),
}

STYLES["UC22"] = dict(name="Oversized Tee", category="t-shirts", sku="UOsMRnHs", cost=260,
                     sizes=["XS", "S", "M", "L", "XL", "XXL"],
                     chart={"XS": (40, 27), "S": (42, 28), "M": (44, 29), "L": (46, 30), "XL": (48, 31), "XXL": (50, 32)},
                     chart_note="Approximate. Measurements can differ by about an inch.",
                     fit="Unisex oversized, dropped shoulders, half sleeves",
                     fabric="240 GSM heavyweight cotton", sleeve=False)
STYLES["UC61"] = dict(name="Acid Wash Oversized Tee", category="t-shirts", sku="UAOsMrnhs", cost=430,
                     sizes=["XS", "S", "M", "L", "XL", "XXL"],
                     chart={"XS": (39, 27), "S": (41, 28), "M": (43, 29), "L": (45, 30), "XL": (47, 31), "XXL": (49, 32)},
                     chart_note="Approximate. Every acid-wash piece is a little different.",
                     fit="Unisex oversized, dropped shoulders, half sleeves",
                     fabric="240 GSM cotton, acid washed", sleeve=False, photos=True)
# print areas: placement on Qikink, width, height (inches), and print-cost with GST
AREAS = {
    "pocket": ("lp", 4, 4, 105),
    "a4": ("fr", 7.8, 11, 147),
    "a3": ("bk", 12.76, 18, 259),
    "back-a4": ("bk", 8.3, 11.7, 147),
    "crop-a4": ("fr", 6.6, 9.3, 147),
}
SLEEVE = ("ls", 3.5, 12, 105)
# 23 Dec 2026: sleeve prints dropped on every printed (DTG) piece to keep prices low; all-over prints keep their sleeves.
SLEEVE_PRINTS = False
PRICE_MULTIPLIER = 1.5   # MRP shown struck through = cost x this; the real price is cost + MARGIN
# 23 Dec 2026: every piece earns about Rs 250 on its own and about Rs 200 in a combo (Rs 50 off each on 2+ pieces).
MARGIN = 250             # profit per piece we aim for, after Razorpay fees
GATEWAY_FEE = 0.0236     # Razorpay 2% + 18% GST
XXXL_EXTRA = 50          # 3XL costs Qikink about Rs 21-52 more
SHIP = 100

# ---------------------------------------------------------------- Vale 01 (UH32, unchanged)
VALE01 = [
    ("the-essential", "01", "The Essential", "OV01Essential", "pocket", 1699, ["Bk", "Nb", "Gn", "Mn"], ["Wh"],
     "Two linked rings on the chest. Nothing more.",
     "Our quietest piece. The OONVALE rings sit small on the left chest, so the hoodie does the talking: heavy, soft and cut loose."),
    ("the-signature", "02", "The Signature", "OV02Signature", "a3", 1899, ["Bk", "Gn", "Nb"], ["Wh"],
     "OONVALE across the shoulders.",
     "A clean, wide OONVALE wordmark across the upper back, with EST. 2026 underneath. Plain front, so it works for office days and weekends alike."),
    ("desi-edition", "03", "Desi Edition", "OV03Desi", "a4", 1799, ["Bk", "Mn"], ["Wh", "Lv"],
     "ऊन on the chest.",
     "ऊन means wool. The word that started the brand, set large on the chest in Devanagari with a small OONVALE beneath it."),
    ("the-statement", "04", "The Statement", "OV04Statement", "a3", 1899, ["Nb", "Bk"], ["Wh"],
     "Warmth, made simple. On the back.",
     "Our line, said once and small, under the rings on the upper back. For people who like a message that doesn't shout."),
    ("pocket-tag", "05", "Pocket Tag", "OV05PocketTag", "pocket", 1699, ["Mn", "Bk", "Gn"], ["Wh"],
     "OONVALE and ऊन on the chest.",
     "A small two-line tag on the left chest: OONVALE in English and ऊन in Hindi. Easy to wear every day."),
    ("sukoon", "06", "Sukoon", "OV06Sukoon", "a3", 1899, ["Bk", "Nb"], ["Wh"],
     "सुकून, with its meaning.",
     "सुकून across the back, with a dictionary-style meaning: calm, comfort, peace of mind. The feeling of a heavy hoodie on a cold day."),
    ("big-rings", "07", "Big Rings", "OV07BigRings", "a3", 1899, ["Bk"], ["Lv", "LBp", "Wh"],
     "The rings, large on the back.",
     "The OONVALE monogram at full size across the back, with the wordmark beneath. Our boldest piece."),
    ("the-label", "08", "The Label", "OV08Label", "a4", 1799, ["Bk"], ["Wh", "LBp"],
     "A boxed label on the chest.",
     "Styled like a garment label: OONVALE, VALE 01 · EST. 2026 and ऊन से बना सुकून inside a thin box on the chest."),
]
HERO01 = {"the-essential": "Bk", "the-signature": "Gn", "desi-edition": "Wh", "the-statement": "Nb",
          "pocket-tag": "Mn", "sukoon": "Bk", "big-rings": "Lv", "the-label": "LBp"}

# ---------------------------------------------------------------- Vale 02 designs
# key: (name, stem, area, sleeve stem, short, long)
DESIGNS = {
    "winter-club": ("Winter Club", "OV09WinterClub", "a4", "OVS2SleeveOon",
                    "OONVALE Winter Club, with a big 26.",
                    "An arched OONVALE in a heavy serif, WINTER CLUB beneath it and a big 26 for the year we started. Varsity spirit, nothing loud."),
    "off-duty": ("Off Duty", "OV11OffDuty", "a4", "OVS1SleeveWordmark",
                 "off duty. on comfort.",
                 "Two short lines on the chest, set in a soft serif: off duty, on comfort. For weekends, late nights and the days in between."),
    "coordinates": ("Coordinates", "OV12Coordinates", "a4", "OVS2SleeveOon",
                    "Where we're from, on the chest.",
                    "The rings over 27.15° N · 74.85° E, the coordinates of the town where OONVALE began, with MADE IN INDIA underneath."),
    "the-thread": ("The Thread", "OV13TheThread", "a3", "OVS2SleeveOon",
                   "One line that becomes the rings.",
                   "A single unbroken thread runs across the upper back and loops into the OONVALE rings: one thread, made warm."),
    "slow-days": ("Slow Days", "OV14SlowDays", "a3", "OVS1SleeveWordmark",
                  "slow days, warm layers. On the back.",
                  "Our favourite kind of day, written large across the upper back in a soft serif, with the rings beneath."),
    "varsity-o": ("Varsity O", "OV15VarsityO", "pocket", "OVS1SleeveWordmark",
                  "A varsity O on the chest.",
                  "A big serif O inside a double ring, like a patch on an old college jacket. Small on the left chest."),
    "the-crest": ("The Crest", "OV16TheCrest", "a4", "OVS1SleeveWordmark",
                  "ऊन inside a round crest.",
                  "A round seal with OONVALE around the top, EST · 2026 around the bottom and ऊन in the middle."),
    "ring-monogram": ("Ring Monogram", "OVA1RingMonogram", "aop", None,
                      "The rings, repeated all over.",
                      "Small OONVALE rings in a staggered repeat, printed edge to edge, with the wordmark running down the left sleeve."),
    "thread-lines": ("Thread Lines", "OVA2ThreadLines", "aop", None,
                     "Flowing thread lines, all over.",
                     "Our thread drawing repeated in rows across the whole garment, with the wordmark running down the left sleeve."),
}

# style -> list of (design, area override or None, light-ink colours, dark-ink colours)
LINEUP = {
    "UH24": [("coordinates", None, ["Bk", "Nb", "Gn", "Mn"], ["Wh", "Lv"]),
             ("slow-days", None, ["Bk", "Nb", "Mn"], ["Wh", "Lv"]),
             ("the-crest", None, ["Bk", "Gn", "Nb"], ["Wh"])],
    "UH83": [("the-crest", None, ["Bk", "Nb"], ["Wh", "OFw"]),
             ("coordinates", None, ["Bk", "Nb"], ["OFw"]),
             ("winter-club", None, ["Nb", "Bk"], ["Wh", "OFw"])],
    "UH38": [("varsity-o", None, ["Bk"], ["Wh"]),
             ("the-thread", None, ["Bk"], ["Wh"]),
             ("slow-days", None, ["Bk"], ["Wh"])],
    "UH62": [("slow-days", None, ["Bk", "Mn", "Nb", "Gn"], []),
             ("the-thread", None, ["Nb", "Bk", "Gn", "Mn"], []),
             ("off-duty", None, ["Mn", "Bk", "Nb", "Gn"], [])],
    "FC32": [("off-duty", "crop-a4", ["Bk", "Mn"], ["LBp", "MYl"]),
             ("the-crest", "crop-a4", ["Bk", "Mn"], ["LBp"]),
             ("varsity-o", None, ["Mn", "Bk"], ["LBp", "MYl"])],
    "UH26": [("winter-club", None, ["Nb", "Bk", "Mn", "OG"], ["Wh", "Lv"]),
             ("coordinates", None, ["OG", "Bk", "Nb"], ["Wh", "LBp"]),
             ("off-duty", None, ["Bk", "Mn"], ["Wh", "LBp", "Lv"])],
    "UH35": [("winter-club", None, ["Bk", "Nb", "Gn", "Mn"], ["Wh", "Lv"]),
             ("the-thread", None, ["Bk", "Gn"], ["Wh", "LBp"]),
             ("slow-days", None, ["Nb", "Bk"], ["Wh", "Lv"])],
    "UA26": [("ring-monogram", None, ["Ch"], ["Oat"]),
             ("thread-lines", None, ["Ch"], ["Oat"])],
    "UJ31": [("varsity-o", None, ["Nb", "Bk", "Gn", "Mn", "Rd"], ["Lv"]),
             ("winter-club", "back-a4", ["Mn", "Nb", "Bk", "Gn"], ["Lv"]),
             ("the-crest", "back-a4", ["Gn", "Bk", "Nb"], ["Lv"])],
    "UA30": [("ring-monogram", None, ["Ch"], ["Oat"]),
             ("thread-lines", None, ["Ch"], ["Oat"])],
    "FA30": [("ring-monogram", None, ["Ch"], ["Oat"]),
             ("thread-lines", None, ["Oat"], ["Ch"])],
}
# Keep the light-ink / dark-ink rule for AOP: Ch = charcoal ground with oat rings (L), Oat = oat ground (D)
for st in ("UA26", "UA30", "FA30"):
    LINEUP[st] = [(d, a, [c for c in l + dk if c == "Ch"], [c for c in l + dk if c == "Oat"]) for d, a, l, dk in LINEUP[st]]


# ---------------------------------------------------------------- Vale 03: one minimal print on the chest, a small sleeve mark
# key: (name, stem, chest print (else pocket rings only), short, long)
DESIGNS3 = {
    "the-mark": ("The Mark", "OV301TheMark", False, "Just the rings, on the chest.",
                 "The two OONVALE rings, small on the left chest. Nothing else to say."),
    "slow-mornings": ("Slow Mornings", "OV302SlowMornings", True, "A half sun over soft lines.",
                      "A rising half sun over three soft lines, with SLOW MORNINGS beneath."),
    "stay-soft": ("Stay Soft", "OV303StaySoft", True, "stay soft. the world is hard enough.",
                  "Two lines in a quiet italic serif across the chest: stay soft, the world is hard enough."),
    "patang": ("Patang", "OV304Patang", True, "A kite and उड़ते रहो.",
               "A single kite on a long dotted string, with उड़ते रहो (keep flying) beneath it."),
    "chai-hours": ("Chai Hours", "OV305ChaiHours", True, "A cutting chai, drawn simple.",
                   "A line-drawn cutting chai glass with steam rising, and chai hours. beneath. All day, every day."),
    "every-phase": ("Every Phase", "OV306EveryPhase", True, "Seven moon phases in a row.",
                    "The moon from new to full in one clean row, with every phase counts. beneath."),
    "bauhaus": ("Bauhaus", "OV307Bauhaus", True, "Nine shapes in a grid.",
                "Circles, quarters and triangles in a three-by-three grid, in two tones. Form follows feeling."),
    "golden-hour": ("Golden Hour", "OV308GoldenHour", True, "A striped setting sun.",
                    "A sunset drawn in stripes that thin out towards the horizon, with golden hour in italic beneath."),
    "not-in-a-hurry": ("Not in a Hurry", "OV309NotInAHurry", True, "not in a hurry.",
                       "Three words set across the chest, with a slow dotted line that ends in a single dot."),
    "orbit": ("Orbit", "OV310Orbit", True, "stay in your orbit.",
              "A small solar system of thin rings and planets around a warm sun, with stay in your orbit. beneath."),
    "the-long-way": ("The Long Way", "OV311TheLongWay", True, "A mountain line and a sun.",
                     "One continuous mountain line with a winding trail and a small sun, and THE LONG WAY UP beneath."),
    "warm-inside": ("Warm Inside", "OV312WarmInside", True, "A flame, and warm inside.",
                    "A simple two-tone flame with warm inside. beneath it. For the coldest days."),
}
VALE03_STYLES = {  # style -> (light-ink colours, dark-ink colours)
    "UH32": (["Bk", "Nb", "Gn", "Mn"], ["Wh", "Lv"]),
    "UH35": (["Bk", "Nb", "Gn", "Mn"], ["Wh", "Lv"]),
    "UH24": (["Bk", "Nb", "Gn", "Mn"], ["Wh", "Lv"]),
    "UH26": (["Bk", "Nb", "OG", "Mn"], ["Wh", "Lv"]),
}

# ---------------------------------------------------------------- Vale 03 all-over prints, on the bomber jackets
# key: (name, tile stem, short, long). Ch = charcoal ground (light ink), Oat = oat ground (dark ink).
AOP3 = {
    "patang-sky": ("Patang Sky", "OVA31PatangSky", "Kites drifting all over.",
                   "Little rust kites on dotted strings, scattered edge to edge like a Sankranti sky, with the wordmark down the left sleeve."),
    "bauhaus-grid": ("Bauhaus Grid", "OVA32BauhausGrid", "Shapes in a quiet grid, all over.",
                     "Circles, quarters, triangles and squares in a fine grid, in two tones, printed edge to edge."),
    "moon-phases": ("Moon Phases", "OVA33MoonPhases", "Rows of moon phases, all over.",
                    "The moon from new to full and back, in offset rows across the whole jacket, with a rust full moon in each row."),
    "chai-break": ("Chai Break", "OVA34ChaiBreak", "Cutting chai, all over.",
                   "Line-drawn cutting chai glasses with steam rising, scattered across the jacket. For every chai break."),
    "golden-hours": ("Golden Hours", "OVA35GoldenHours", "Striped suns, all over.",
                     "Rows of striped setting suns on a thin horizon line, printed edge to edge."),
    "peaks": ("Peaks", "OVA36Peaks", "Mountain lines and suns, all over.",
              "One continuous mountain line in rows, each peak with a small rust sun and a dotted trail beneath."),
}
# ---------------------------------------------------------------- Vale 04: small quotes on the left chest of the zip hoodie
# key: (name, stem, short, long). Print files: /home/claude/designs/render_v4.py
DESIGNS4 = {
    "quiet-is-a-flex": ("Quiet Is a Flex", "OV401QuietIsAFlex", "quiet is a flex.",
                        "quiet is a flex. Two lines in a soft serif on the left chest, with a small rust dot."),
    "soft-heart": ("Soft Heart", "OV402SoftHeart", "soft heart, strong spine.",
                   "soft heart, strong spine. A half-filled heart and two lines, small on the left chest."),
    "rest-is-productive": ("Rest Is Productive", "OV403RestIsProductive", "rest is productive.",
                           "rest is productive. A rust crescent moon over two lines, small on the left chest."),
    "own-home": ("Own Home", "OV404OwnHome", "become your own home.",
                 "become your own home. A little line-drawn house with a rust door, small on the left chest."),
    "bloom-anyway": ("Bloom Anyway", "OV405BloomAnyway", "bloom anyway.",
                     "bloom anyway. A five-petal rust flower over two lines, small on the left chest."),
    "dheere-dheere": ("Dheere Dheere", "OV406DheereDheere", "धीरे धीरे, सब होगा।",
                      "धीरे धीरे, सब होगा। (slowly, it all works out). A rising sun over two Hindi lines, small on the left chest."),
    "warmer-things": ("Warmer Things", "OV407WarmerThings", "made of warmer things.",
                      "made of warmer things. The OONVALE rings over two lines, small on the left chest."),
    "keep-your-light-on": ("Keep Your Light On", "OV408KeepYourLightOn", "keep your light on.",
                           "keep your light on. A four-point rust spark over two lines, small on the left chest."),
}
VALE04_STYLES = {"UH38": (["Bk"], ["Wh"])}   # Qikink makes the zip hoodie in black and white only

AOP3_STYLES = {"UA30": ["Ch", "Nvy", "Olv", "Rst", "Oat"], "FA30": ["Oat", "Rst", "Nvy", "Olv", "Ch"]}
AOP3_WAY = {"Ch": "L", "Oat": "D", "Nvy": "N", "Olv": "O", "Rst": "R"}  # which tile colourway each ground uses

# ---------------------------------------------------------------- Vale 05: oversized tees, one A4 print on the chest
# key: (name, stem, short, long). Different designs on each tee.
DESIGNS5 = {
    "UC22": {
        "act-dont-attach": ("Act Don't Attach", "OV501ActDontAttach", "act. don't attach.",
                            "Three words in a tall italic serif, with a small wave and bhagavad gita · 2.47 beneath. Do the work, let go of the result."),
        "karma-never-misses": ("Karma Never Misses", "OV502KarmaNeverMisses", "A round karma seal.",
                               "KARMA NEVER MISSES runs twice around a ring, with a four-point star in the middle and what goes around beneath."),
        "chhota-shehar": ("Chhota Shehar", "OV503ChhotaShehar", "छोटा शहर, बड़े सपने.",
                          "छोटा शहर, बड़े सपने in Devanagari across the chest: small town, big dreams. For everyone who started somewhere small."),
        "chai-over-coffee": ("Chai Over Coffee", "OV504ChaiCoffee", "CHAI > COFFEE.",
                             "A steaming cup, a bold CHAI, and COFFEE struck out beneath it. Non-negotiable, kadak, from 4 pm."),
        "overthinking-club": ("Overthinking Club", "OV505OverthinkingClub", "Overthinking Club, members only.",
                              "A club badge with OC in the middle and Overthinking Club beneath it. Membership renews daily."),
        "low-battery": ("Low Battery", "OV506LowBattery", "LOW BATTERY, HIGH AMBITION.",
                        "A battery at 7 percent, charging on chai, over LOW BATTERY, HIGH AMBITION in heavy worn letters."),
    },
    "UC61": {
        "doubt-me-watch": ("Doubt Me Watch", "OV507DoubtMeWatch", "DOUBT ME. WATCH.",
                           "Three heavy words stacked across the chest, in worn print that suits the acid wash. Street issue, for the unbothered."),
        "earned-not-given": ("Earned Not Given", "OV508EarnedNotGiven", "EARNED, NOT GIVEN.",
                             "Inside a warning-label box with hazard stripes: EARNED, NOT GIVEN. Handle with ambition."),
        "kaam-bolega": ("Kaam Bolega", "OV509KaamBolega", "काम बोलेगा, बस.",
                        "काम बोलेगा, बस in Devanagari, with KAAM BOLEGA, BAS. beneath. Let the work do the talking."),
        "rajasthan-raised": ("Rajasthan Raised", "OV510RajasthanRaised", "Arched RAJASTHAN over a desert sun.",
                             "RAJASTHAN in an arch over a setting sun and dunes, with RAISED beneath, like an old college tee."),
        "desert-racing-club": ("Desert Racing Club", "OV511DesertRacingClub", "Desert Racing Club, No. 27.",
                               "Chequered flags, DESERT RACING CLUB and a big 27, with NH-48 and NH-68 in small type. No brakes on dreams."),
        "main-character": ("Main Character", "OV512MainCharacter", "MAIN CHARACTER ENERGY.",
                           "MAIN CHARACTER ENERGY across the chest, outlined and solid, with a few sparkles around it."),
    },
}
VALE05_STYLES = {  # style -> (light-ink colours, dark-ink colours)
    "UC22": (["Bk", "Nb", "Mn", "OG"], ["Wh", "OFw"]),
    "UC61": (["Bk", "Nb", "Mn", "OG", "Gn"], []),
}


def round_price(x):
    """Round up to the next 50, minus 1: 1561 -> 1599, 1541 -> 1549."""
    return int(math.ceil(x / 50.0) * 50 - 1)


def price_from_cost(cost):
    """Price that leaves MARGIN after the gateway fee, rounded to the nearest ten and ending in 9: 762 -> 1039."""
    return int(round((cost + MARGIN) / (1 - GATEWAY_FEE) / 10.0) * 10 - 1)


def price_for(style, area, sleeve):
    s = STYLES[style]
    if s.get("aop"):
        cost = s["cost"] + SHIP
    else:
        cost = s["cost"] + AREAS[area][3] + (SLEEVE[3] if sleeve else 0) + SHIP
    return price_from_cost(cost)


def colour(code, ink, img_base, views):
    c = {"code": code, "name": COLOURS[code]["name"], "hex": COLOURS[code]["hex"], "ink": "light" if ink == "L" else "dark"}
    c.update({k: f"{img_base}-{code}-{v}.jpg" for k, v in views.items()})
    return c


def style_info(code):
    s = STYLES[code]
    return {"code": code, "name": s["name"], "category": s["category"], "sku_prefix": s["sku"],
            "sizes": s["sizes"], "size_chart_in": {k: list(v) for k, v in s["chart"].items()},
            "chart_note": s.get("chart_note", ""), "fit": s["fit"], "fabric": s["fabric"]}


# Default (first) colour per product: rotate through the palette so neighbouring cards in a category
# never share a colour, instead of everything opening in black. Same order as the shop (newest vale first).
HERO_CYCLE = ["Nb", "Gn", "Lv", "Mn", "Wh", "OG", "Bk", "Rst", "Nvy", "Olv", "LBp", "Mnt", "Cor", "MYl", "Gm", "OFw", "Rd", "Ch", "Oat"]

def vary_heroes(products):
    shown = sorted(products, key=lambda p: -int(p["vale"]))
    for cat in dict.fromkeys(p["category"] for p in shown):
        recent, k = [], 0
        for p in [q for q in shown if q["category"] == cat]:
            codes = [c["code"] for c in p["colours"]]
            if len(codes) < 2:
                continue
            order = HERO_CYCLE[k:] + HERO_CYCLE[:k]
            pick = next((c for c in order if c in codes and c not in recent), codes[0])
            k = (HERO_CYCLE.index(pick) + 1) % len(HERO_CYCLE) if pick in HERO_CYCLE else k
            p["colours"].sort(key=lambda c: c["code"] != pick)
            recent = (recent + [pick])[-3:]


def build():
    products = []
    # Vale 01 on UH32, exactly as before (design codes already in Qikink)
    for slug, no, name, stem, area, _old_price, light, dark, short, long in VALE01:
        placement, w, h, _ = AREAS[area]
        price = price_for("UH32", area, False)
        view = "back" if placement == "bk" else "front"
        cols = []
        for code in light + dark:
            ink = "L" if code in light else "D"
            c = colour(code, ink, f"/assets/p/{slug}", {})
            c["design_code"] = stem + ink + "_1"
            c["img"] = f"/assets/p/{slug}-{code}-{view}.jpg"
            c["img_alt"] = f"/assets/p/{slug}-{code}-{'back' if view == 'front' else 'front'}.jpg"
            cols.append(c)
        cols.sort(key=lambda c: c["code"] != HERO01[slug])
        products.append({
            "slug": slug, "no": no, "name": name, "design": name, "vale": "01", "style": "UH32",
            "category": "oversized-hoodies", "short": short, "long": long,
            "price": price, "price_3xl": price + XXXL_EXTRA, "area": area, "print_view": view,
            "placement_sku": placement, "width_in": w, "height_in": h,
            "print_type_id": "1",
            "prints": [{"placement_sku": placement, "width_in": w, "height_in": h, "stem": stem}],
            "colours": cols,
        })

    # Vale 02 on the other styles
    n = 9
    for style, items in LINEUP.items():
        s = STYLES[style]
        for key, area_override, light, dark in items:
            dname, stem, area, sleeve_stem, short, long = DESIGNS[key]
            slug = f"{key}-{s['name'].lower().replace(chr(39), '').replace(' ', '-')}"
            if s.get("aop"):
                panels = s["panels"]
                prints = [{"placement_sku": pl, "width_in": w, "height_in": h, "stem": f"{stem}{{ink}}_{pl}_{style}"}
                          for pl, (w, h) in panels.items()]
                view, area_used, has_sleeve = "model", "aop", True
                print_desc = "All over, printed edge to edge, with OONVALE down the left sleeve"
                views = {"img": "model", "img_alt": "pattern"}
            else:
                area_used = area_override or area
                placement, w, h, _ = AREAS[area_used]
                view = "back" if placement == "bk" else "front"
                has_sleeve = s["sleeve"] and SLEEVE_PRINTS
                prints = [{"placement_sku": placement, "width_in": w, "height_in": h, "stem": stem + "{ink}_1"}]
                if has_sleeve:
                    ink_fixed = s.get("sleeve_ink")
                    prints.append({"placement_sku": SLEEVE[0], "width_in": SLEEVE[1], "height_in": SLEEVE[2],
                                   "stem": sleeve_stem + (ink_fixed or "{ink}") + "_1"})
                where = {"pocket": "small on the left chest", "a4": "centre chest", "crop-a4": "centre chest",
                         "a3": "across the upper back", "back-a4": "upper back"}[area_used]
                print_desc = where[0].upper() + where[1:] + (", plus a small mark down the left sleeve" if has_sleeve else "")
                views = {"img": view, "img_alt": "back" if view == "front" else "front"}
                if has_sleeve and style != "UJ31":
                    views["img_sleeve"] = "sleeve"
            price = price_for(style, area_used, has_sleeve)
            cols = []
            for code in light + dark:
                ink = "L" if code in light else "D"
                c = colour(code, ink, f"/assets/p/{slug}", views)
                c["design_codes"] = [pr["stem"].replace("{ink}", ink) for pr in prints]
                if s.get("sku_colour"):
                    c["sku_colour"] = s["sku_colour"]
                cols.append(c)
            has_3xl = "3XL" in s["sizes"]
            products.append({
                "slug": slug, "no": f"{n:02d}", "name": f"{dname} {s['name']}", "design": dname, "vale": "02",
                "style": style, "category": s["category"], "short": short, "long": long,
                "price": price, "price_3xl": price + XXXL_EXTRA if has_3xl else price,
                "area": area_used, "print_view": view, "print_desc": print_desc,
                "print_type_id": "2" if s.get("aop") else "1",
                "prints": prints, "colours": cols,
            })
            if s.get("aop"):
                products[-1]["tile_stem"] = stem + "{ink}_tile"
            n += 1

    # Vale 03: one minimal print across the chest (The Mark: just the rings on the pocket), sleeve mark where Qikink offers it
    for style, (light, dark) in VALE03_STYLES.items():
        s = STYLES[style]
        for key, (dname, stem, chest, short, long) in DESIGNS3.items():
            slug = f"{key}-{s['name'].lower().replace(' ', '-')}"
            area3 = "a4" if chest else "pocket"
            fp, fw, fh, fc = AREAS[area3]
            prints = [{"placement_sku": fp, "width_in": fw, "height_in": fh, "stem": stem + "{ink}_1"}]
            cost = s["cost"] + fc + SHIP
            sleeve3 = s["sleeve"] and SLEEVE_PRINTS
            if sleeve3:
                prints.append({"placement_sku": SLEEVE[0], "width_in": SLEEVE[1], "height_in": SLEEVE[2],
                               "stem": stem + "Sleeve{ink}_1"})
                cost += SLEEVE[3]
            price = price_from_cost(cost)
            view = "front"
            views = {"img": "front", "img_alt": "back"}
            if sleeve3:
                views["img_sleeve"] = "sleeve"
            cols = []
            for code in light + dark:
                ink = "L" if code in light else "D"
                c = colour(code, ink, f"/assets/p/{slug}", views)
                c["design_codes"] = [pr["stem"].replace("{ink}", ink) for pr in prints]
                cols.append(c)
            products.append({
                "slug": slug, "no": f"{n:02d}", "name": f"{dname} {s['name']}", "design": dname, "vale": "03",
                "style": style, "category": s["category"], "short": short, "long": long,
                "price": price, "price_3xl": price + XXXL_EXTRA if "3XL" in s["sizes"] else price,
                "area": area3, "print_view": view,
                "print_desc": ("Centre chest" if chest else "OONVALE rings small on the left chest") + (", plus a small mark down the left sleeve" if sleeve3 else ""),
                "print_type_id": "1", "prints": prints, "colours": cols,
            })
            n += 1

    # Vale 03 all-over prints on the bombers
    for style, cols_order in AOP3_STYLES.items():
        s = STYLES[style]
        for key, (dname, stem, short, long) in AOP3.items():
            slug = f"{key}-{s['name'].lower().replace(chr(39), '').replace(' ', '-')}"
            prints = [{"placement_sku": pl, "width_in": w, "height_in": h, "stem": f"{stem}{{ink}}_{pl}_{style}"}
                      for pl, (w, h) in s["panels"].items()]
            views = {"img": "model", "img_alt": "pattern"}
            cols = []
            for code in cols_order:
                way = AOP3_WAY[code]
                c = colour(code, "D" if code == "Oat" else "L", f"/assets/p/{slug}", views)
                c["way"] = way
                c["design_codes"] = [pr["stem"].replace("{ink}", way) for pr in prints]
                c["sku_colour"] = s["sku_colour"]
                cols.append(c)
            products.append({
                "slug": slug, "no": f"{n:02d}", "name": f"{dname} {s['name']}", "design": dname, "vale": "03",
                "style": style, "category": s["category"], "short": short, "long": long,
                "price": price_for(style, "aop", True), "price_3xl": price_for(style, "aop", True),
                "area": "aop", "print_view": "model",
                "print_desc": "All over, printed edge to edge, with OONVALE down the left sleeve",
                "print_type_id": "2", "prints": prints, "colours": cols, "tile_stem": stem + "{ink}_tile",
            })
            n += 1

    # Vale 04: small quotes on the left chest of the zip hoodie, nothing else
    for style, (light, dark) in VALE04_STYLES.items():
        s = STYLES[style]
        fp, fw, fh, fc = AREAS["pocket"]
        for key, (dname, stem, short, long) in DESIGNS4.items():
            slug = f"{key}-{s['name'].lower().replace(' ', '-')}"
            prints = [{"placement_sku": fp, "width_in": fw, "height_in": fh, "stem": stem + "{ink}_1"}]
            price = price_for(style, "pocket", False)
            cols = []
            for code in light + dark:
                ink = "L" if code in light else "D"
                c = colour(code, ink, f"/assets/p/{slug}", {"img": "front", "img_alt": "back"})
                c["design_codes"] = [pr["stem"].replace("{ink}", ink) for pr in prints]
                cols.append(c)
            products.append({
                "slug": slug, "no": f"{n:02d}", "name": f"{dname} {s['name']}", "design": dname, "vale": "04",
                "style": style, "category": s["category"], "short": short, "long": long,
                "price": price, "price_3xl": price + XXXL_EXTRA if "3XL" in s["sizes"] else price,
                "area": "pocket", "print_view": "front", "print_desc": "Small on the left chest",
                "print_type_id": "1", "prints": prints, "colours": cols,
            })
            n += 1

    # Vale 05: oversized tees, one A4 print centre chest
    for style, (light, dark) in VALE05_STYLES.items():
        s = STYLES[style]
        fp, fw, fh, fc = AREAS["a4"]
        for key, (dname, stem, short, long) in DESIGNS5[style].items():
            slug = f"{key}-{s['name'].lower().replace(' ', '-')}"
            prints = [{"placement_sku": fp, "width_in": fw, "height_in": fh, "stem": stem + "{ink}_1"}]
            price = price_for(style, "a4", False)
            cols = []
            for code in light + dark:
                ink = "L" if code in light else "D"
                c = colour(code, ink, f"/assets/p/{slug}", {"img": "front", "img_alt": "back"})
                c["design_codes"] = [pr["stem"].replace("{ink}", ink) for pr in prints]
                cols.append(c)
            products.append({
                "slug": slug, "no": f"{n:02d}", "name": f"{dname} {s['name']}", "design": dname, "vale": "05",
                "style": style, "category": s["category"], "short": short, "long": long,
                "price": price, "price_3xl": price,
                "area": "a4", "print_view": "front", "print_desc": "Centre chest, A4 size",
                "print_type_id": "1", "prints": prints, "colours": cols,
            })
            n += 1

    vary_heroes(products)
    # MRP: the price each piece sold at before the 23 Dec 2026 discount (cost x 1.5, up to ..49/..99; 3XL + 100).
    # The shop shows it struck through next to the real price, which is what customers pay.
    for p in products:
        st = STYLES[p["style"]]
        if st.get("aop"):
            cost = st["cost"] + SHIP
        else:
            cost = st["cost"] + SHIP
            for pr in p["prints"]:
                if pr["placement_sku"] == SLEEVE[0]:
                    cost += SLEEVE[3]
                else:
                    cost += next(a[3] for a in AREAS.values() if a[0] == pr["placement_sku"] and a[1] == pr["width_in"])
        # MRP set at about twice the selling price, so the shop shows about 50% off (30 Dec 2026)
        p["mrp"] = p["price"] * 2 + 1
        p["mrp_3xl"] = p["price_3xl"] * 2 + 1 if p["price_3xl"] != p["price"] else p["mrp"]
    for p in products:                      # close-up of fabric and print, made by tools/detail_cards.py
        for c in p["colours"]:
            c["img_detail"] = f"/assets/p/{p['slug']}-{c['code']}-detail.jpg"
    catalog = {
        # Launch offer: % off every piece, by how many pieces are in the bag. Ends at "ends" (IST).
        # 23 Dec 2026: prices are cost + about Rs 250; buy 2 or more and every piece is Rs 50 off ("flat" = rupees, not %).
        "offer": {"name": "Combo offer", "kind": "flat", "ends": "2027-01-10T23:59:59+05:30", "tiers": [[2, 50]]},
        "product": "UH32 TriLayer Comfort Oversized Hoodie", "sku_prefix": "UOsHd",  # legacy fields for Vale 01
        "sizes": STYLES["UH32"]["sizes"], "size_chart_in": {k: list(v) for k, v in STYLES["UH32"]["chart"].items()},
        "categories": [{"slug": a, "name": b, "blurb": c} for a, b, c in CATEGORIES],
        "styles": {k: style_info(k) for k in STYLES},
        "products": products,
    }
    os.makedirs(f"{ROOT}/data", exist_ok=True)
    with open(f"{ROOT}/data/catalog.json", "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=1)
    with open(f"{ROOT}/backend/Catalog.gs", "w", encoding="utf-8") as f:
        f.write("// Generated by tools/catalog.py from the same data as data/catalog.json. Do not edit by hand.\n")
        f.write("var CATALOG = " + json.dumps(catalog, ensure_ascii=False, indent=1) + ";\n")
    return catalog


if __name__ == "__main__":
    c = build()
    print(len(c["products"]), "products,", sum(len(p["colours"]) for p in c["products"]), "colourways")
    for p in c["products"]:
        print(f'{p["no"]} {p["style"]:5} {p["slug"]:34} ₹{p["price"]:>5}  {len(p["colours"])} colours  {[x["placement_sku"] for x in p["prints"]]}')
