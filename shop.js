// OONVALE shop: bag (stored in this browser), product page, checkout and tracking.
// Same Apps Script web app as the waitlist.
const API_URL = window.OONVALE_ENV.api; // set in /env.js per environment
const MAX_QTY = 5;

/* ---------------- helpers ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const inr = n => "₹" + Number(n).toLocaleString("en-IN");

let catalogPromise;
function catalog() {
  catalogPromise = catalogPromise || fetch("/data/catalog.json?v=15").then(r => r.json());
  return catalogPromise;
}
const product = (cat, slug) => cat.products.find(p => p.slug === slug);
const colourOf = (p, code) => p && p.colours.find(c => c.code === code);
const unitPrice = (p, size) => (size === "3XL" ? p.price_3xl : p.price);
const mrpPrice = (p, size) => (size === "3XL" ? (p.mrp_3xl || p.price_3xl) : (p.mrp || p.price));
/* offer: same rule as offerPct_() in the backend, which decides the real amount.
   kind "flat": the tier value is rupees off each piece; otherwise it is % off. */
let OFFER_FLAT = false;
function offerPct(cat, pieces) {
  const o = cat.offer;
  OFFER_FLAT = !!(o && o.kind === "flat");
  if (!o || !pieces || Date.now() > new Date(o.ends).getTime()) return 0;
  let pct = 0; o.tiers.forEach(([n, p]) => { if (pieces >= n) pct = p; }); return pct;
}
const offerPrice = (unit, pct) => !pct ? unit : OFFER_FLAT ? unit - pct : Math.round(unit * (100 - pct) / 100 / 10) * 10 - 1;
const offLabel = v => OFFER_FLAT ? `${inr(v)} off` : `${v}% off`;
// unit: what the piece sells for; mrp: the price it sold at before (struck through when higher).
const priceHtml = (unit, pct, mrp) => {
  const now = offerPrice(unit, pct), was = Math.max(mrp || 0, unit);
  if (was <= now) return inr(now);
  const label = mrp > unit ? `${Math.round((was - now) / was * 100)}% off` : offLabel(pct);
  return `<s class="was">${inr(was)}</s> <span class="now">${inr(now)}</span> <span class="off">${label}</span>`;
};
const offerOn = cat => !!(cat.offer && cat.offer.tiers && cat.offer.tiers.length && Date.now() <= new Date(cat.offer.ends).getTime());
function offerBar(cat) {
  const o = cat.offer;
  if (!offerOn(cat) || $("#offer-bar")) return;
  const days = Math.max(0, Math.ceil((new Date(o.ends) - Date.now()) / 86400000));
  const flat = o.kind === "flat";
  const tiers = o.tiers.map(([n, p]) => n === 1 ? `${flat ? inr(p) : p + "%"} off everything` : `${flat ? inr(p) + " off each" : p + "% off"} on ${n}${n === o.tiers[o.tiers.length - 1][0] ? "+" : ""} pieces`).join(" · ");
  const bar = document.createElement("div");
  bar.id = "offer-bar"; bar.className = "offer-bar"; bar.setAttribute("role", "note");
  bar.innerHTML = `<strong>${o.name}</strong><span>${tiers}</span><span class="ends">${days <= 1 ? "Ends today" : `Ends in ${days} days`}</span>`;
  document.body.prepend(bar);
}
async function initOffer() {
  const cat = await catalog(), pct = offerPct(cat, 1);
  offerBar(cat);
  if (pct) $$("[data-price]").forEach(el => { el.innerHTML = priceHtml(Number(el.dataset.price), pct, Number(el.dataset.mrp || 0)); });
}
const sizesOf = (cat, p) => (p && cat.styles && cat.styles[p.style] ? cat.styles[p.style].sizes : cat.sizes);
const styleName = (cat, p) => (p && p.vale && p.vale !== "01" && cat.styles ? cat.styles[p.style].name : "Hoodie");

/* ---------------- bag (localStorage, with a fallback if storage is blocked) ---------------- */
let memoryBag = [];
function readBag() {
  try { const v = JSON.parse(localStorage.getItem("oonvale-bag") || "[]"); return Array.isArray(v) ? v : []; }
  catch { return memoryBag; }
}
function saveBag(items) {
  memoryBag = items;
  try { localStorage.setItem("oonvale-bag", JSON.stringify(items)); } catch { /* private mode: keep in memory */ }
  updateCount();
}
function updateCount() {
  const n = readBag().reduce((s, i) => s + i.qty, 0);
  $$("[data-bag-count]").forEach(el => { el.textContent = n; el.hidden = n === 0; });
}
function addToBag(item) {
  const bag = readBag();
  const same = bag.find(i => i.slug === item.slug && i.colour === item.colour && i.size === item.size);
  if (same) same.qty = Math.min(MAX_QTY, same.qty + item.qty);
  else bag.push(item);
  saveBag(bag);
}

/* ---------------- product page ---------------- */
/* ---------------- product analytics (views and add to bag, shown on the dashboard) ---------------- */
function visitorId() {
  try {
    let v = localStorage.getItem("oonvale-visitor");
    if (!v) { v = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join(""); localStorage.setItem("oonvale-visitor", v); }
    return v;
  } catch (e) { return "anon" + Math.random().toString(36).slice(2, 12); }
}
/* Where this visitor came from (UTM tags, ad click ids or the referring site). A new campaign link
   replaces it; otherwise it lasts 30 days. Sent with every product event and with the order. */
let ATTR = null;
function attribution() {
  if (ATTR) return ATTR;
  const KEY = "oonvale-src", DAYS = 30;
  const clean = v => String(v || "").toLowerCase().replace(/[^a-z0-9_.\- ]/g, "").trim().slice(0, 60);
  const q = new URLSearchParams(location.search);
  let ref = "";
  try { ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : ""; } catch (e) {}
  const site = h => /instagram/.test(h) ? "instagram" : /(^|\.)(facebook|fb)\.|^fb\.me|messenger/.test(h) ? "facebook"
    : /google\./.test(h) ? "google" : /youtube|youtu\.be/.test(h) ? "youtube" : /whatsapp|wa\.me/.test(h) ? "whatsapp"
    : /^(t\.co|x\.com|twitter\.com)$/.test(h) ? "x" : h;
  let fresh = null;
  if (q.get("utm_source")) fresh = { src: clean(q.get("utm_source")), med: clean(q.get("utm_medium")), cmp: clean(q.get("utm_campaign")) };
  else if (q.get("fbclid")) fresh = { src: ref && site(ref) === "instagram" ? "instagram" : "facebook", med: "social", cmp: "" };
  else if (q.get("gclid")) fresh = { src: "google", med: "cpc", cmp: "" };
  else if (ref && !/(^|\.)oonvale\.in$/.test(ref) && ref !== location.hostname) {
    const s0 = site(ref);
    fresh = { src: clean(s0), med: s0 === "google" ? "organic" : ["instagram", "facebook", "youtube", "whatsapp", "x"].includes(s0) ? "social" : "referral", cmp: "" };
  }
  try {
    if (fresh && fresh.src) { fresh.t = Date.now(); localStorage.setItem(KEY, JSON.stringify(fresh)); ATTR = fresh; }
    else {
      const old = JSON.parse(localStorage.getItem(KEY) || "null");
      ATTR = old && Date.now() - old.t < DAYS * 86400000 ? old : { src: "direct", med: "", cmp: "" };
    }
  } catch (e) { ATTR = fresh && fresh.src ? fresh : { src: "direct", med: "", cmp: "" }; }
  return ATTR;
}
const attrFields = () => { const a = attribution(); return { src: a.src, med: a.med || "", cmp: a.cmp || "" }; };

function pixel(event, params, eventId) {
  if (window.oonvalePixel) window.oonvalePixel(event, params, eventId);
}
function ph(event, props) {
  if (window.oonvaleTrack) window.oonvaleTrack(event, props);
}

/* approximate place from the visitor's IP (city, state, country), looked up once and kept for 12 hours */
const GEO_KEY = "oonvale-geo";
let geoPromise = null;
function geo() {
  if (geoPromise) return geoPromise;
  try { const g = JSON.parse(localStorage.getItem(GEO_KEY) || "null"); if (g && Date.now() - g.t < 12 * 3600e3) return (geoPromise = Promise.resolve(g)); } catch (e) {}
  geoPromise = fetch("https://get.geojs.io/v1/ip/geo.json", { cache: "no-store" }).then(r => r.json()).then(j => {
    const g = { city: j.city || "", region: j.region || "", country: j.country || "", t: Date.now() };
    try { localStorage.setItem(GEO_KEY, JSON.stringify(g)); } catch (e) {}
    return g;
  }).catch(() => ({ city: "", region: "", country: "" }));
  return geoPromise;
}
const geoSoon = () => Promise.race([geo(), new Promise(r => setTimeout(() => r({ city: "", region: "", country: "" }), 1500))]);

async function trackEvent(event, data) {
  if (/^(localhost|127\.)/.test(location.hostname)) return;
  const g = await geoSoon();
  const body = JSON.stringify({ action: "event", event, visitor: visitorId(), ...attrFields(), city: g.city, region: g.region, country: g.country, ...data });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(API_URL, new Blob([body], { type: "text/plain" }))) return;
  } catch (e) {}
  fetch(API_URL, { method: "POST", body, mode: "no-cors", keepalive: true }).catch(() => {});
}

async function initProduct(root) {
  const { slug } = JSON.parse(root.dataset.product);
  const cat = await catalog();
  const p = product(cat, slug);
  const params = new URLSearchParams(location.search);
  let colour = colourOf(p, params.get("c")) ? params.get("c") : p.colours[0].code;
  let size = null, qty = 1, view = "img";
  try {
    const k = "oonvale-viewed-" + slug;
    if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, "1"); trackEvent("view", { slug }); }
  } catch (e) { trackEvent("view", { slug }); }
  pixel("ViewContent", { content_ids: [slug + "-" + colour], content_type: "product", content_name: p.name,
    value: offerPrice(unitPrice(p, "M"), offerPct(cat, 1)), currency: "INR" });
  ph("product_viewed", { product: slug, name: p.name, colour, category: p.category, vale: p.vale,
    price: offerPrice(unitPrice(p, "M"), offerPct(cat, 1)) });

  const mainImg = $("#main-img"), thumbs = $$(".thumb"), err = $("#add-error"), added = $("#added");
  { // the AI model photo is the first picture; it shows one colour only
    const m = thumbs.find(t => t.classList.contains("model"));
    if (m && !params.get("c")) colour = m.dataset.colour;
    if (m && m.dataset.colour === colour) view = "real:" + m.dataset.src;
  }

  function render() {
    const c = colourOf(p, colour);
    const realBtn = view.startsWith("real:") ? thumbs.find(t => t.dataset.src === view.slice(5)) : null;
    mainImg.src = realBtn ? realBtn.dataset.src : (c[view] || c.img);
    const isModel = !!(realBtn && realBtn.classList.contains("model"));
    const isWorn = !!(realBtn && realBtn.classList.contains("worn"));
    const note = $("#real-note"); if (note) note.hidden = !realBtn || isModel || isWorn;
    const wnote = $("#worn-note"); if (wnote) wnote.hidden = !isWorn;
    const mnote = $("#model-note"); if (mnote) mnote.hidden = !isModel;
    const badge = $("#ai-badge"); if (badge) badge.hidden = !isModel;
    mainImg.alt = `${p.name} in ${c.name}`;
    thumbs.forEach(t => { if (t.dataset.view && c[t.dataset.view]) t.querySelector("img").src = c[t.dataset.view]; });
    thumbs.forEach(t => t.setAttribute("aria-pressed", String((t.dataset.view || "real:" + t.dataset.src) === view)));
    $("#colour-name").textContent = c.name;
    $$(".swatch").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.colour === colour)));
    $$(".size").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.size === size)));
    $("#qty").textContent = qty;
    const pct1 = offerPct(cat, 1);
    $("#price").innerHTML = priceHtml(unitPrice(p, size || "M"), pct1, mrpPrice(p, size || "M"));
    const tip = $("#offer-tip");
    if (tip) {
      const more = offerOn(cat) ? cat.offer.tiers.filter(([n]) => n > 1) : [];
      tip.hidden = !more.length;
      if (more.length) tip.textContent = more.map(([n, q], i) => `${i ? "" : "Buy "}${n}${i === more.length - 1 ? " or more" : ""} and get ${cat.offer.kind === "flat" ? inr(q) : q + "%"} off each`).join(", ") + ". Mix any designs.";
    }
  }

  $$(".swatch").forEach(b => b.addEventListener("click", () => {
    colour = b.dataset.colour;
    if ($$(".thumb.model, .thumb.worn").some(t => "real:" + t.dataset.src === view && t.dataset.colour !== colour)) view = "img"; // the model photo shows one colour only
    history.replaceState(null, "", "?c=" + colour);
    render();
  }));
  $$(".size").forEach(b => b.addEventListener("click", () => { size = b.dataset.size; err.hidden = true; render(); }));
  thumbs.forEach(t => t.addEventListener("click", () => {
    view = t.dataset.view || "real:" + t.dataset.src;
    if (t.dataset.colour && colourOf(p, t.dataset.colour)) { colour = t.dataset.colour; history.replaceState(null, "", "?c=" + colour); }
    if (t.classList.contains("model")) ph("model_photo_viewed", { product: p.slug });
    render();
  }));
  $$(".qty button").forEach(b => b.addEventListener("click", () => {
    qty = Math.max(1, Math.min(MAX_QTY, qty + Number(b.dataset.step))); render();
  }));

  const dlg = $("#sizes-dialog");
  $("#open-sizes").addEventListener("click", () => (dlg.showModal ? dlg.showModal() : dlg.setAttribute("open", "")));

  const fd = $("#finder-dialog");
  if (fd) {
    const chart = JSON.parse(fd.dataset.chart), order = Object.keys(chart);
    const form = $("#finder-form"), res = $("#finder-result"), ferr = $("#finder-error");
    let pick = null;
    const open = () => { form.hidden = false; res.hidden = true; ferr.hidden = true; fd.showModal ? fd.showModal() : fd.setAttribute("open", ""); ph("size_finder_opened", { product: p.slug }); };
    $("#open-finder").addEventListener("click", open);
    $$("[data-close]", fd).forEach(b => b.addEventListener("click", () => fd.close()));
    $("#finder-again").addEventListener("click", () => { form.hidden = false; res.hidden = true; });
    form.addEventListener("submit", e => {
      e.preventDefault();
      const h = Number(form.elements.height.value), w = Number(form.elements.weight.value);
      if (!w || w < 30 || w > 160) { ferr.textContent = "Please enter your weight in kg."; ferr.hidden = false; return; }
      // usual T-shirt size from weight, one up for tall builds
      const BANDS = [["S", 58], ["M", 67], ["L", 77], ["XL", 87], ["XXL", 98], ["3XL", 999]];
      const ALL = BANDS.map(b => b[0]);
      let i = BANDS.findIndex(b => w <= b[1]);
      if (h >= 72 && i < ALL.length - 1) i++;                       // 6'0" and up: longer body
      if (h <= 62 && w <= 62 && i > 0) i--;                          // 5'2" and under, light build
      const fitAdj = Number((form.elements.fit && form.elements.fit.value) || 0);
      i = Math.max(0, Math.min(ALL.length - 1, i + fitAdj));
      let s = ALL[i];
      if (!order.includes(s)) s = ALL.slice(0, i + 1).reverse().find(x => order.includes(x)) || order[order.length - 1];
      pick = s;
      const [chest, len] = chart[s];
      $("#finder-pick").textContent = s;
      $("#finder-why").textContent = `This ${s} measures ${chest} in around the chest and ${len} in long. ` +
        (fd.dataset.oversized === "1" ? (fitAdj ? "You picked a closer fit, so we went one size down from your usual. " : "It's cut roomy on purpose, so it should feel relaxed. ") : "") +
        "This is a guide from your height and weight. If you're between sizes, lay your favourite hoodie flat and compare with the size chart.";
      form.hidden = true; res.hidden = false;
      ph("size_finder_result", { product: p.slug, height_in: h, weight_kg: w, closer: !!fitAdj, size: s });
    });
    $("#finder-choose").addEventListener("click", () => {
      const b = $$(".size").find(x => x.dataset.size === pick);
      if (b) b.click();
      fd.close();
      ph("size_finder_chosen", { product: p.slug, size: pick });
    });
  }

  function addNow() {
    if (!size) { err.textContent = "Please choose a size."; err.hidden = false; return false; }
    addToBag({ slug: p.slug, colour, size, qty });
    trackEvent("add", { slug: p.slug, colour, size, qty });
    pixel("AddToCart", { content_ids: [p.slug + "-" + colour], content_type: "product", content_name: p.name, num_items: qty,
      value: offerPrice(unitPrice(p, size), offerPct(cat, 1)) * qty, currency: "INR" });
    ph("product_added_to_cart", { product: p.slug, name: p.name, colour, size, qty, category: p.category, vale: p.vale,
      value: offerPrice(unitPrice(p, size), offerPct(cat, 1)) * qty });
    // show the added panel with its animation, flash the button, bump the header bag
    const addBtn = $("#add"), cname = (colourOf(p, colour) || {}).name || "";
    $("#added-what").textContent = `${p.name} · ${cname} · ${size}${qty > 1 ? " × " + qty : ""}`;
    added.hidden = false; added.classList.remove("show"); void added.offsetWidth; added.classList.add("show");
    addBtn.classList.add("done"); addBtn.textContent = "✓ Added";
    clearTimeout(addBtn._t); addBtn._t = setTimeout(() => { addBtn.classList.remove("done"); addBtn.textContent = "Add to bag"; }, 1600);
    $$(".bag-link").forEach(a => { a.classList.remove("bump"); void a.offsetWidth; a.classList.add("bump"); });
    qty = 1; render();
    return true;
  }
  $("#add").addEventListener("click", addNow);

  // optional: save the bag against a mobile number, to buy it later on any phone
  // after Add to bag: ask once (optional) for a mobile number to save the bag. Skip closes it.
  const sheet = $("#save-sheet"), inp = $("#save-phone"), msg = $("#save-msg");
  if (sheet) {
    const ph10 = v => { const d = String(v || "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""); return /^[6-9]\d{9}$/.test(d) ? d : ""; };
    const known = () => { try { return localStorage.getItem("oonvale-phone") || ""; } catch (e) { return ""; } };
    const skipped = () => { try { return sessionStorage.getItem("oonvale-save-skip") === "1"; } catch (e) { return false; } };
    const items = () => readBag().map(i => ({ slug: i.slug, colour: i.colour, size: i.size, qty: i.qty }));
    const save = async phone => { const g = await geoSoon(); return fetch(API_URL, { method: "POST", body: JSON.stringify({ action: "savecart", phone, items: items(), visitor: visitorId(), source: (attribution() || {}).src || "", city: g.city, region: g.region, country: g.country }) }).then(r => r.json()); };
    const close = () => { sheet.hidden = true; document.body.classList.remove("sheet-open"); };
    const open = () => { msg.textContent = ""; inp.classList.remove("bad"); sheet.hidden = false; document.body.classList.add("sheet-open"); setTimeout(() => inp.focus(), 50); ph("save_bag_shown", { product: p.slug }); };
    $("#add").addEventListener("click", () => {
      if (!$("#add-error").hidden) return;            // no size chosen: nothing was added
      const k = known();
      if (k) { save(k).catch(() => {}); return; }        // already saved before: keep that bag up to date, no prompt
      if (!skipped()) open();
    });
    $("#save-skip").addEventListener("click", () => { try { sessionStorage.setItem("oonvale-save-skip", "1"); } catch (e) {} close(); ph("save_bag_skipped", { product: p.slug }); });
    sheet.addEventListener("click", e => { if (e.target === sheet) $("#save-skip").click(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !sheet.hidden) $("#save-skip").click(); });
    inp.addEventListener("input", () => { msg.textContent = ""; inp.classList.remove("bad"); });
    $("#save-form").addEventListener("submit", async e => {
      e.preventDefault();
      const phone = ph10(inp.value);
      if (!phone) { msg.textContent = "Enter a 10-digit mobile number, or tap Skip."; msg.className = "save-msg bad"; inp.classList.add("bad"); inp.focus(); return; }
      const btn = sheet.querySelector(".save-go"); btn.disabled = true; msg.textContent = "Saving…"; msg.className = "save-msg";
      try {
        const j = await save(phone);
        if (!j.ok) throw new Error(j.error || "Couldn't save. Try again.");
        try { localStorage.setItem("oonvale-phone", phone); } catch (e2) {}
        msg.textContent = "✓ Saved. Enter this number on the bag page anytime."; msg.className = "save-msg ok";
        ph("bag_saved", { product: p.slug, items: readBag().length });
        setTimeout(close, 1400);
      } catch (ex) { msg.textContent = ex.message; msg.className = "save-msg bad"; }
      btn.disabled = false;
    });
  }

  // delivery estimate: 5–8 working days (Mon–Sat) from today, as in the shipping policy
  const etaDate = $("#eta-date");
  if (etaDate) {
    const d = new Date(); let n = 0;
    while (n < 8) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) n++; }
    etaDate.textContent = ` (by ${d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })})`;
  }

  // phones: an Add to bag bar stays at the bottom once the main button scrolls away
  const sb = $("#sticky-buy"), mainAdd = $("#add");
  if (sb && mainAdd && "IntersectionObserver" in window) {
    const sbPrice = $("#sb-price");
    const sbAdd = $("#sb-add"), sbBag = $("#sb-bag");
    const paint = () => {
      const done = !added.hidden;                   // just added: the bar becomes "View bag"
      sbAdd.hidden = done; sbBag.hidden = !done;
      if (done) { sbPrice.textContent = "✓ " + ($("#added-what").textContent || "Added to your bag"); return; }
      const pr = $("#price .now") || $("#price"); sbPrice.textContent = pr ? pr.textContent.trim().split(/\s+/).filter(t => /₹/.test(t)).pop() || "" : "";
    };
    new MutationObserver(paint).observe(added, { attributes: true, attributeFilter: ["hidden"] });
    const io = new IntersectionObserver(([e]) => {
      const below = e.boundingClientRect.top > 0;   // only once the shopper has scrolled past it, not before reaching it
      sb.hidden = e.isIntersecting || below || matchMedia("(min-width: 761px)").matches;
      paint();
    });
    io.observe(mainAdd);
    $("#sb-add").addEventListener("click", () => {
      if (!size) { $(".size-row").scrollIntoView({ behavior: "smooth", block: "center" }); err.textContent = "Please choose a size."; err.hidden = false; return; }
      mainAdd.click(); paint();
      ph("sticky_add_clicked", { product: p.slug });
    });
  }

  render();
  initReviews(p);
}

/* ---------------- bag + checkout page ---------------- */
async function initBag() {
  const skl = skeletonBag();
  const cat = await catalog();
  if (skl) skl.remove();
  const list = $("#bag-items"), layout = $("#bag-layout"), empty = $("#bag-empty");
  const restore = $("#restore-bag");
  if (restore) restore.addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("#restore-msg"), d = String($("#restore-phone").value || "").replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(d)) { msg.textContent = "Enter a 10-digit mobile number."; msg.className = "save-msg bad"; return; }
    msg.textContent = "Looking…"; msg.className = "save-msg";
    try {
      const j = await fetch(`${API_URL}?action=loadcart&phone=${d}`).then(r => r.json());
      if (!j.ok) throw new Error(j.error || "No saved bag for this number.");
      j.items.forEach(i => addToBag(i));
      try { localStorage.setItem("oonvale-phone", d); } catch (e2) {}
      ph("bag_restored", { items: j.items.length });
      render();
    } catch (ex) { msg.textContent = ex.message; msg.className = "save-msg bad"; }
  });

  function render() {
    // drop anything no longer in the catalogue
    const bag = readBag().filter(i => colourOf(product(cat, i.slug), i.colour) && sizesOf(cat, product(cat, i.slug)).includes(i.size));
    if (!bag.length) { layout.hidden = true; empty.hidden = false; updateCount(); return; }
    layout.hidden = false; empty.hidden = true;
    let sub = 0, mrp = 0;
    const pieces = bag.reduce((a, i) => a + i.qty, 0), pct = offerPct(cat, pieces);
    list.innerHTML = "";
    bag.forEach((i, idx) => {
      const p = product(cat, i.slug), c = colourOf(p, i.colour), base = unitPrice(p, i.size), line = offerPrice(base, pct) * i.qty;
      const was = Math.max(mrpPrice(p, i.size), base) * i.qty;
      sub += line; mrp += was;
      const li = document.createElement("li");
      li.className = "bag-item";
      li.innerHTML = `
        <a href="/shop/${p.slug}/?c=${c.code}" class="bag-thumb"><img src="${c.img}" alt="" width="784" height="980"></a>
        <div class="bag-info">
          <a href="/shop/${p.slug}/?c=${c.code}" class="name"></a>
          <span class="meta"></span>
          <div class="qty small" aria-label="Quantity">
            <button type="button" data-d="-1" aria-label="Fewer">−</button><output>${i.qty}</output><button type="button" data-d="1" aria-label="More">+</button>
          </div>
        </div>
        <div class="bag-right"><span class="line">${was > line ? `<s class="was">${inr(was)}</s> ` : ""}${inr(line)}</span><button type="button" class="link remove">Remove</button></div>`;
      $(".name", li).textContent = p.name;
      $(".meta", li).textContent = `${p.vale && p.vale !== "01" ? styleName(cat, p) + " · " : ""}${c.name} · ${i.size}`;
      $$("[data-d]", li).forEach(b => b.addEventListener("click", () => {
        const items = readBag(); const it = items[idx];
        it.qty = Math.max(1, Math.min(MAX_QTY, it.qty + Number(b.dataset.d)));
        saveBag(items); render();
      }));
      $(".remove", li).addEventListener("click", () => { const items = readBag(); items.splice(idx, 1); saveBag(items); render(); });
      list.appendChild(li);
    });
    $("#sum-sub").textContent = inr(mrp);
    const off = code ? Math.min(code.amount, sub - 1) : 0;
    $("#sum-code-row").hidden = !off;
    if (off) { $("#sum-code-label").textContent = "Code " + code.code; $("#sum-code").textContent = "−" + inr(off); }
    $("#sum-total").textContent = inr(sub - off);
    const offRow = $("#sum-offer-row");
    if (offRow) {
      offRow.hidden = !(mrp > sub);
      if (mrp > sub) { $("#sum-offer-label").textContent = pct ? `Discount + ${cat.offer.name.toLowerCase()} (${offLabel(pct)}${OFFER_FLAT ? " each" : ""})` : "Discount"; $("#sum-offer").textContent = "−" + inr(mrp - sub); }
    }
    const nudge = $("#offer-nudge"), next = cat.offer && cat.offer.tiers.find(([n]) => n > pieces);
    if (nudge) {
      const np = next ? offerPct(cat, next[0]) : 0;
      nudge.hidden = !(pieces && next && np > pct);
      if (!nudge.hidden) nudge.textContent = `Add ${next[0] - pieces} more piece${next[0] - pieces > 1 ? "s" : ""} and get ${OFFER_FLAT ? inr(np) + " off every piece" : np + "% off everything"} in your bag.`;
    }
    saveBag(bag);
  }

  // ---- thank-you code (checked again by the server when the order is placed)
  let code = null;
  try { code = JSON.parse(sessionStorage.getItem("oonvale-code") || "null"); } catch (e) {}
  const codeBox = $("#code-box"), codeIn = $("#code-input"), codeMsg = $("#code-msg"), codeBtn = $("#code-apply");
  const showCode = (msg, bad) => { codeMsg.hidden = !msg; codeMsg.textContent = msg || ""; codeMsg.classList.toggle("bad", !!bad); };
  const setCode = c => { code = c; try { c ? sessionStorage.setItem("oonvale-code", JSON.stringify(c)) : sessionStorage.removeItem("oonvale-code"); } catch (e) {} render(); };
  function codeUi() {
    if (code) { codeBox.open = true; codeIn.value = code.code; codeIn.disabled = true; codeBtn.textContent = "Remove"; showCode(`₹${code.amount} off applied.`); }
    else { codeIn.disabled = false; codeBtn.textContent = "Apply"; }
  }
  codeBtn.addEventListener("click", async () => {
    if (code) { setCode(null); codeIn.value = ""; showCode(""); codeUi(); return; }
    const v = codeIn.value.trim();
    if (!v) { showCode("Enter your code.", true); return; }
    codeBtn.disabled = true; codeBtn.textContent = "Checking…";
    try {
      const j = await fetch(`${API_URL}?action=codecheck&code=${encodeURIComponent(v)}`).then(r => r.json());
      if (!j.ok || !j.code) { showCode(j.error || "That code didn't work.", true); ph("code_rejected", {}); }
      else { setCode({ code: j.code, amount: j.amount }); ph("code_applied", { amount: j.amount }); }
    } catch (e) { showCode("Couldn't check the code. Try again.", true); }
    codeBtn.disabled = false; codeUi();
  });
  codeIn.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); codeBtn.click(); } });
  codeUi();
  render();

  const form = $("#checkout"), err = $("#checkout-error"), btn = $("#place");
  // remember delivery details in this browser for next time
  try {
    const saved = JSON.parse(localStorage.getItem("oonvale-address") || "{}");
    Object.entries(saved).forEach(([k, v]) => { if (form.elements[k]) form.elements[k].value = v; });
  } catch { /* ignore */ }
  try { const sp = localStorage.getItem("oonvale-phone"); if (sp && form.elements.phone && !form.elements.phone.value) form.elements.phone.value = sp; } catch { /* ignore */ }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (pending) return; // the Pay button reopens the existing order
    err.hidden = true;
    const f = Object.fromEntries(new FormData(form).entries());
    const phone = (f.phone || "").replace(/[\s-]/g, "");
    const problems = [];
    if ((f.name || "").trim().length < 2) problems.push("your full name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((f.email || "").trim())) problems.push("a valid email");
    if (!/^(?:\+?91|0)?[6-9]\d{9}$/.test(phone)) problems.push("a 10-digit mobile number");
    if ((f.address1 || "").trim().length < 5) problems.push("your house and street");
    if ((f.city || "").trim().length < 2) problems.push("your city");
    if (!/^[1-9]\d{5}$/.test((f.pin || "").trim())) problems.push("a 6-digit pincode");
    if (!f.state) problems.push("your state");
    if (problems.length) { err.textContent = "Please add " + problems.join(", ") + "."; err.hidden = false; return; }
    // For now we deliver only inside Rajasthan (pincodes 30xxxx to 34xxxx). Keep in step with SHIP_ONLY in backend/Code.gs.
    if (f.state !== "Rajasthan" || !/^3[0-4]\d{4}$/.test(f.pin.trim())) {
      ph("checkout_blocked_outside_rajasthan", { state: f.state });
      err.textContent = "For now we deliver only within Rajasthan. Please use a Rajasthan address and pincode. All-India delivery is coming soon.";
      err.hidden = false; return;
    }

    const address = { name: f.name.trim(), email: f.email.trim(), phone, address1: f.address1.trim(), address2: (f.address2 || "").trim(),
                      city: f.city.trim(), state: f.state, pin: f.pin.trim() };
    try { localStorage.setItem("oonvale-address", JSON.stringify(address)); } catch { /* ignore */ }

    const bagNow = readBag();
    pixel("InitiateCheckout", { content_ids: bagNow.map(i => i.slug + "-" + i.colour), content_type: "product",
      num_items: bagNow.reduce((n, i) => n + i.qty, 0), currency: "INR" });
    ph("checkout_started", { products: bagNow.map(i => i.slug + "-" + i.colour), items: bagNow.reduce((n, i) => n + i.qty, 0) });
    btn.disabled = true; btn.textContent = "Placing order…";
    try {
      // text/plain body so the browser skips the CORS preflight
      const res = await fetch(API_URL, { method: "POST",
        body: JSON.stringify({ action: "order", items: readBag(), address, company: f.company || "", visitor: visitorId(), ...attrFields(), code: code ? code.code : "" }) });
      const json = await res.json();
      if (!json.ok) {
        if (code && /code/i.test(json.error || "")) { setCode(null); codeUi(); showCode(json.error, true); }
        throw new Error(json.error || "Something went wrong.");
      }
      if (!json.pay) { showPlaced(json.order, address.email, false); return; } // payment by link
      pending = { order: json.order, pay: json.pay, email: address.email, phone: address.phone, total: json.total,
                  ids: bagNow.map(i => i.slug + "-" + i.colour), pieces: bagNow.reduce((n, i) => n + i.qty, 0) };
      await openCheckout();
    } catch (ex) {
      showError(ex.message && ex.message !== "Failed to fetch" ? ex.message : "Couldn't place the order right now. Please try again in a moment.");
    }
  });

  // ---- Razorpay
  let pending = null;
  function showError(msg) { err.textContent = msg; err.hidden = false; btn.disabled = false; btn.textContent = pending ? `Pay ${inr(pending.pay.amount / 100)}` : "Place order and pay"; }

  function loadRazorpay() {
    if (window.Razorpay) return Promise.resolve();
    return new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = ok; s.onerror = () => fail(new Error("Couldn't load the payment window. Check your connection and try again."));
      document.head.appendChild(s);
    });
  }

  async function openCheckout() {
    btn.disabled = true; btn.textContent = "Opening payment…";
    await loadRazorpay();
    const { order, pay } = pending;
    const rzp = new window.Razorpay({
      key: pay.key, order_id: pay.order_id, amount: pay.amount, currency: pay.currency,
      name: "OONVALE", description: `Order ${order}`, image: location.origin + "/favicon.svg",
      prefill: pay.prefill, notes: { order }, theme: { color: "#1A1A1A" },
      handler: resp => confirmPayment(resp),
      modal: {
        confirm_close: true,
        ondismiss: () => showError(`Payment not completed. Your order ${order} is saved. Tap Pay to try again.`)
      }
    });
    rzp.on("payment.failed", r => showError(`Payment failed${r && r.error && r.error.description ? ": " + r.error.description : ""}. No money was taken. Tap Pay to try again.`));
    rzp.open();
  }

  async function confirmPayment(resp) {
    btn.disabled = true; btn.textContent = "Confirming payment…"; err.hidden = true;
    let json = null;
    for (let i = 0; i < 3 && !json; i++) {
      try {
        const res = await fetch(API_URL, { method: "POST", body: JSON.stringify({ action: "verify", order: pending.order, ...resp }) });
        json = await res.json();
      } catch { await new Promise(r => setTimeout(r, 1500)); }
    }
    // Purchase, with the order number as event id so Meta counts it once with the server copy (Conversions API)
    pixel("Purchase", { content_ids: pending.ids, content_type: "product", num_items: pending.pieces,
      value: Number(pending.total) || 0, currency: "INR" }, pending.order);
    ph("order_completed", { order: pending.order, revenue: Number(pending.total) || 0, items: pending.pieces,
      products: pending.ids, confirmed: !!(json && json.ok) });
    if (json && json.ok) { showPlaced(pending.order, pending.email, true, null, pending.phone); pending = null; return; }
    // paid but not confirmed yet: the backend re-checks Razorpay every 10 minutes
    showPlaced(pending.order, pending.email, true, json && json.error);
  }

  function showPlaced(order, email, paid, note, phone) {
    const ib = $("#placed-invoice");
    if (ib && paid && !note && phone) {
      ib.hidden = false;
      ib.onclick = () => downloadInvoice(order, phone, ib);
    }
    saveBag([]);
    layout.hidden = true;
    $("#placed-no").textContent = order;
    $("#placed-email").textContent = email;
    $("#placed-track").href = `/track/?order=${encodeURIComponent(order)}`;
    $("#placed-msg").textContent = paid
      ? (note || "Payment received. Your hoodie goes to print now and ships within 2–3 working days.")
      : "Watch for our payment link within 24 hours. Your hoodie goes to print as soon as payment is in.";
    $("#placed").hidden = false;
    $(".bag-page .title").hidden = true;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // after an unpaid attempt, the button reopens the same Razorpay order
  btn.addEventListener("click", e => {
    if (!pending) return;
    e.preventDefault(); err.hidden = true;
    openCheckout().catch(ex => showError(ex.message));
  });

  render();
}

/* ---------------- invoice ---------------- */
async function downloadInvoice(order, phone, btn) {
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = "Preparing invoice…";
  try {
    const j = await fetch(`${API_URL}?action=invoice&order=${encodeURIComponent(order)}&phone=${encodeURIComponent(phone)}`).then(r => r.json());
    if (!j.ok) throw new Error(j.error);
    const bytes = Uint8Array.from(atob(j.pdf), c => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url; a.download = j.filename || `OONVALE-invoice-${order}.pdf`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    btn.textContent = "Invoice downloaded";
    setTimeout(() => { btn.textContent = label; btn.disabled = false; }, 2500);
  } catch (ex) {
    btn.textContent = label; btn.disabled = false;
    alertLine(btn, ex.message && ex.message !== "Failed to fetch" ? ex.message : "Couldn't get the invoice right now. Please try again.");
  }
}
function alertLine(after, msg) {
  let p = after.parentElement.querySelector(".error.inv");
  if (!p) { p = document.createElement("p"); p.className = "error inv"; p.setAttribute("role", "alert"); after.parentElement.after(p); }
  p.textContent = msg;
}

/* ---------------- track page ---------------- */
function initTrack(form) {
  const err = $("#track-error"), out = $("#track-result"), btn = $("button", form);
  const q = new URLSearchParams(location.search).get("order");
  if (q) form.elements.order.value = q;
  form.addEventListener("submit", async e => {
    e.preventDefault();
    err.hidden = true; out.hidden = true;
    const order = form.elements.order.value.trim().toUpperCase();
    const phone = form.elements.phone.value.replace(/\D/g, "");
    if (!/^O[A-Z]\d{4,8}$/.test(order) || phone.length < 10) {
      err.textContent = "Enter your order number (like OV1001) and your 10-digit mobile number."; err.hidden = false; return;
    }
    btn.disabled = true; btn.textContent = "Checking…";
    out.innerHTML = `<div class="sk-card" aria-hidden="true"><span class="sk sk-line w40"></span><span class="sk sk-line big w70"></span><span class="sk sk-line w90"></span><span class="sk sk-line w60"></span></div>`; out.hidden = false;
    try {
      const res = await fetch(`${API_URL}?action=track&order=${encodeURIComponent(order)}&phone=${encodeURIComponent(phone)}`);
      const j = await res.json();
      if (!j.ok) throw new Error(j.error);
      out.innerHTML = `<p class="no"></p><h2 class="status"></h2><p class="items"></p>`;
      $(".no", out).textContent = `Order ${j.order} · ${inr(j.total)}`;
      $(".status", out).textContent = j.status;
      $(".items", out).textContent = j.items;
      if (j.awb) {
        const p = document.createElement("p");
        p.textContent = `${j.courier ? j.courier + " · " : ""}AWB ${j.awb} · `;
        if (/^https:\/\//.test(j.tracking)) {
          const a = document.createElement("a"); a.href = j.tracking; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = "Track with courier";
          p.appendChild(a);
        }
        out.appendChild(p);
      }
      if (j.invoice) {
        const p = document.createElement("p"); p.className = "inv-row";
        const b = document.createElement("button"); b.type = "button"; b.className = "cta ghost"; b.textContent = "Download invoice";
        b.addEventListener("click", () => downloadInvoice(j.order, phone, b));
        p.appendChild(b); out.appendChild(p);
      }
      if (j.rate && j.rate.length) {
        const rate = document.createElement("div"); rate.className = "rate-links";
        const t = document.createElement("p"); t.className = "rate-links-t"; t.textContent = "Liked it? Rate what you bought:"; rate.appendChild(t);
        j.rate.forEach(x => {
          const a = document.createElement("a"); a.className = "cta ghost";
          a.href = `/shop/${encodeURIComponent(x.slug)}/?rate=1&order=${encodeURIComponent(j.order)}#reviews`;
          a.textContent = "★ Rate the " + x.name; rate.appendChild(a);
        });
        out.appendChild(rate);
      }
      const help = document.createElement("p");
      help.innerHTML = `Problem with your order? <a href="/claim/?order=${encodeURIComponent(j.order)}">Report it here</a>.`;
      out.appendChild(help);
      out.hidden = false;
    } catch (ex) {
      out.hidden = true; out.innerHTML = "";
      err.textContent = ex.message && ex.message !== "Failed to fetch" ? ex.message : "Couldn't check right now. Please try again.";
      err.hidden = false;
    } finally { btn.disabled = false; btn.textContent = "Check status"; }
  });
}

/* ---------------- claim page ---------------- */
const NOT_COVERED = {
  size: "We can't take returns for size, because each hoodie is printed to order. If the size on the label is different from the size on your order, choose \"Wrong item\" instead.",
  colour_screen: "Colours can look slightly different on screens, so this isn't covered. If you got a completely different colour from the one you ordered, choose \"Wrong item\" instead.",
  changed_mind: "We can't take returns for a change of mind, because each hoodie is printed just for you."
};
function initClaim(find) {
  const form = $("#claim-form"), ferr = $("#claim-find-error"), err = $("#claim-error");
  const more = $("#claim-more"), nc = $("#claim-not-covered"), fbtn = $("button", find), sbtn = $("#claim-submit");
  let who = null;
  const q = new URLSearchParams(location.search).get("order");
  if (q) find.elements.order.value = q;

  find.addEventListener("submit", async e => {
    e.preventDefault(); ferr.hidden = true;
    const order = find.elements.order.value.trim().toUpperCase();
    const phone = find.elements.phone.value.replace(/\D/g, "");
    if (!/^O[A-Z]\d{4,8}$/.test(order) || phone.length < 10) {
      ferr.textContent = "Enter your order number (like OV1001) and your 10-digit mobile number."; ferr.hidden = false; return;
    }
    fbtn.disabled = true; fbtn.textContent = "Checking…";
    try {
      const j = await fetch(`${API_URL}?action=claimcheck&order=${encodeURIComponent(order)}&phone=${encodeURIComponent(phone)}`).then(r => r.json());
      if (!j.ok) throw new Error(j.error);
      who = { order: j.order, phone };
      $(".claim-order .no", form).textContent = `Order ${j.order}`;
      $(".claim-order .items", form).textContent = j.items;
      $(".claim-order .until", form).textContent = `You can report a problem until ${j.until}.`;
      find.hidden = true; form.hidden = false;
      form.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (ex) {
      ferr.textContent = ex.message && ex.message !== "Failed to fetch" ? ex.message : "Couldn't check right now. Please try again.";
      ferr.hidden = false;
    } finally { fbtn.disabled = false; fbtn.textContent = "Continue"; }
  });

  form.addEventListener("change", e => {
    if (e.target.name !== "reason") return;
    const v = e.target.value, blocked = NOT_COVERED[v];
    nc.textContent = blocked ? blocked + " Need help with sizing for your next order? Email us." : "";
    nc.hidden = !blocked; more.hidden = !!blocked;
    $("#received-wrap").hidden = v !== "wrong_item";
  });

  form.addEventListener("submit", async e => {
    e.preventDefault(); err.hidden = true;
    const f = form.elements, reason = (form.querySelector("[name=reason]:checked") || {}).value;
    const wants = (form.querySelector("[name=wants]:checked") || {}).value;
    const problems = [];
    if (!reason || NOT_COVERED[reason]) problems.push("what went wrong");
    if (reason === "wrong_item" && f.received.value.trim().length < 3) problems.push("what you received instead");
    if (f.details.value.trim().length < 30) problems.push("a short description of the problem (at least a sentence or two)");
    if (!/^https:\/\/\S{8,}$/.test(f.video.value.trim())) problems.push("your unboxing video link (starting with https://)");
    if (!/^https:\/\/\S{8,}$/.test(f.photos.value.trim())) problems.push("your photos link (starting with https://)");
    if (!wants) problems.push("a replacement or a refund");
    if (!(f.sealed.checked && f.unworn.checked && f.packaging.checked)) problems.push("all three confirmations");
    if (problems.length) { err.textContent = "Please add " + problems.join(", ") + "."; err.hidden = false; return; }
    sbtn.disabled = true; sbtn.textContent = "Submitting…";
    try {
      const j = await fetch(API_URL, { method: "POST", body: JSON.stringify({
        action: "claim", order: who.order, phone: who.phone, reason, wants,
        received: f.received.value.trim(), details: f.details.value.trim(), video: f.video.value.trim(), photos: f.photos.value.trim(),
        sealed: f.sealed.checked, unworn: f.unworn.checked, packaging: f.packaging.checked, company: f.company.value
      }) }).then(r => r.json());
      if (!j.ok) throw new Error(j.error);
      form.hidden = true;
      $("#claim-no").textContent = j.claim;
      $("#claim-done").hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (ex) {
      err.textContent = ex.message && ex.message !== "Failed to fetch" ? ex.message : "Couldn't submit right now. Please try again.";
      err.hidden = false;
    } finally { sbtn.disabled = false; sbtn.textContent = "Submit claim"; }
  });
}

/* ---------------- contact page ---------------- */
function initContact(form) {
  const err = $("#contact-error"), btn = $("button[type=submit]", form);
  form.elements.topic.addEventListener("change", () => { $("#contact-claim").hidden = form.elements.topic.value !== "Damaged or wrong item"; });
  form.addEventListener("submit", async e => {
    e.preventDefault(); err.hidden = true;
    const f = form.elements, problems = [];
    if (f.name.value.trim().length < 2) problems.push("your name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim())) problems.push("a valid email");
    if (f.order.value.trim() && !/^O[A-Z]\d{4,8}$/i.test(f.order.value.trim())) problems.push("an order number like OV1001 (or leave it empty)");
    if (f.message.value.trim().length < 10) problems.push("a message");
    if (problems.length) { err.textContent = "Please add " + problems.join(", ") + "."; err.hidden = false; return; }
    btn.disabled = true; btn.textContent = "Sending…";
    try {
      const j = await fetch(API_URL, { method: "POST", body: JSON.stringify({ action: "query",
        name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), order: f.order.value.trim(),
        topic: f.topic.value, message: f.message.value.trim(), company: f.company.value }) }).then(r => r.json());
      if (!j.ok) throw new Error(j.error);
      form.hidden = true; $("#contact-no").textContent = j.query; $("#contact-done").hidden = false;
    } catch (ex) {
      err.textContent = ex.message && ex.message !== "Failed to fetch" ? ex.message : "Couldn't send right now. Please email us instead.";
      err.hidden = false;
    } finally { btn.disabled = false; btn.textContent = "Send message"; }
  });
}


/* ---------------- shop filters: Type, Price, Feature, Sort ---------------- */
const PRICE_BANDS = [["u1000", "Under ₹1,000", 0, 999], ["1000", "₹1,000 – ₹1,199", 1000, 1199],
  ["1200", "₹1,200 – ₹1,399", 1200, 1399], ["1400", "₹1,400 and above", 1400, 1e9]];
const FEATURE_LABELS = { chest: "Small chest print", front: "Big front print", back: "Back print", aop: "All-over print",
  heavy: "Heavyweight 400 GSM", oversized: "Oversized fit", zip: "Zip-up" };
const SORTS = [["", "Recommended"], ["new", "Newest"], ["price-asc", "Price: low to high"], ["price-desc", "Price: high to low"]];

function initFilters(bar) {
  // every product once, in page order (the shop page shows each product in one category section)
  const seen = new Set(), cards = [];
  $$(".card[data-slug]").forEach(li => { if (!seen.has(li.dataset.slug)) { seen.add(li.dataset.slug); cards.push(li); } });
  if (!cards.length) return;
  const info = cards.map((li, i) => ({ li, i, slug: li.dataset.slug, type: li.dataset.type, price: Number(li.dataset.cost),
    feats: (li.dataset.feat || "").split(",").filter(Boolean) }));
  const types = [...new Set(info.map(x => x.type))];
  const feats = Object.keys(FEATURE_LABELS).filter(k => info.some(x => x.feats.includes(k)));
  const bands = PRICE_BANDS.filter(([, , lo, hi]) => info.some(x => x.price >= lo && x.price <= hi));

  const q = new URLSearchParams(location.search);
  const state = { type: new Set((q.get("type") || "").split(",").filter(t => types.includes(t))),
    price: new Set((q.get("price") || "").split(",").filter(k => bands.some(b => b[0] === k))),
    feat: new Set((q.get("feat") || "").split(",").filter(k => feats.includes(k))),
    sort: SORTS.some(s => s[0] === q.get("sort")) ? q.get("sort") : "" };

  const results = $("#results"), resultsGrid = results && $(".grid", results);
  const page = location.pathname.replace(/^\/shop\/?/, "").replace(/\/$/, "") || "all";   // "all" or a category slug
  const snapshot = () => ({ page, type: [...state.type], price: [...state.price], feature: [...state.feat], sort: state.sort });
  const sections = $$("section.cat"), pageGrid = !results ? $("main .grid, .grid") : null;
  const noRes = results ? $(".no-results", results) : $(".no-results");

  const group = (key, label, options) => {
    const d = document.createElement("details");
    d.className = "flt"; d.dataset.key = key;
    d.innerHTML = `<summary><span class="flt-name">${label}</span><span class="flt-count"></span></summary><div class="flt-panel" role="group" aria-label="${label}"></div>`;
    const panel = $(".flt-panel", d);
    options.forEach(([val, text]) => {
      const l = document.createElement("label");
      l.className = "flt-opt";
      l.innerHTML = `<input type="checkbox"> <span></span>`;
      $("span", l).textContent = text;
      const box = $("input", l); box.value = val; box.checked = state[key].has(val);
      box.addEventListener("change", () => {
        box.checked ? state[key].add(val) : state[key].delete(val);
        apply({ event: "shop_filter_changed", filter: key, value: val, label: text, selected: box.checked });
      });
      panel.appendChild(l);
    });
    return d;
  };
  const sort = document.createElement("label");
  sort.className = "flt-sort";
  sort.innerHTML = `<span class="visually-hidden">Sort</span><select aria-label="Sort products"></select>`;
  const sel = $("select", sort);
  SORTS.forEach(([v, t]) => { const o = document.createElement("option"); o.value = v; o.textContent = t; if (v === state.sort) o.selected = true; sel.appendChild(o); });
  sel.addEventListener("change", () => { state.sort = sel.value; apply({ event: "shop_sort_changed", value: sel.value || "recommended" }); });
  const clear = document.createElement("button");
  clear.type = "button"; clear.className = "link flt-clear"; clear.textContent = "Clear all";
  const count = document.createElement("span");
  count.className = "flt-total"; count.setAttribute("aria-live", "polite");

  const groups = [];
  if (types.length > 1) groups.push(group("type", "Type", types.map(t => [t, t])));
  if (bands.length > 1) groups.push(group("price", "Price", bands.map(([k, l]) => [k, l])));
  if (feats.length > 1) groups.push(group("feat", "Feature", feats.map(k => [k, FEATURE_LABELS[k]])));
  bar.replaceChildren(...groups, sort, clear, count);
  // one panel open at a time; close on outside click or Escape
  groups.forEach(g => g.addEventListener("toggle", () => {
    if (!g.open) return;
    groups.forEach(o => { if (o !== g) o.open = false; });
    ph("shop_filter_opened", { ...snapshot(), filter: g.dataset.key });
  }));
  document.addEventListener("click", e => { if (!bar.contains(e.target)) groups.forEach(g => { g.open = false; }); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") groups.forEach(g => { g.open = false; }); });
  const clearAll = where => { const before = snapshot();
    state.type.clear(); state.price.clear(); state.feat.clear(); state.sort = "";
    $$("input", bar).forEach(b => { b.checked = false; }); sel.value = "";
    apply({ event: "shop_filters_cleared", from: where, cleared: before }); };
  clear.addEventListener("click", () => clearAll("filter_bar"));
  $$("[data-clear]").forEach(b => b.addEventListener("click", () => clearAll("no_results")));
  $$(".chips a").forEach(a => a.addEventListener("click", () =>
    ph("shop_category_clicked", { ...snapshot(), category: (a.getAttribute("href") || "").replace(/^\/shop\/?/, "").replace(/\/$/, "") || "all" })));
  // which product people open after filtering (clicks on cards while a filter or sort is on)
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest(".card a"); if (!a) return;
    const s0 = snapshot(); if (!(s0.type.length || s0.price.length || s0.feature.length || s0.sort)) return;
    const li = a.closest(".card"), shown = $$(results && !results.hidden ? "#results .card" : ".grid .card:not([hidden])");
    ph("shop_filtered_product_clicked", { ...s0, product: li.dataset.slug, product_type: li.dataset.type,
      product_price: Number(li.dataset.cost), position: shown.indexOf(li) + 1, results: shown.length });
  });

  function apply(change) {
    const match = x => (!state.type.size || state.type.has(x.type)) &&
      (!state.price.size || [...state.price].some(k => { const b = PRICE_BANDS.find(z => z[0] === k); return x.price >= b[2] && x.price <= b[3]; })) &&
      (!state.feat.size || [...state.feat].every(k => x.feats.includes(k)));
    let list = info.filter(match);
    if (state.sort === "price-asc") list.sort((a, b) => a.price - b.price || a.i - b.i);
    else if (state.sort === "price-desc") list.sort((a, b) => b.price - a.price || a.i - b.i);
    const active = state.type.size || state.price.size || state.feat.size || state.sort;
    if (results) {                                 // shop page: one grid of results instead of the category sections
      results.hidden = !active; sections.forEach(sec => { sec.hidden = !!active; });
      if (active) { resultsGrid.replaceChildren(...list.map(x => x.li.cloneNode(true))); paintRatings(resultsGrid); }
    } else if (pageGrid) {                         // category page: filter and order the one grid in place
      info.forEach(x => { x.li.hidden = !list.includes(x); });
      (state.sort ? list : info).forEach(x => pageGrid.appendChild(x.li));
    }
    if (noRes) noRes.hidden = !active || list.length > 0;
    count.textContent = active ? `${list.length} piece${list.length === 1 ? "" : "s"}` : "";
    clear.hidden = !active;
    groups.forEach(g => { const n = state[g.dataset.key].size; $(".flt-count", g).textContent = n ? ` · ${n}` : ""; g.classList.toggle("on", !!n); });
    const u = new URL(location.href);
    [["type", state.type], ["price", state.price], ["feat", state.feat]].forEach(([k, v]) => { v.size ? u.searchParams.set(k, [...v].join(",")) : u.searchParams.delete(k); });
    state.sort ? u.searchParams.set("sort", state.sort) : u.searchParams.delete("sort");
    history.replaceState(null, "", u);
    if (change) {
      const { event, ...rest } = change, base = { ...snapshot(), results: list.length, active: !!active };
      ph(event, { ...base, ...rest });
      if (active && !list.length) ph("shop_filter_no_results", base);
    } else if (active) {
      ph("shop_filter_landed", { ...snapshot(), results: list.length });   // opened a link that already has filters
    }
  }
  apply(false);
}

/* ---------------- ratings: stars on every product card, reviews + rating form on the product page ---------------- */
let RATINGS = null;
const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const starsHtml = r => `<span class="stars" style="--r:${Number(r) || 0}" aria-hidden="true">★★★★★</span>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
async function loadRatings(fresh) {
  const KEY = "oonvale-ratings";
  // show the last ratings this browser saw straight away, then always fetch the latest and repaint
  if (!fresh) try {
    const c = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (c && c.r) { RATINGS = c.r; paintRatings(); }
  } catch (e) {}
  try {
    const j = await fetch(`${API_URL}?action=ratings`).then(r => r.json());
    if (!j.ok) return RATINGS;
    RATINGS = j.ratings || {};
    try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), r: RATINGS })); } catch (e) {}
    paintRatings();
  } catch (e) {}
  return RATINGS;
}
/** Adds "★★★★☆ 4.3 (12)" to each product card that has ratings. Cards without ratings stay as they are. */
function paintRatings(root = document) {
  if (!RATINGS) return;
  $$(".card", root).forEach(li => {
    const a = $("a[href^='/shop/']", li), slug = li.dataset.slug || (a && (a.getAttribute("href").match(/^\/shop\/([a-z0-9-]+)\/?$/) || [])[1]);
    const r = slug && RATINGS[slug], meta = $(".card-meta", li);
    const old = $(".rating", li); if (old) old.remove();
    if (!r || !r[1] || !meta) return;
    const s = document.createElement("span");
    s.className = "rating";
    s.setAttribute("aria-label", `Rated ${r[0]} out of 5 by ${plural(r[1], "buyer")}`);
    s.innerHTML = `${starsHtml(r[0])}<span class="rating-n">${r[0].toFixed(1)}</span><span class="rating-c">(${r[1]})</span>`;
    meta.insertBefore(s, $(".row", meta));
  });
}

function initReviews(p) {
  const box = $("#reviews-body"), top = $("#pdp-rating"), dlg = $("#rate-dialog");
  if (!box || !dlg) return;
  const WORDS = ["", "Poor", "Not great", "Okay", "Good", "Love it"];
  async function loadList() {
    if (top.hidden) { top.innerHTML = `<span class="sk sk-line w-stars" aria-hidden="true"></span>`; top.hidden = false; top.dataset.sk = "1"; }
    const unSk = () => { if (top.dataset.sk) { delete top.dataset.sk; if (!top.querySelector(".stars")) { top.hidden = true; top.innerHTML = ""; } } };
    setTimeout(unSk, 9000);
    try {
      const j = await fetch(`${API_URL}?action=reviews&product=${encodeURIComponent(p.slug)}`).then(r => r.json());
      if (!j.ok || !j.count) { unSk(); return; }
      delete top.dataset.sk;
      $("#reviews").hidden = false;   // the section stays hidden until the first live review
      top.innerHTML = `${starsHtml(j.average)}<span>${j.average.toFixed(1)}</span><span class="muted">· ${plural(j.count, "rating")}</span>`;
      top.setAttribute("aria-label", `Rated ${j.average} out of 5 by ${plural(j.count, "buyer")}. See reviews`);
      top.hidden = false;
      const bars = [5, 4, 3, 2, 1].map(n => {
        const c = j.counts[n - 1], w = j.count ? Math.round(c / j.count * 100) : 0;
        return `<li><span>${n} ★</span><span class="bar"><i style="width:${w}%"></i></span><span class="muted">${c}</span></li>`;
      }).join("");
      const list = j.reviews.map((v, i) => `<li class="review"${i >= 2 ? " hidden" : ""}>
          <div class="review-top">${starsHtml(v.stars)}<b>${esc(v.name)}</b>${v.verified === false ? `<span class="verified in-person">Reviewed in person</span>` : `<span class="verified">✓ Verified buyer</span>`}</div>
          ${v.text ? `<p>${esc(v.text).replace(/\n/g, "<br>")}</p>` : ""}
          ${v.photos && v.photos.length ? `<div class="review-photos">${v.photos.map(([sm, big], i) => `<button type="button" class="review-photo" data-big="${esc(big)}" aria-label="Photo ${i + 1} from ${esc(v.name)}"><img src="${esc(sm)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join("")}</div>` : ""}
          <p class="review-meta">${[v.colour, v.size ? "Size " + v.size : "", v.time ? new Date(v.time).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""].filter(Boolean).map(esc).join(" · ")}</p>
        </li>`).join("");
      box.innerHTML = `<div class="reviews-summary">
          <div class="big"><span class="avg">${j.average.toFixed(1)}</span>${starsHtml(j.average)}<span class="muted">${plural(j.count, "rating")}</span></div>
          <ul class="bars">${bars}</ul>
        </div>
        <ul class="review-list">${list}</ul>
        ${j.reviews.length > 2 ? `<button type="button" class="cta ghost see-more-reviews" id="see-more-reviews">See more reviews (${j.reviews.length - 2})</button>` : ""}`;
      const more = $("#see-more-reviews");
      if (more) more.addEventListener("click", () => { $$(".review-list .review[hidden]", box).forEach(li => li.hidden = false); more.remove(); ph("reviews_see_more", { product: p.slug }); });
    } catch (e) {}
  }

  const viewer = $("#photo-view");
  box.addEventListener("click", e => {
    const b = e.target.closest(".review-photo"); if (!b || !viewer) return;
    const img = $("#photo-view-img"); img.src = b.dataset.big; img.referrerPolicy = "no-referrer";
    viewer.showModal ? viewer.showModal() : viewer.setAttribute("open", "");
    ph("review_photo_opened", { product: p.slug });
  });
  if (viewer) viewer.addEventListener("click", e => { if (e.target === viewer) viewer.close(); });

  const check = $("#rate-check"), form = $("#rate-form"), done = $("#rate-done");
  const checkErr = $("#rate-check-error"), err = $("#rate-error");
  let stars = 0, verified = null, photos = [], preStars = 0;   // photos: [{data: base64 JPEG, url: preview}]
  const photoRow = $("#photo-row"), photoAdd = $("#photo-add"), photoInput = $("#photo-input");
  function paintPhotos() {
    $$(".photo-thumb", photoRow).forEach(x => x.remove());
    photos.forEach((ph0, i) => {
      const d = document.createElement("div"); d.className = "photo-thumb";
      d.innerHTML = `<img src="${ph0.url}" alt="Your photo ${i + 1}"><button type="button" aria-label="Remove photo ${i + 1}">×</button>`;
      $("button", d).addEventListener("click", () => { URL.revokeObjectURL(ph0.url); photos.splice(i, 1); paintPhotos(); });
      photoRow.insertBefore(d, photoAdd);
    });
    if (photoAdd) photoAdd.hidden = photos.length >= 3;
  }
  // shrink to at most 1280 px on the long side, as JPEG, so uploads stay small on mobile data
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.82));
      const data = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.readAsDataURL(blob); });
      return { data, url: URL.createObjectURL(blob) };
    } finally { URL.revokeObjectURL(url); }
  }
  if (photoInput) photoInput.addEventListener("change", async () => {
    err.hidden = true;
    const files = [...photoInput.files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
    photoInput.value = "";
    for (const f of files) {
      if (photos.length >= 3) { err.textContent = "You can add up to 3 photos."; err.hidden = false; break; }
      try { photos.push(await shrink(f)); }
      catch (e) { err.textContent = "That photo couldn't be read. Try a JPEG or PNG photo."; err.hidden = false; }
    }
    paintPhotos();
  });
  const paintStars = () => {
    $$("[data-star]", form).forEach(b => {
      const n = Number(b.dataset.star);
      b.classList.toggle("on", n <= stars); b.setAttribute("aria-checked", String(n === stars));
    });
    $("#star-word").textContent = WORDS[stars] || "";
  };
  function open(prefill) {
    check.hidden = false; form.hidden = true; done.hidden = true; checkErr.hidden = true; err.hidden = true;
    stars = 0; verified = null; form.reset(); paintStars();
    photos.forEach(x => URL.revokeObjectURL(x.url)); photos = []; paintPhotos();
    if (prefill) check.elements.order.value = prefill;
    dlg.showModal ? dlg.showModal() : dlg.setAttribute("open", "");
    ph("review_started", { product: p.slug, name: p.name });
  }
  const close = () => (dlg.close ? dlg.close() : dlg.removeAttribute("open"));
  $("#rate-open").addEventListener("click", () => open());
  $$("[data-close]", dlg).forEach(b => b.addEventListener("click", close));
  $$("[data-star]", form).forEach(b => {
    b.addEventListener("click", () => { stars = Number(b.dataset.star); err.hidden = true; paintStars(); });
    b.addEventListener("keydown", e => {
      const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
      if (!d) return; e.preventDefault();
      stars = Math.max(1, Math.min(5, (stars || 0) + d)); paintStars(); $(`[data-star="${stars}"]`, form).focus();
    });
  });

  check.addEventListener("submit", async e => {
    e.preventDefault(); checkErr.hidden = true;
    const order = check.elements.order.value.trim().toUpperCase(), phone = check.elements.phone.value.replace(/\D/g, "");
    if (!/^O[A-Z]\d{4,8}$/.test(order) || phone.length < 10) {
      checkErr.textContent = "Enter your order number (like OV1001) and your 10-digit mobile number."; checkErr.hidden = false; return;
    }
    const btn = $("button[type=submit]", check); btn.disabled = true; btn.textContent = "Checking…";
    try {
      const j = await fetch(`${API_URL}?action=reviewcheck&order=${encodeURIComponent(order)}&phone=${encodeURIComponent(phone)}&product=${encodeURIComponent(p.slug)}`).then(r => r.json());
      if (!j.ok) throw new Error(j.error);
      verified = { order, phone };
      $("#rate-hi").textContent = `Hi${j.name ? " " + j.name : ""}! How do you like your ${p.name}?`;
      if (j.name) form.elements.name.value = j.name;
      check.hidden = true; form.hidden = false;
      if (preStars && !stars) { stars = preStars; paintStars(); }
      $("[data-star]", form).focus();
    } catch (ex) {
      checkErr.textContent = ex.message && ex.message !== "Failed to fetch" ? ex.message : "Couldn't check right now. Please try again.";
      checkErr.hidden = false;
    } finally { btn.disabled = false; btn.textContent = "Continue"; }
  });

  form.addEventListener("submit", async e => {
    e.preventDefault(); err.hidden = true;
    if (!stars) { err.textContent = "Tap the stars to give a rating."; err.hidden = false; return; }
    const btn = $("button[type=submit]", form); btn.disabled = true; btn.textContent = photos.length ? "Uploading photos…" : "Posting…";
    try {
      const j = await fetch(API_URL, { method: "POST", body: JSON.stringify({ action: "review", order: verified.order, phone: verified.phone,
        product: p.slug, stars, text: form.elements.text.value, name: form.elements.name.value, company: form.elements.company.value,
        photos: photos.map(x => x.data) }) }).then(r => r.json());
      if (!j.ok) throw new Error(j.error);
      ph("review_submitted", { product: p.slug, name: p.name, stars, has_text: !!form.elements.text.value.trim(), photos: photos.length });
      $(".rate-thanks", done).textContent = photos.length ? "Thank you! Your rating is live. Your photos will show after a quick check." : "Thank you! Your rating is live.";
      form.hidden = true; done.hidden = false;
      try { sessionStorage.removeItem("oonvale-ratings"); } catch (e2) {}
      loadList();
    } catch (ex) {
      err.textContent = ex.message && ex.message !== "Failed to fetch" ? ex.message : "Couldn't post right now. Please try again.";
      err.hidden = false;
    } finally { btn.disabled = false; btn.textContent = "Post rating"; }
  });

  loadList();
  const q = new URLSearchParams(location.search);
  if (q.get("rate") === "1") $("#reviews").hidden = false;
  if (q.get("rate") === "1") open((q.get("order") || "").toUpperCase());
  const pre = Number(q.get("stars")); if (pre >= 1 && pre <= 5) preStars = pre;
}

/* ---------------- boot ---------------- */
attribution();          // remember where this visit came from, on every page
updateCount();
initOffer();
const pdp = $(".pdp[data-product]");
if (pdp) initProduct(pdp);
if ($("#bag-items")) initBag();
const trackForm = $("#track-form");
if (trackForm) initTrack(trackForm);
const claimFind = $("#claim-find");
if (claimFind) initClaim(claimFind);
const contactForm = $("#contact-form");
if (contactForm) initContact(contactForm);
const filtersBar = $("#filters");
if (filtersBar) initFilters(filtersBar);
if ($(".card .card-meta")) loadRatings();

// Micro-interactions: scroll reveal, bag jiggle, qty pop, photo swap fade
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const targets = document.querySelectorAll(".card, .section-head, .cat-head, .waitlist, .reviews, .facts, .trust, .cat-more, .shop-cta");
  if ("IntersectionObserver" in window && targets.length) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add("mi-in"); io.unobserve(e.target); }
    }), { rootMargin: "0px 0px -8% 0px" });
    const vh = innerHeight;
    targets.forEach(el => {
      if (el.getBoundingClientRect().top < vh * 0.92) return;   // already on screen: leave it as is
      const sibs = el.parentElement ? [...el.parentElement.children] : [];
      el.style.setProperty("--mi-d", (Math.min(sibs.indexOf(el) % 4, 3) * 0.07) + "s");
      el.classList.add("mi-reveal"); io.observe(el);
    });
  }
  // bag icon jiggles when the count goes up
  document.querySelectorAll(".bag-link").forEach(link => {
    const c = link.querySelector("[data-bag-count]"); if (!c) return;
    let last = +c.textContent || 0;
    new MutationObserver(() => {
      const n = +c.textContent || 0;
      if (n > last) { link.classList.remove("mi-jiggle"); void link.offsetWidth; link.classList.add("mi-jiggle"); }
      last = n;
    }).observe(c, { childList: true, characterData: true, subtree: true });
  });
  // quantity number pops when it changes
  const q = document.getElementById("qty");
  if (q) new MutationObserver(() => { q.classList.remove("mi-tick"); void q.offsetWidth; q.classList.add("mi-tick"); }).observe(q, { childList: true, characterData: true, subtree: true });
  // main product photo fades in when it changes
  const main = document.getElementById("main-img");
  if (main) new MutationObserver(() => { main.classList.remove("mi-swap"); void main.offsetWidth; main.classList.add("mi-swap"); }).observe(main, { attributes: true, attributeFilter: ["src"] });
})();


/* ---------------- skeletons: shimmer placeholders while things load ---------------- */
function skeletonBag() {
  const layout = document.getElementById("bag-layout");
  if (!layout) return null;
  const d = document.createElement("div");
  d.className = "sk-bag"; d.setAttribute("aria-hidden", "true");
  d.innerHTML = [0, 1].map(() => `<div class="sk-row"><span class="sk sk-img"></span><div class="sk-col"><span class="sk sk-line w60"></span><span class="sk sk-line w40"></span><span class="sk sk-line w25"></span></div></div>`).join("");
  layout.parentNode.insertBefore(d, layout);
  return d;
}
(() => {
  const SEL = ".card-img img, .main-img img, .thumb img, .slide-img img, .ed-hero-img img, .bag-item img, .review-photo img, .rate-photos img";
  const mark = img => {
    if (img.dataset.skDone) return;
    img.dataset.skDone = "1";
    if (img.complete && img.naturalWidth) return;          // already loaded: nothing to show
    const box = img.closest(".card-img, .main-img, .thumb, .slide-img, .ed-hero, .bag-item, .review-photo") || img.parentElement;
    box.classList.add("sk-wait"); img.classList.add("sk-img-hide");
    const done = () => { img.classList.remove("sk-img-hide"); box.classList.remove("sk-wait"); };
    img.addEventListener("load", done, { once: true });
    img.addEventListener("error", done, { once: true });
  };
  const scan = root => root.querySelectorAll && root.querySelectorAll(SEL).forEach(mark);
  scan(document);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches && n.matches(SEL)) mark(n); scan(n); } })))
    .observe(document.body, { childList: true, subtree: true });
  // the product photo: shimmer again while a new colour's photo loads
  const main = document.getElementById("main-img");
  if (main) new MutationObserver(() => { if (!main.complete) { main.dataset.skDone = ""; mark(main); } }).observe(main, { attributes: true, attributeFilter: ["src"] });
})();


/* ---------------- 3D: cursor tilt on cards and the product photo, layered hero, flip on view change ---------------- */
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const tilt = (el, surface, max) => {
    const g = document.createElement("span"); g.className = "t3d-glare"; surface.appendChild(g);
    let raf = 0;
    el.addEventListener("pointermove", e => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        surface.style.transition = "transform .08s linear";
        surface.style.transform = `rotateX(${((.5 - y) * max).toFixed(2)}deg) rotateY(${((x - .5) * max).toFixed(2)}deg) translateZ(10px)`;
        g.style.setProperty("--gx", (x * 100) + "%"); g.style.setProperty("--gy", (y * 100) + "%");
        el.classList.add("t3d-on");
      });
    });
    el.addEventListener("pointerleave", () => {
      cancelAnimationFrame(raf);
      surface.style.transition = "transform .6s cubic-bezier(.2,.7,.2,1)"; surface.style.transform = "";
      el.classList.remove("t3d-on");
    });
  };
  if (fine) {
    const cards = c => c.querySelectorAll && c.querySelectorAll(".card:not([data-t3d])").forEach(card => {
      card.dataset.t3d = "1"; const s = card.querySelector(".card-img"); if (s) tilt(card, s, 12);
    });
    cards(document);
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && cards(n.parentNode || n)))).observe(document.body, { childList: true, subtree: true });
    const mi = document.querySelector(".main-img"); if (mi) tilt(mi, mi, 7);
    // hero: text and photo drift in opposite directions for depth
    const hero = document.querySelector(".ed-hero");
    if (hero) hero.addEventListener("pointermove", e => {
      const r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      hero.style.setProperty("--hx", (x * -18) + "px"); hero.style.setProperty("--hy", (y * -12) + "px");
      hero.style.setProperty("--ix", (x * 22) + "px"); hero.style.setProperty("--iy", (y * 14) + "px");
    });
    if (hero) hero.addEventListener("pointerleave", () => ["--hx", "--hy", "--ix", "--iy"].forEach(k => hero.style.setProperty(k, "0px")));
  }
  // product photo flips in 3D when the view changes (front, back, model, colour)
  const main = document.getElementById("main-img");
  if (main) new MutationObserver(() => { main.classList.remove("t3d-flip", "mi-swap"); void main.offsetWidth; main.classList.add("t3d-flip"); })
    .observe(main, { attributes: true, attributeFilter: ["src"] });
})();
