/* OONVALE owner dashboard. Talks only to this environment's Apps Script backend (see /env.js). */
(() => {
  "use strict";
  const ENV = window.OONVALE_ENV || { name: "test", api: "" };
  const API = ENV.api;
  const KEY = "oonvale-admin-" + ENV.name;
  const STORE = ENV.name === "prod" ? "https://oonvale.in" : "https://test.oonvale.in";
  const ASSIST = "https://oonvale-mcp.oonvale80.workers.dev/chat";   // dashboard assistant (Cloudflare Worker + Workers AI)

  /* ---------------- small helpers ---------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  function h(tag, attrs, ...kids) {
    const el = document.createElementNS(tag.startsWith("svg:") ? "http://www.w3.org/2000/svg" : "http://www.w3.org/1999/xhtml", tag.replace("svg:", ""));
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.setAttribute("class", v);
      else if (k === "text") el.textContent = v;
      else if (k === "on") for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const icon = (id, size = 18) => { const s = h("svg:svg", { width: size, height: size, "aria-hidden": "true" }); s.append(h("svg:use", { href: "#" + id })); return s; };
  const inr = n => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
  const inrShort = n => n >= 100000 ? "₹" + (n / 100000).toFixed(n >= 1000000 ? 0 : 1).replace(/\.0$/, "") + "L" : n >= 1000 ? "₹" + (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : "₹" + Math.round(n);
  const num = n => Number(n || 0).toLocaleString("en-IN");
  const D = v => v ? new Date(v) : null;
  const fmtDay = v => v ? D(v).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";
  const fmtDate = v => v ? D(v).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
  const fmtTime = v => v ? D(v).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
  function ago(v) {
    if (!v) return "";
    const s = (Date.now() - D(v).getTime()) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    if (s < 7 * 86400) return Math.floor(s / 86400) + " d ago";
    return fmtDate(v);
  }
  const safeUrl = u => /^https:\/\/[^\s]+$/.test(String(u || "")) ? String(u) : null;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* */ } }
  };

  const STAGE = {
    unpaid: "Awaiting payment", paid: "Paid · to send", printing: "Printing", shipped: "Shipped",
    delivered: "Delivered", rto: "Returning (RTO)", cancelled: "Cancelled"
  };
  const chip = (cls, label) => h("span", { class: "chip " + cls, text: label });
  const stageChip = s => chip(s, STAGE[s] || s);

  /* ---------------- toast & modal ---------------- */
  let toastTimer;
  function toast(msg, bad) {
    const t = $("#toast"); t.textContent = msg; t.className = "toast" + (bad ? " bad" : ""); t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, bad ? 6000 : 3200);
  }
  function modal({ title, text, body, ok = "OK", danger, cancel = "Cancel", onOk }) {
    return new Promise(resolve => {
      const wrap = $("#modal"), card = $(".modal-card", wrap);
      card.replaceChildren();
      const err = h("p", { class: "form-error", hidden: true, role: "alert" });
      const okBtn = h("button", { type: "button", class: "btn " + (danger ? "danger" : "primary"), text: ok });
      const close = v => { wrap.hidden = true; document.removeEventListener("keydown", esc); resolve(v); };
      const esc = e => { if (e.key === "Escape") close(null); };
      okBtn.addEventListener("click", async () => {
        if (!onOk) return close(true);
        okBtn.disabled = true; err.hidden = true;
        try { const v = await onOk(); close(v === undefined ? true : v); }
        catch (ex) { err.textContent = ex.message; err.hidden = false; okBtn.disabled = false; }
      });
      card.append(h("h2", { id: "modal-title", text: title }), text ? h("p", { text }) : null, body || null, err,
        h("div", { class: "btns" }, h("button", { type: "button", class: "btn ghost", text: cancel, on: { click: () => close(null) } }), okBtn));
      wrap.hidden = false; wrap.onclick = e => { if (e.target === wrap) close(null); };
      document.addEventListener("keydown", esc);
      setTimeout(() => ($("textarea, input", card) || okBtn).focus(), 30);
    });
  }

  /* ---------------- session & API ---------------- */
  const session = () => { const s = store.get(KEY); return s && s.exp > Date.now() ? s : null; };
  async function api(op, extra) {
    const s = session();
    const res = await fetch(API, { method: "POST", body: JSON.stringify({ action: "admin", op, token: s && s.token, ...extra }) });
    const j = await res.json();
    if (j.auth === false) { signOut(true); throw new Error(j.error || "Please sign in again."); }
    if (!j.ok) throw new Error(j.error || "Something went wrong.");
    return j;
  }
  function signOut(expired) {
    store.del(KEY); cache.clear(); chatLog.length = 0;
    if (chatPanel) { chatPanel.remove(); chatFab.remove(); chatPanel = chatFab = null; document.body.classList.remove("chat-open"); }
    $("#app").hidden = true; $("#login").hidden = false;
    if (expired) { const e = $("#login-error"); e.textContent = "Your session ended. Please sign in again."; e.hidden = false; }
    $("#login-form").elements.password.value = "";
  }

  // cached loads, so moving between pages is instant; refresh re-fetches
  const cache = new Map();
  async function load(op, fresh) {
    if (!fresh && cache.has(op)) return cache.get(op);
    const j = await api(op);
    cache.set(op, j); cache.set(op + ":at", Date.now());
    return j;
  }

  /* ---------------- sign in ---------------- */
  function initLogin() {
    const form = $("#login-form"), err = $("#login-error"), btn = $("#login-btn"), pw = $("#pw"), tg = $("#pw-toggle");
    $("#login-env").replaceChildren(envPill(), h("span", { class: "sub", text: ENV.name === "prod" ? "  Live store" : "  Test store · test payments only" }));
    tg.addEventListener("click", () => {
      const show = pw.type === "password";
      pw.type = show ? "text" : "password";
      tg.setAttribute("aria-pressed", String(show));
      tg.setAttribute("aria-label", show ? "Hide password" : "Show password");
      $("use", tg).setAttribute("href", show ? "#i-eye-off" : "#i-eye");
      pw.focus();
    });
    form.addEventListener("submit", async e => {
      e.preventDefault(); err.hidden = true;
      const email = form.elements.email.value.trim(), password = pw.value;
      if (!email || !password) { err.textContent = "Enter your email and password."; err.hidden = false; return; }
      btn.disabled = true; btn.textContent = "Signing in…";
      try {
        const res = await fetch(API, { method: "POST", body: JSON.stringify({ action: "admin", op: "login", email, password }) });
        const j = await res.json();
        if (!j.ok) throw new Error(j.error);
        store.set(KEY, { token: j.token, exp: Date.now() + (j.hours || 12) * 3600 * 1000 - 60000, email: j.email });
        pw.value = ""; pw.type = "password"; tg.setAttribute("aria-pressed", "false"); $("use", tg).setAttribute("href", "#i-eye");
        start();
      } catch (ex) {
        err.textContent = ex.message && ex.message !== "Failed to fetch" ? ex.message : "Couldn't reach the server. Check your connection.";
        err.hidden = false;
      } finally { btn.disabled = false; btn.textContent = "Sign in"; }
    });
  }
  const envPill = () => h("span", { class: "env-pill " + ENV.name, text: ENV.name === "prod" ? "Live" : "Test" });

  /* ---------------- router ---------------- */
  const VIEWS = {
    overview: ["Overview", viewOverview], orders: ["Orders", viewOrders], order: ["Order", viewOrder],
    shipping: ["Shipping", viewShipping], claims: ["Claims", viewClaims], messages: ["Messages", viewMessages],
    products: ["Products", viewProducts], product: ["Product", viewProduct], reviews: ["Reviews", viewReviews], carts: ["Saved bags", viewCarts], waitlist: ["Waitlist", viewWaitlist], settings: ["Settings", viewSettings], more: ["More", viewMore]
  };
  let current = null, renderSeq = 0;
  function route(fresh) {
    const [rawName, arg] = (location.hash.replace(/^#/, "") || "overview").split("/");
    const name = rawName.split("?")[0];
    if (name === "assistant") { openChat(); history.replaceState(null, "", "#overview"); }
    const v = VIEWS[name] ? name : "overview";
    current = { name: v, arg: arg ? decodeURIComponent(arg) : "" };
    $("#page-title").textContent = v === "order" ? "Order " + current.arg : VIEWS[v][0];
    document.title = (v === "order" ? current.arg : VIEWS[v][0]) + " · OONVALE Dashboard";
    $("#back").hidden = v !== "order" && v !== "product";
    const navName = v === "order" ? "orders" : v === "product" ? "products" : v;
    $$("[data-nav]").forEach(a => a.classList.toggle("on", a.dataset.nav === navName));
    render(fresh);
  }
  async function render(fresh) {
    const seq = ++renderSeq, view = $("#view"), btn = $("#refresh");
    view.classList.add("loading"); btn.classList.add("spin");
    try {
      const node = await VIEWS[current.name][1](current.arg, fresh);
      if (seq !== renderSeq) return;
      view.replaceChildren(node);
      const at = cache.get((current.name === "order" ? "orders" : current.name === "shipping" ? "orders" : current.name === "product" ? "products" : current.name) + ":at");
      $("#updated").textContent = at ? "Updated " + ago(at) : "";
    } catch (ex) {
      if (seq !== renderSeq) return;
      view.replaceChildren(h("div", { class: "card" }, h("p", { class: "form-error", text: ex.message && ex.message !== "Failed to fetch" ? ex.message : "Couldn't load. Check your connection and refresh." })));
    } finally {
      if (seq === renderSeq) { view.classList.remove("loading"); btn.classList.remove("spin"); }
    }
    updateBadges();
  }
  async function updateBadges() {
    try {
      const o = await load("overview");
      const toSend = o.orders.filter(x => x.stage === "paid").length;
      const set = (k, n) => {
        $$(`[data-count="${k}"]`).forEach(b => { b.textContent = n ? String(n) : ""; });
        $$(`[data-dot="${k}"]`).forEach(b => { b.hidden = !n; });
      };
      set("orders", toSend); set("claims", o.openClaims); set("messages", o.openQueries);
    } catch { /* badges are optional */ }
  }

  /* ---------------- charts ---------------- */
  const tip = $("#tip");
  function showTip(e, html) {
    tip.replaceChildren(...html); tip.hidden = false;
    const r = e.target.getBoundingClientRect ? e.target.getBoundingClientRect() : { left: e.clientX, top: e.clientY, width: 0 };
    const x = (e.clientX || r.left + r.width / 2), y = (e.clientY || r.top);
    const w = tip.offsetWidth, hgt = tip.offsetHeight;
    tip.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, x - w / 2)) + "px";
    tip.style.top = Math.max(8, y - hgt - 14) + "px";
  }
  const hideTip = () => { tip.hidden = true; };

  function niceMax(v) {
    if (v <= 0) return 1000;
    const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  // Revenue bars: one series, one axis, rounded data-ends on the baseline, hover + keyboard tooltips, table view.
  function barChart(buckets, label) {
    const box = h("div", { class: "chart" });
    const draw = () => {
      const W = Math.max(280, box.clientWidth || 600), H = W < 500 ? 200 : Math.min(330, Math.round(W * 0.48));
      const m = { l: 46, r: 6, t: 12, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
      const max = niceMax(Math.max(...buckets.map(b => b.value), 0));
      const band = iw / buckets.length, gap = Math.min(2, band * 0.3), bw = Math.max(1, band - gap);
      const svg = h("svg:svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": label });
      const g = h("svg:g", { class: "grid" });
      [0, .5, 1].forEach(f => {
        const y = m.t + ih - ih * f;
        if (f) g.append(h("svg:line", { x1: m.l, x2: W - m.r, y1: y, y2: y }));
        g.append(h("svg:text", { x: m.l - 8, y: y + 4, "text-anchor": "end", text: inrShort(max * f) }));
      });
      svg.append(g);
      const every = Math.ceil(buckets.length / Math.max(2, Math.floor(iw / 64)));
      buckets.forEach((b, i) => {
        const x = m.l + i * band + gap / 2, bh = max ? (b.value / max) * ih : 0, y = m.t + ih - bh, r = Math.min(4, bw / 2, bh);
        const hit = h("svg:rect", { class: "bar-hit", x: m.l + i * band, y: m.t, width: band, height: ih, tabindex: "0", "aria-label": `${b.label}: ${inr(b.value)}, ${b.count} orders` });
        const tipNodes = () => [h("b", { text: inr(b.value) }), h("span", { text: `${b.label} · ${b.count} order${b.count === 1 ? "" : "s"}` })];
        hit.addEventListener("pointermove", e => showTip(e, tipNodes()));
        hit.addEventListener("pointerleave", hideTip);
        hit.addEventListener("focus", e => { const rc = hit.getBoundingClientRect(); showTip({ clientX: rc.left + rc.width / 2, clientY: rc.top + rc.height - (bh || 0), target: hit }, tipNodes()); });
        hit.addEventListener("blur", hideTip);
        svg.append(hit);
        if (bh > 0) {
          const d = `M${x},${m.t + ih}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${m.t + ih}Z`;
          svg.append(h("svg:path", { class: "bar", d }));
        }
        if (i % every === 0) svg.append(h("svg:text", { x: m.l + i * band + band / 2, y: H - 6, "text-anchor": "middle", text: b.short }));
      });
      svg.append(h("svg:line", { class: "base", x1: m.l, x2: W - m.r, y1: m.t + ih, y2: m.t + ih }));
      box.replaceChildren(svg);
    };
    requestAnimationFrame(draw);
    const ro = new ResizeObserver(() => draw()); ro.observe(box);
    const table = h("table", { class: "data", hidden: true },
      h("thead", {}, h("tr", {}, h("th", { text: "Period" }), h("th", { class: "r", text: "Orders" }), h("th", { class: "r", text: "Revenue" }))),
      h("tbody", {}, buckets.filter(b => b.count).map(b => h("tr", {}, h("td", { text: b.label }), h("td", { class: "r", text: b.count }), h("td", { class: "r", text: inr(b.value) })))));
    const toggle = h("button", { type: "button", class: "link-btn", text: "Show as table" });
    toggle.addEventListener("click", () => {
      const showT = table.hidden; table.hidden = !showT; box.hidden = showT;
      toggle.textContent = showT ? "Show as chart" : "Show as table";
    });
    return { node: h("div", {}, box, table), toggle };
  }
  function hbars(items, fmt) {
    if (!items.length) return h("p", { class: "empty", text: "Nothing in this period yet." });
    const max = Math.max(...items.map(i => i.value));
    return h("div", { class: "hbars" }, items.map(i => h("div", { class: "hbar" },
      h("span", { class: "lbl", title: i.label, text: i.label }),
      h("span", { class: "trk" }, h("span", { class: "fill", style: `width:${max ? (i.value / max) * 100 : 0}%` })),
      h("span", { class: "val", text: fmt ? fmt(i) : num(i.value) }))));
  }

  /* ---------------- overview ---------------- */
  const RANGES = [["h1", "Last hour"], ["h6", "6 hours"], ["h12", "12 hours"], ["1", "Today"], ["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["all", "All time"]];
  /** Start of a date range in ms: "hN" = the last N hours, "1" = since midnight, "N" = the last N calendar days, "all" = everything. */
  const rangeFrom = (range, now = new Date()) => {
    if (range === "all") return 0;
    if (/^h\d+$/.test(range)) return now.getTime() - Number(range.slice(1)) * 3600000;
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return range === "1" ? startToday : startToday - (Number(range) - 1) * 86400000;
  };
  const isHours = range => /^h\d+$/.test(range);
  async function viewOverview(_, fresh) {
    const o = await load("overview", fresh);
    let range = store.get("oonvale-dash-range") || "30";
    const wrap = h("div", {});
    const paint = () => {
      const now = new Date(), day = 86400000;
      const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const from = rangeFrom(range, now);
      const span = range === "all" ? null : now.getTime() - from;
      const paid = o.orders.filter(x => !["unpaid", "cancelled"].includes(x.stage));
      const inR = paid.filter(x => D(x.time).getTime() >= from);
      const prev = span ? paid.filter(x => { const t = D(x.time).getTime(); return t >= from - span && t < from; }) : [];
      const rev = inR.reduce((a, x) => a + x.total, 0), prevRev = prev.reduce((a, x) => a + x.total, 0);
      const units = inR.reduce((a, x) => a + x.units, 0);
      const unpaid = o.orders.filter(x => x.stage === "unpaid" && D(x.time).getTime() >= from);
      const lines = o.lines.filter(l => D(l.time).getTime() >= from);
      const wl7 = o.waitlist.filter(t => D(t).getTime() >= now.getTime() - 7 * day).length;
      const delta = (a, b) => !span ? "" : b ? `${a >= b ? "▲" : "▼"} ${Math.abs(Math.round((a - b) / b * 100))}% vs previous ${({ h1: "hour", h6: "6 hours", h12: "12 hours", "1": "day" })[range] || RANGES.find(r => r[0] === range)[1].toLowerCase()}` : a ? "New this period" : "";

      // buckets
      let buckets = [];
      if (isHours(range)) {
        const hrs = Number(range.slice(1)), n = hrs === 1 ? 6 : hrs, size = hrs * 3600000 / n;
        for (let i = 0; i < n; i++) {
          const t = from + i * size, d0 = new Date(t), d1 = new Date(t + size);
          const hm = d => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
          buckets.push({ t, label: `${hm(d0)}–${hm(d1)}`, short: i % Math.max(1, Math.round(n / 4)) === 0 ? hm(d0) : "", value: 0, count: 0 });
        }
        inR.forEach(x => { const i = Math.min(n - 1, Math.floor((D(x.time).getTime() - from) / size)); if (i >= 0) { buckets[i].value += x.total; buckets[i].count++; } });
      } else if (range === "1") {
        for (let hr = 0; hr < 24; hr++) buckets.push({ key: hr, label: `${hr}:00–${hr + 1}:00`, short: hr % 6 === 0 ? `${hr}:00` : "", value: 0, count: 0 });
        inR.forEach(x => { const b = buckets[D(x.time).getHours()]; b.value += x.total; b.count++; });
      } else {
        const first = range === "all" ? (paid.length ? Math.min(...paid.map(x => D(x.time).getTime())) : startToday) : from;
        const days = Math.max(1, Math.round((startToday - new Date(new Date(first).setHours(0, 0, 0, 0)).getTime()) / day) + 1);
        const step = days > 120 ? 30 : days > 45 ? 7 : 1;
        for (let t = startToday - (Math.ceil(days / step) - 1) * step * day; t <= startToday; t += step * day) {
          const d0 = new Date(t);
          buckets.push({ t, label: step === 1 ? fmtDate(d0) : step === 7 ? "Week of " + fmtDay(d0) : d0.toLocaleDateString("en-IN", { month: "short", year: "numeric" }), short: fmtDay(d0), value: 0, count: 0 });
        }
        inR.concat(range === "all" ? [] : []).forEach(x => {
          const t = D(x.time).getTime();
          for (let i = buckets.length - 1; i >= 0; i--) if (t >= buckets[i].t) { buckets[i].value += x.total; buckets[i].count++; break; }
        });
      }
      const chart = barChart(buckets, "Revenue by " + (range === "1" || range === "h6" || range === "h12" ? "hour" : range === "h1" ? "10 minutes" : "period"));

      const group = (arr, key, val) => {
        const m = new Map(); arr.forEach(a => m.set(key(a), (m.get(key(a)) || 0) + val(a)));
        return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
      };
      const designs = group(lines, l => l.name, l => l.qty).slice(0, 6);
      const SIZES = ["S", "M", "L", "XL", "XXL", "3XL"];
      const sizes = group(lines, l => l.size, l => l.qty).sort((a, b) => SIZES.indexOf(a.label) - SIZES.indexOf(b.label));
      const states = group(inR, x => x.state || "Unknown", () => 1).slice(0, 6);
      const colours = group(lines, l => l.colour, l => l.qty).slice(0, 6);
      const pipeline = ["unpaid", "paid", "printing", "shipped", "delivered", "rto"].map(s => ({ s, n: o.orders.filter(x => x.stage === s).length }));

      const segBtns = RANGES.map(([k, l]) => h("button", { type: "button", "aria-pressed": String(k === range), text: l, on: { click: () => { range = k; store.set("oonvale-dash-range", k); paint(); } } }));
      wrap.replaceChildren(
        h("div", { class: "filters" }, h("div", { class: "seg", role: "group", "aria-label": "Date range" }, segBtns)),
        h("div", { class: "tiles" },
          tile("Revenue", inr(rev), delta(rev, prevRev)),
          tile("Paid orders", num(inR.length), unpaid.length ? `${unpaid.length} awaiting payment · ${inr(unpaid.reduce((a, x) => a + x.total, 0))}` : "None awaiting payment"),
          tile("Average order", inR.length ? inr(rev / inR.length) : "–", `${num(units)} hoodie${units === 1 ? "" : "s"} sold`),
          tile("Waitlist", num(o.waitlist.length), wl7 ? `+${wl7} in the last 7 days` : "No new sign-ups this week")),
        h("div", { class: "grid g-3" },
          h("section", { class: "card span-2" },
            h("div", { class: "card-head" }, h("div", {}, h("h2", { text: "Revenue" }), h("p", { class: "sub", text: "Paid orders, by order date" })), chart.toggle),
            chart.node),
          h("section", { class: "card" }, h("div", { class: "card-head" }, h("h2", { text: "Needs your attention" })), attentionList(o.attention))),
        h("section", { class: "card mt" }, h("div", { class: "card-head" }, h("h2", { text: "Where orders are now" }), h("a", { class: "link-btn", href: "#orders", text: "All orders" })),
          h("div", { class: "pipe" }, pipeline.map(p => h("a", { href: "#orders?" + p.s, on: { click: () => store.set("oonvale-dash-stage", p.s) } }, stageChip(p.s), h("span", { class: "n", text: num(p.n) }))))),
        h("div", { class: "grid g-3 mt" },
          h("section", { class: "card" }, h("h2", { text: "Top designs" }), h("p", { class: "sub", text: "Hoodies sold" }), h("div", { class: "mt" }, hbars(designs))),
          h("section", { class: "card" }, h("h2", { text: "Sizes" }), h("p", { class: "sub", text: "Hoodies sold" }), h("div", { class: "mt" }, hbars(sizes))),
          h("section", { class: "card" }, h("h2", { text: "Colours" }), h("p", { class: "sub", text: "Hoodies sold" }), h("div", { class: "mt" }, hbars(colours)))),
        h("section", { class: "card mt" }, h("h2", { text: "Where customers are" }), h("p", { class: "sub", text: "Paid orders by state" }), h("div", { class: "mt" }, hbars(states, i => `${i.value} order${i.value === 1 ? "" : "s"}`)))
      );
    };
    paint();
    return wrap;
  }
  const tile = (k, v, s) => h("div", { class: "tile" }, h("div", { class: "k", text: k }), h("div", { class: "v", text: v }), s ? h("div", { class: "s", text: s }) : null);
  function attentionList(items) {
    if (!items.length) return h("div", { class: "all-good" }, "✓ All caught up");
    const ic = { push: "i-bag", late: "i-truck", rto: "i-truck", claim: "i-flag", query: "i-chat" };
    const title = { push: "Send to Qikink", late: "Check with Qikink", rto: "Delivery failed", claim: "Review claim", query: "Reply to customer" };
    return h("ul", { class: "todo" }, items.slice(0, 8).map(a => h("li", {}, h("a", { href: a.kind === "claim" ? "#claims" : a.kind === "query" ? "#messages" : "#order/" + encodeURIComponent(a.order) },
      h("span", { class: "ic" }, icon(ic[a.kind] || "i-flag")),
      h("span", { class: "t" }, h("b", { text: title[a.kind] + (a.order ? " · " + a.order : "") }), h("span", { text: a.text })),
      h("span", { class: "go", text: "›" })))),
      items.length > 8 ? h("li", {}, h("p", { class: "sub", text: `+${items.length - 8} more` })) : null);
  }

  /* ---------------- orders ---------------- */
  const FILTERS = [["all", "All"], ["unpaid", "Unpaid"], ["paid", "To send"], ["printing", "Printing"], ["shipped", "Shipped"], ["delivered", "Delivered"], ["problems", "Problems"]];
  async function viewOrders(_, fresh) {
    const { orders } = await load("orders", fresh);
    let stage = store.get("oonvale-dash-stage") || "all", q = "";
    const fromHash = (location.hash.split("?")[1] || "");
    if (fromHash) stage = fromHash;
    const listBox = h("div", {}), countEl = h("p", { class: "sub" });
    const search = h("input", { class: "search", type: "search", placeholder: "Search order, name, phone, city…", "aria-label": "Search orders" });
    search.addEventListener("input", () => { q = search.value.trim().toLowerCase(); paint(); });
    const seg = h("div", { class: "seg", role: "group", "aria-label": "Filter by status" });
    const paint = () => {
      seg.replaceChildren(...FILTERS.map(([k, l]) => h("button", { type: "button", "aria-pressed": String(k === stage), text: l, on: { click: () => { stage = k; store.set("oonvale-dash-stage", k); if (location.hash.includes("?")) history.replaceState(null, "", "#orders"); paint(); } } })));
      const rows = orders.filter(o => stage === "all" || (stage === "problems" ? ["rto", "cancelled"].includes(o.stage) : o.stage === stage))
        .filter(o => !q || [o.no, o.name, o.phone, o.email, o.city, o.state, o.items].join(" ").toLowerCase().includes(q));
      countEl.textContent = `${rows.length} order${rows.length === 1 ? "" : "s"}`;
      listBox.replaceChildren(rows.length ? h("div", { class: "card flush" },
        h("div", { class: "list-head" }, h("span", { text: "Order" }), h("span", { text: "Customer" }), h("span", { text: "Items" }), h("span", { class: "r", text: "Total" }), h("span", { class: "r", text: "Status" })),
        h("div", { class: "list" }, rows.map(orderRow))) : h("div", { class: "card" }, h("p", { class: "empty", text: q ? "No orders match your search." : "No orders here yet." })));
    };
    paint();
    return h("div", {}, h("div", { class: "filters" }, search, seg), countEl, listBox);
  }
  const orderRow = o => h("a", { class: "row", href: "#order/" + encodeURIComponent(o.no) },
    h("span", { class: "no-c" }, h("span", { class: "no", text: o.no }), h("span", { class: "when", text: " " + fmtDay(o.time) })),
    h("span", { class: "who" }, h("b", { text: o.name }), h("span", { text: [o.city, o.state].filter(Boolean).join(", ") })),
    h("span", { class: "what", text: o.items.replace(/\n/g, " · ") }),
    h("span", { class: "amt", text: inr(o.total) }),
    h("span", { class: "st" }, stageChip(o.stage)));

  /* ---------------- one order ---------------- */
  async function viewOrder(no, fresh) {
    const { order: o } = await api("order", { no });
    const env = cache.get("health") || (await load("health").catch(() => ({ qikink: "sandbox" })));
    const act = (label, cls, fn) => h("button", { type: "button", class: "btn small " + (cls || ""), text: label, on: { click: fn } });
    const reload = msg => { if (msg) toast(msg); cache.delete("orders"); cache.delete("overview"); render(true); };
    const actions = [];
    if (o.stage === "unpaid") {
      actions.push(act("Mark as paid", "primary", () => modal({
        title: "Mark " + o.no + " as paid?", text: `Only do this after ${inr(o.total)} is in your account (for example a payment by UPI link). An invoice will be created.`,
        ok: "Mark as paid", onOk: () => api("markPaid", { no: o.no })
      }).then(v => v && reload("Marked as paid"))));
      const reason = h("textarea", { class: "input", placeholder: "Reason (optional, for your notes)", maxlength: "200" });
      actions.push(act("Cancel order", "danger", () => modal({
        title: "Cancel " + o.no + "?", text: "The customer hasn't paid, so nothing needs refunding.", body: reason, ok: "Cancel order", danger: true, cancel: "Keep order",
        onOk: () => api("cancel", { no: o.no, reason: reason.value })
      }).then(v => v && reload("Order cancelled"))));
    }
    if (o.stage === "paid") actions.push(act("Send to Qikink", "primary", () => modal({
      title: "Send " + o.no + " to Qikink?",
      text: env.qikink === "live" ? "This places a real order. Qikink takes the cost from your wallet." : "Qikink sandbox: a test order, no money is taken.",
      ok: "Send to Qikink", onOk: () => api("push", { no: o.no })
    }).then(v => v && reload("Sent to Qikink" + (v.qikink ? " · id " + v.qikink : "")))));
    if (!["unpaid", "cancelled"].includes(o.stage)) actions.push(act("Download invoice", "", e => downloadInvoice(o.no, e.currentTarget)));
    if (o.qikink) actions.push(act("Sync tracking", "", async e => {
      e.currentTarget.disabled = true;
      try { await api("sync"); reload("Tracking synced"); } catch (ex) { toast(ex.message, true); e.currentTarget.disabled = false; }
    }));

    const ph = String(o.phone).replace(/\D/g, "").slice(-10);
    const copy = (text, what) => navigator.clipboard.writeText(text).then(() => toast(what + " copied"), () => toast("Couldn't copy", true));
    const addr = [o.name, ...o.address, "Phone: " + o.phone].join("\n");
    const note = h("input", { class: "input", placeholder: "Add a note (e.g. called the customer)", maxlength: "500", "aria-label": "Add a note" });
    const noteBtn = h("button", { type: "button", class: "btn small", text: "Add note" });
    noteBtn.addEventListener("click", async () => {
      if (note.value.trim().length < 2) return;
      noteBtn.disabled = true;
      try { await api("note", { no: o.no, text: note.value.trim() }); reload("Note added"); } catch (ex) { toast(ex.message, true); noteBtn.disabled = false; }
    });
    const tracking = safeUrl(o.tracking);
    const rzp = o.payment ? `https://dashboard.razorpay.com/app/payments/${encodeURIComponent(o.payment)}` : null;
    return h("div", {},
      h("div", { class: "detail-top" }, stageChip(o.stage), h("span", { class: "sub", text: "Ordered " + fmtTime(o.time) }), h("span", { class: "amt", text: inr(o.total) })),
      actions.length ? h("div", { class: "actions" }, actions) : null,
      h("div", { class: "grid g-2" },
        h("section", { class: "card" }, h("h2", { text: "Customer" }),
          h("dl", { class: "kv mt" }, h("dt", { text: "Name" }), h("dd", { text: o.name }),
            h("dt", { text: "Phone" }), h("dd", {}, h("a", { href: "tel:+91" + ph, text: o.phone })),
            h("dt", { text: "Email" }), h("dd", {}, h("a", { href: "mailto:" + o.email + "?subject=" + encodeURIComponent("Your OONVALE order " + o.no), text: o.email })),
            h("dt", { text: "Ship to" }), h("dd", {}, o.address.map((l, i) => [i ? h("br") : null, l]))),
          h("div", { class: "quick" },
            h("a", { class: "btn small", href: `https://wa.me/91${ph}?text=${encodeURIComponent(`Hi ${o.name.split(" ")[0]}, this is OONVALE about your order ${o.no}.`)}`, target: "_blank", rel: "noopener noreferrer", text: "WhatsApp" }),
            h("a", { class: "btn small", href: "tel:+91" + ph, text: "Call" }),
            h("button", { type: "button", class: "btn small", text: "Copy address", on: { click: () => copy(addr, "Address") } }))),
        h("section", { class: "card" }, h("h2", { text: "Items" }),
          h("ul", { class: "lines mt" }, o.lines.map(l => h("li", {},
            h("span", {}, h("b", { text: `${l.qty} × ${l.name}` }), h("br"), h("span", { class: "m", text: `${l.colourName} · Size ${l.size}` })),
            h("span", { text: inr(l.unit * l.qty) }))),
            h("li", {}, h("b", { text: "Total paid" }), h("b", { text: inr(o.total) })))),
        h("section", { class: "card" }, h("h2", { text: "Payment" }),
          h("dl", { class: "kv mt" }, h("dt", { text: "Status" }), h("dd", { text: o.status }),
            h("dt", { text: "Razorpay payment" }), h("dd", {}, rzp ? h("a", { href: rzp, target: "_blank", rel: "noopener noreferrer", class: "mono", text: o.payment }) : "–"),
            h("dt", { text: "Razorpay order" }), h("dd", { class: "mono", text: o.razorpayOrder || "–" }),
            h("dt", { text: "Invoice" }), h("dd", { text: o.invoice ? `${o.invoice} · ${fmtDate(o.invoiceDate)}` : ["unpaid", "cancelled"].includes(o.stage) ? "Created once paid" : "Created on first download" }))),
        h("section", { class: "card" }, h("h2", { text: "Shipping" }),
          h("dl", { class: "kv mt" }, h("dt", { text: "Qikink order" }), h("dd", { class: "mono", text: o.qikink || "Not sent yet" }),
            h("dt", { text: "Qikink status" }), h("dd", { text: o.qstatus || (o.qikink ? (env.qikink === "live" ? "Waiting for first update" : "Sandbox: no updates") : "–") }),
            h("dt", { text: "Courier" }), h("dd", { text: o.courier || "–" }),
            h("dt", { text: "AWB" }), h("dd", {}, o.awb ? h("button", { type: "button", class: "link-btn mono", text: o.awb, on: { click: () => copy(o.awb, "AWB") } }) : "–"),
            h("dt", { text: "Tracking" }), h("dd", {}, tracking ? h("a", { href: tracking, target: "_blank", rel: "noopener noreferrer", text: "Open courier tracking" }) : "–"),
            o.delivered ? [h("dt", { text: "Delivered" }), h("dd", { text: fmtDate(o.delivered) })] : null,
            h("dt", { text: "Last sync" }), h("dd", { text: o.lastSync ? ago(o.lastSync) : "–" })),
          h("p", { class: "sub mt" }, "What the customer sees: ", h("b", { text: o.public })))),
      h("section", { class: "card mt" }, h("h2", { text: "Activity" }),
        o.notes.length ? h("ul", { class: "timeline mt" }, o.notes.map(n => h("li", { text: n }))) : h("p", { class: "empty", text: "No activity yet." }),
        h("div", { class: "note-form" }, note, noteBtn)),
      o.claims.length || o.queries.length ? h("section", { class: "card mt" }, h("h2", { text: "Claims and messages" }),
        h("ul", { class: "todo mt" },
          o.claims.map(c => h("li", {}, h("a", { href: "#claims" }, h("span", { class: "ic" }, icon("i-flag")), h("span", { class: "t" }, h("b", { text: `${c.no} · ${c.reason}` }), h("span", { text: c.status })), h("span", { class: "go", text: "›" })))),
          o.queries.map(q => h("li", {}, h("a", { href: "#messages" }, h("span", { class: "ic" }, icon("i-chat")), h("span", { class: "t" }, h("b", { text: `${q.no} · ${q.topic}` }), h("span", { text: q.status })), h("span", { class: "go", text: "›" })))))) : null
    );
  }
  async function downloadInvoice(no, btn) {
    const label = btn.textContent; btn.disabled = true; btn.textContent = "Preparing…";
    try {
      const j = await api("invoice", { no });
      const bytes = Uint8Array.from(atob(j.pdf), c => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      const a = h("a", { href: url, download: j.filename }); document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (ex) { toast(ex.message, true); }
    finally { btn.disabled = false; btn.textContent = label; }
  }

  /* ---------------- shipping ---------------- */
  async function viewShipping(_, fresh) {
    const { orders } = await load("orders", fresh);
    const syncBtn = h("button", { type: "button", class: "btn small", text: "Sync tracking now" });
    syncBtn.addEventListener("click", async () => {
      syncBtn.disabled = true; syncBtn.textContent = "Syncing…";
      try { await api("sync"); cache.delete("orders"); cache.delete("overview"); toast("Tracking synced"); render(true); }
      catch (ex) { toast(ex.message, true); syncBtn.disabled = false; syncBtn.textContent = "Sync tracking now"; }
    });
    const days = o => Math.floor((Date.now() - D(o.time).getTime()) / 86400000);
    const section = (title, sub, list, extra) => h("section", { class: "card mt" },
      h("div", { class: "card-head" }, h("div", {}, h("h2", { text: `${title} · ${list.length}` }), h("p", { class: "sub", text: sub }))),
      list.length ? h("div", { class: "list" }, list.map(o => h("a", { class: "row", href: "#order/" + encodeURIComponent(o.no) },
        h("span", { class: "no-c" }, h("span", { class: "no", text: o.no }), h("span", { class: "when", text: " " + days(o) + " d" })),
        h("span", { class: "who" }, h("b", { text: o.name }), h("span", { text: [o.city, o.state].filter(Boolean).join(", ") })),
        h("span", { class: "what", text: extra(o) }),
        h("span", { class: "amt", text: inr(o.total) }), h("span", { class: "st" }, stageChip(o.stage))))) : h("p", { class: "empty", text: "Nothing here." }));
    return h("div", {},
      h("div", { class: "filters" }, syncBtn, h("span", { class: "sub", text: "Tracking also syncs by itself every hour." })),
      section("To send to Qikink", "Paid orders that haven't gone to Qikink yet", orders.filter(o => o.stage === "paid"), o => o.items.replace(/\n/g, " · ")),
      section("Being printed", "Qikink has the order; no courier yet", orders.filter(o => o.stage === "printing"), o => o.qstatus || "Waiting for Qikink update"),
      section("On the way", "Picked up by the courier", orders.filter(o => o.stage === "shipped"), o => [o.courier, o.awb ? "AWB " + o.awb : "", o.qstatus].filter(Boolean).join(" · ")),
      section("Problems", "Returning to Qikink (RTO): contact the customer", orders.filter(o => o.stage === "rto"), o => o.qstatus));
  }

  /* ---------------- claims ---------------- */
  async function viewClaims(_, fresh) {
    const { claims } = await load("claims", fresh);
    let show = "open";
    const box = h("div", { class: "stack" });
    const seg = h("div", { class: "seg", role: "group", "aria-label": "Filter claims" });
    const paint = () => {
      const list = claims.filter(c => show === "all" || c.status === "Under review");
      seg.replaceChildren(...[["open", `Under review (${claims.filter(c => c.status === "Under review").length})`], ["all", "All"]].map(([k, l]) =>
        h("button", { type: "button", "aria-pressed": String(k === show), text: l, on: { click: () => { show = k; paint(); } } })));
      box.replaceChildren(...(list.length ? list.map(claimCard) : [h("div", { class: "card" }, h("p", { class: "empty", text: show === "open" ? "✓ No claims waiting." : "No claims yet." }))]));
    };
    paint();
    return h("div", {}, h("div", { class: "filters" }, seg), box);
  }
  function claimCard(c) {
    const open = c.status === "Under review";
    const st = open ? chip("open", "Under review") : /^Approved/.test(c.status) ? chip("done", c.status) : chip("no", c.status);
    const note = h("textarea", { class: "input", placeholder: "Note for the customer (needed when rejecting)", maxlength: "500" });
    const decide = approve => modal({
      title: (approve ? "Approve " : "Reject ") + c.no + "?",
      text: approve
        ? `The customer gets an email that their ${c.wants.toLowerCase()} is on its way. Then ${c.wants === "Refund" ? "refund the payment in Razorpay" : "place the replacement on Qikink"}.`
        : "The customer gets an email with your note and the returns policy.",
      body: approve ? h("ul", { class: "checklist" }, h("li", { text: "Video starts with the sealed parcel and shows the problem" }), h("li", { text: "Claim raised on Qikink too, within 7 days of delivery" })) : null,
      ok: approve ? "Approve and email" : "Reject and email", danger: !approve,
      onOk: () => api("decideClaim", { claim: c.no, approve, note: note.value })
    }).then(v => { if (v) { cache.delete("claims"); cache.delete("overview"); toast(approve ? "Approved · customer emailed" : "Rejected · customer emailed"); render(true); } });
    const video = safeUrl(c.video), photos = safeUrl(c.photos);
    return h("article", { class: "card ticket" },
      h("div", { class: "top" }, h("b", { text: c.no }), st, h("span", { class: "chip muted", text: c.reason }), h("span", { class: "when", text: ago(c.time) })),
      h("p", { class: "meta" }, "Order ", h("a", { href: "#order/" + encodeURIComponent(c.order), text: c.order }), ` · ${c.name} · wants a ${c.wants.toLowerCase()}`),
      c.received ? h("p", { class: "meta", text: "Received instead: " + c.received }) : null,
      h("p", { text: c.details }),
      h("div", { class: "proof" },
        video ? h("a", { class: "btn small", href: video, target: "_blank", rel: "noopener noreferrer" }, "Unboxing video ", icon("i-ext", 14)) : h("span", { class: "chip no", text: "No video link" }),
        photos ? h("a", { class: "btn small", href: photos, target: "_blank", rel: "noopener noreferrer" }, "Photos ", icon("i-ext", 14)) : null,
        h("a", { class: "btn small ghost", href: "mailto:" + c.email + "?subject=" + encodeURIComponent("Your claim " + c.no), text: "Email customer" })),
      c.note ? h("div", { class: "reply", text: "Your decision note: " + c.note }) : null,
      open ? h("div", { class: "decide" }, note, h("div", { class: "btns" },
        h("button", { type: "button", class: "btn primary small", text: `Approve ${c.wants.toLowerCase()}`, on: { click: () => decide(true) } }),
        h("button", { type: "button", class: "btn danger small", text: "Reject", on: { click: () => decide(false) } }))) : null);
  }

  /* ---------------- messages ---------------- */
  async function viewMessages(_, fresh) {
    const { queries } = await load("queries", fresh);
    let show = "open";
    const box = h("div", { class: "stack" });
    const seg = h("div", { class: "seg", role: "group", "aria-label": "Filter messages" });
    const paint = () => {
      const list = queries.filter(q => show === "all" || q.status === "Open");
      seg.replaceChildren(...[["open", `Open (${queries.filter(q => q.status === "Open").length})`], ["all", "All"]].map(([k, l]) =>
        h("button", { type: "button", "aria-pressed": String(k === show), text: l, on: { click: () => { show = k; paint(); } } })));
      box.replaceChildren(...(list.length ? list.map(queryCard) : [h("div", { class: "card" }, h("p", { class: "empty", text: show === "open" ? "✓ No unanswered messages." : "No messages yet. They come from the Contact page." }))]));
    };
    paint();
    return h("div", {}, h("div", { class: "filters" }, seg), box);
  }
  function queryCard(q) {
    const st = q.status === "Open" ? chip("open", "Open") : q.status === "Replied" ? chip("paid", "Replied") : chip("muted", q.status);
    const text = h("textarea", { class: "input", placeholder: `Reply to ${q.name.split(" ")[0]}… (sent from OONVALE by email)`, maxlength: "4000" });
    const send = async (btn, close) => {
      if (text.value.trim().length < 2) { toast("Write a reply first", true); return; }
      btn.disabled = true;
      try { await api("replyQuery", { query: q.no, text: text.value.trim(), close }); cache.delete("queries"); cache.delete("overview"); toast("Reply sent"); render(true); }
      catch (ex) { toast(ex.message, true); btn.disabled = false; }
    };
    const closeOnly = async btn => {
      btn.disabled = true;
      try { await api("closeQuery", { query: q.no }); cache.delete("queries"); cache.delete("overview"); toast("Closed"); render(true); }
      catch (ex) { toast(ex.message, true); btn.disabled = false; }
    };
    const ph = String(q.phone || "").replace(/\D/g, "").slice(-10);
    return h("article", { class: "card ticket" },
      h("div", { class: "top" }, h("b", { text: q.no }), st, h("span", { class: "chip muted", text: q.topic }), h("span", { class: "when", text: ago(q.time) })),
      h("p", { class: "meta" }, h("b", { text: q.name }), " · ", h("a", { href: "mailto:" + q.email, text: q.email }),
        ph ? [" · ", h("a", { href: `https://wa.me/91${ph}`, target: "_blank", rel: "noopener noreferrer", text: "WhatsApp" })] : null,
        q.order ? [" · order ", h("a", { href: "#order/" + encodeURIComponent(q.order), text: q.order })] : null),
      h("p", { text: q.message }),
      q.reply ? h("div", { class: "reply", text: "You replied" + (q.repliedAt ? " " + ago(q.repliedAt) : "") + ":\n" + q.reply }) : null,
      q.status !== "Closed" ? h("div", { class: "decide" }, text, h("div", { class: "btns" },
        h("button", { type: "button", class: "btn primary small", text: "Send reply", on: { click: e => send(e.currentTarget, false) } }),
        h("button", { type: "button", class: "btn small", text: "Send and close", on: { click: e => send(e.currentTarget, true) } }),
        h("button", { type: "button", class: "btn ghost small", text: "Close without reply", on: { click: e => closeOnly(e.currentTarget) } }))) : null);
  }

  /* ---------------- ratings & reviews ---------------- */
  async function viewReviews(_, fresh) {
    const { reviews } = await load("reviews", fresh);
    const live = reviews.filter(r => r.status === "Live");
    const avg = live.length ? live.reduce((a, r) => a + r.stars, 0) / live.length : 0;
    let show = reviews.some(r => r.photoStatus === "Pending") ? "photos" : "all", prod = "";
    const box = h("div", { class: "stack" });
    const seg = h("div", { class: "seg", role: "group", "aria-label": "Filter reviews" });
    const names = [...new Map(reviews.map(r => [r.product, r.productName])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
    const pick = h("select", { class: "input", "aria-label": "Product", on: { change: e => { prod = e.target.value; paint(); } } },
      h("option", { value: "", text: "All products" }), names.map(([v, n]) => h("option", { value: v, text: n })));
    const paint = () => {
      const want = r => show === "all" || (show === "photos" ? r.photoStatus === "Pending" : show === "low" ? r.stars <= 2 && r.status === "Live" : r.status === "Hidden");
      const list = reviews.filter(r => want(r) && (!prod || r.product === prod));
      const pending = reviews.filter(r => r.photoStatus === "Pending").length;
      seg.replaceChildren(...[["all", `All (${reviews.length})`], ...(pending || show === "photos" ? [["photos", `Photos to check (${pending})`]] : []), ["low", `1–2 ★ (${reviews.filter(r => r.stars <= 2 && r.status === "Live").length})`], ["hidden", `Hidden (${reviews.filter(r => r.status === "Hidden").length})`]].map(([k, l]) =>
        h("button", { type: "button", "aria-pressed": String(k === show), text: l, on: { click: () => { show = k; paint(); } } })));
      box.replaceChildren(...(list.length ? list.map(reviewCard) : [h("div", { class: "card" }, h("p", { class: "empty", text: reviews.length ? "Nothing here." : "No ratings yet. Buyers rate from the product page or the Track page once their order is delivered." }))]));
    };
    paint();
    return h("div", {},
      h("div", { class: "tiles" }, tile("Average", live.length ? avg.toFixed(1) + " ★" : "–", "live ratings"), tile("Ratings", num(live.length)),
        tile("With a review", num(live.filter(r => r.text).length)), tile("Last 7 days", num(reviews.filter(r => Date.now() - D(r.time).getTime() < 7 * 86400000).length))),
      h("div", { class: "filters" }, seg, names.length > 1 ? pick : null,
        h("button", { type: "button", class: "btn primary small", text: "+ Add a review", on: { click: addReview } })), box);
  }
  // A review a customer gave in person: no order number, shown on the store as "Reviewed in person", no ₹100 code
  async function addReview() {
    let products;
    try { products = (await load("products")).products; } catch (ex) { return toast(ex.message, true); }
    products = products.slice().sort((a, b) => a.name.localeCompare(b.name));
    const lab = (t, el) => h("label", { class: "field" }, h("span", { text: t }), el);
    const prod = h("select", { class: "input", required: true }, h("option", { value: "", text: "Pick the product" }), products.map(p => h("option", { value: p.slug, text: p.name })));
    const colour = h("select", { class: "input" }, h("option", { value: "", text: "Not sure" }));
    prod.addEventListener("change", () => {
      const p = products.find(x => x.slug === prod.value);
      colour.replaceChildren(h("option", { value: "", text: "Not sure" }), ...(p ? p.colours.map(c => h("option", { value: c.code, text: c.name })) : []));
    });
    const size = h("select", { class: "input" }, h("option", { value: "", text: "Not sure" }), ["S", "M", "L", "XL", "XXL", "3XL"].map(z => h("option", { value: z, text: z })));
    const stars = h("select", { class: "input" }, [5, 4, 3, 2, 1].map(n => h("option", { value: String(n), text: "★".repeat(n) + "☆".repeat(5 - n) + "  (" + n + ")" })));
    const name = h("input", { class: "input", maxlength: "40", placeholder: "First name is enough", autocomplete: "off" });
    const text = h("textarea", { class: "input", rows: "4", maxlength: "1000", placeholder: "What they said, in their words" });
    const ok = h("input", { type: "checkbox" });
    const body = h("div", { class: "stack" },
      lab("Product", prod), h("div", { class: "form-grid" }, lab("Colour", colour), lab("Size", size)),
      lab("Stars", stars), lab("Customer's name", name), lab("Review (optional)", text),
      h("label", { class: "check" }, ok, h("span", { text: "This customer bought and wore it, and gave me this review themselves. I'm writing down what they said." })),
      h("p", { class: "hint", text: "It shows on the store as \"Reviewed in person\", not \"Verified buyer\", and earns no ₹100 code." }));
    const res = await modal({ title: "Add a review given in person", body, ok: "Add review", onOk: async () => {
      if (!prod.value) throw new Error("Pick the product.");
      if (!name.value.trim()) throw new Error("Add the customer's name.");
      if (!ok.checked) throw new Error("Tick the box to confirm the customer gave you this review.");
      return api("addReview", { product: prod.value, colour: colour.value, size: size.value, stars: Number(stars.value), name: name.value.trim(), text: text.value, confirm: true });
    } });
    if (res && res.review) { cache.delete("reviews"); toast("Review " + res.review + " is on the store"); render(true); }
  }
  function reviewCard(r) {
    const set = async (btn, showIt) => {
      btn.disabled = true;
      try { await api("setReview", { review: r.no, show: showIt }); cache.delete("reviews"); toast(showIt ? "Shown on the store again" : "Hidden from the store"); render(true); }
      catch (ex) { toast(ex.message, true); btn.disabled = false; }
    };
    const photosSet = async (btn, approve) => {
      if (!approve && !confirm("Remove these photos? They are deleted and can't be shown again.")) return;
      btn.disabled = true;
      try { const res = await api("reviewPhotos", { review: r.no, approve }); cache.delete("reviews");
        toast(approve ? "Photos are on the store" + (res && res.code && res.code !== "error" ? " · ₹100 code " + res.code + " emailed to the buyer" : "") : "Photos removed"); render(true); }
      catch (ex) { toast(ex.message, true); btn.disabled = false; }
    };
    return h("article", { class: "card ticket" + (r.status === "Hidden" ? " dim" : "") },
      h("div", { class: "top" }, h("b", { class: "stars-txt", text: "★".repeat(r.stars) + "☆".repeat(5 - r.stars) }),
        r.status === "Hidden" ? chip("muted", "Hidden") : chip(r.stars >= 4 ? "delivered" : r.stars === 3 ? "printing" : "rto", r.stars + " ★"),
        h("span", { class: "when", text: ago(r.time) })),
      h("p", { class: "meta" }, h("a", { href: "#product/" + encodeURIComponent(r.product), text: r.productName }),
        [r.colour, r.size].filter(Boolean).length ? " · " + [r.colour, r.size].filter(Boolean).join(" · ") : "",
        " · ", h("b", { text: r.name }), r.order ? [" · order ", h("a", { href: "#order/" + encodeURIComponent(r.order), text: r.order })] : [" · ", chip("muted", "In person")], " · " + r.no),
      r.text ? h("p", { text: r.text }) : h("p", { class: "empty", text: "No written review, stars only." }),
      r.photos && r.photos.length ? h("div", { class: "rv-photos" },
        r.photos.map(([sm, big], i) => h("a", { href: big, target: "_blank", rel: "noopener noreferrer", "aria-label": "Open photo " + (i + 1) },
          h("img", { src: sm, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }))),
        h("span", { class: "rv-photo-state" }, r.photoStatus === "Pending" ? chip("printing", "Photos waiting for you") : r.photoStatus === "Approved" ? chip("delivered", "Photos on store") : null)) : null,
      h("div", { class: "btns" },
        r.photoStatus === "Pending" ? [
          h("button", { type: "button", class: "btn primary small", text: "Approve photos", on: { click: e => photosSet(e.currentTarget, true) } }),
          h("button", { type: "button", class: "btn small", text: "Reject photos", on: { click: e => photosSet(e.currentTarget, false) } })] : null,
        r.photoStatus === "Approved" ? h("button", { type: "button", class: "btn ghost small", text: "Remove photos", on: { click: e => photosSet(e.currentTarget, false) } }) : null,
        r.status === "Hidden"
        ? h("button", { type: "button", class: "btn small", text: "Show on store", on: { click: e => set(e.currentTarget, true) } })
        : h("button", { type: "button", class: "btn ghost small", text: "Hide from store", title: "For spam, abuse or personal details", on: { click: e => set(e.currentTarget, false) } }),
        h("a", { class: "btn ghost small", href: `${STORE}/shop/${encodeURIComponent(r.product)}/#reviews`, target: "_blank", rel: "noopener noreferrer", text: "See on store" })));
  }

  /* ---------------- assistant: a chat panel on every page (button in the corner) ---------------- */
  const chatLog = [];   // [{role, content}] for this tab only
  let chatPanel, chatFab;
  function mountChat() {
    if (chatPanel) return;
    chatFab = h("button", { type: "button", class: "chat-fab", "aria-label": "Open assistant", title: "Assistant", on: { click: openChat } }, icon("i-chat", 24));
    const close = h("button", { type: "button", class: "icon-btn", "aria-label": "Close assistant", on: { click: closeChat } }, h("span", { "aria-hidden": "true", text: "✕" }));
    chatPanel = h("aside", { class: "chat-panel", role: "dialog", "aria-label": "Assistant", hidden: true },
      h("div", { class: "chat-head" }, h("b", { text: "Assistant" }), close), buildChat());
    document.body.append(chatFab, chatPanel);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && chatPanel && !chatPanel.hidden) closeChat(); });
  }
  function openChat() { mountChat(); chatPanel.hidden = false; chatFab.hidden = true; document.body.classList.add("chat-open"); setTimeout(() => ($("textarea", chatPanel) || chatPanel).focus(), 30); }
  function closeChat() { if (!chatPanel) return; chatPanel.hidden = true; chatFab.hidden = false; document.body.classList.remove("chat-open"); }
  function buildChat() {
    const list = h("div", { class: "chat-log", role: "log", "aria-live": "polite" });
    const input = h("textarea", { class: "input", rows: "2", maxlength: "1000", placeholder: "Poochhiye… jaise “aaj kitne orders aaye?”", "aria-label": "Message" });
    const send = h("button", { type: "submit", class: "btn primary", text: "Send" });
    const bubble = (role, text, extra) => h("div", { class: "msg " + role }, h("p", { text }), extra || null);
    const paint = () => { list.replaceChildren(...(chatLog.length ? chatLog.map(m => bubble(m.role, m.content)) :
      [h("p", { class: "empty", text: "Store ke orders, products, reviews, messages aur claims ke baare me poochhiye. Badlav (review chhupana, message ka jawab…) se pehle aapse Confirm maanga jayega." })])); list.scrollTop = list.scrollHeight; };
    const post = async (path, body) => {
      const s = session();
      const r = await fetch(ASSIST + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: s && s.token, ...body }) });
      const j = await r.json();
      if (j.auth === false) { signOut(true); throw new Error(j.error || "Please sign in again."); }
      return j;
    };
    const confirmCard = p => {
      const argsText = Object.entries(p.args || {}).map(([k, v]) => k + ": " + (typeof v === "string" ? v : JSON.stringify(v))).join("\n");
      const card = h("div", { class: "msg assistant pending" }, h("p", {}, h("b", { text: p.title || p.tool })), h("pre", { text: argsText }));
      const yes = h("button", { type: "button", class: "btn primary small", text: "Confirm" });
      const no = h("button", { type: "button", class: "btn ghost small", text: "Cancel" });
      no.onclick = () => { chatLog.push({ role: "assistant", content: "Theek hai, kuch nahi badla." }); paint(); };
      yes.onclick = async () => {
        yes.disabled = no.disabled = true;
        try { const r = await post("/confirm", { tool: p.tool, args: p.args }); cache.clear(); if (r.ok) render(true);
          chatLog.push({ role: "assistant", content: r.ok ? "Ho gaya: " + (p.title || p.tool) + (r.code ? " · ₹100 code " + r.code + " buyer ko email hua" : "") + "." : "Nahi hua: " + (r.error || "error") }); }
        catch (ex) { chatLog.push({ role: "assistant", content: "Nahi hua: " + ex.message }); }
        paint();
      };
      card.append(h("div", { class: "btns" }, yes, no));
      return card;
    };
    const ask = async text => {
      text = text.trim(); if (!text) return;
      chatLog.push({ role: "user", content: text }); input.value = ""; paint();
      const wait = bubble("assistant", "Soch raha hoon…"); wait.classList.add("dim"); list.append(wait); list.scrollTop = list.scrollHeight;
      send.disabled = true;
      try {
        const j = await post("", { messages: chatLog });
        wait.remove();
        if (!j.ok) chatLog.push({ role: "assistant", content: j.error || "Kuch gadbad ho gayi." });
        else if (j.reply) chatLog.push({ role: "assistant", content: j.reply });
        paint();
        if (j.ok && j.pending) { list.append(confirmCard(j.pending)); list.scrollTop = list.scrollHeight; }
      } catch (ex) { wait.remove(); chatLog.push({ role: "assistant", content: "Nahi ho paaya: " + ex.message }); paint(); }
      send.disabled = false; input.focus();
    };
    input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(input.value); } });
    const form = h("form", { class: "chat-form", on: { submit: e => { e.preventDefault(); ask(input.value); } } }, input, send);
    const chips = h("div", { class: "quick" }, ["Aaj ka overview", "Pichhle 7 din ke top products", "Kaunse review photos pending hain?", "Kaunse messages ka jawab baaki hai?"].map(t =>
      h("button", { type: "button", class: "btn small", text: t, on: { click: () => ask(t) } })));
    paint();
    return h("div", { class: "chat" }, chips, list, form,
      h("p", { class: "sub", text: "Free AI (Cloudflare Workers AI, din ki limit ke saath). Jawab galat ho sakte hain: zaroori baat order/page par check kar lein." }));
  }

  /* ---------------- saved bags: shoppers who left a mobile number after adding to bag ---------------- */
  async function viewCarts(_, fresh) {
    const { carts } = await load("carts", fresh);
    const open = carts.filter(c => c.status === "Saved");
    const wa = c => "https://wa.me/91" + c.phone + "?text=" + encodeURIComponent("Hi! Aapka OONVALE bag save hai. Jab chahein yahan se order kar sakte hain: " + STORE + "/bag/ (is number se bag wapas aa jayega).");
    const card = c => h("article", { class: "card ticket" },
      h("div", { class: "top" }, h("b", { text: "+91 " + c.phone }), c.status === "Ordered" ? chip("delivered", "Ordered " + c.order) : chip("printing", "Not ordered yet"),
        h("span", { class: "when", text: ago(c.updated || c.time) })),
      h("p", { text: c.items }), h("p", { class: "meta", text: "Bag value " + inr(c.value) }),
      c.status === "Saved" ? h("div", { class: "btns" }, h("a", { class: "btn small", href: wa(c), target: "_blank", rel: "noopener noreferrer", text: "WhatsApp" }),
        h("a", { class: "btn ghost small", href: "tel:+91" + c.phone, text: "Call" })) : null);
    return h("div", {},
      h("div", { class: "tiles" }, tile("Saved bags", num(carts.length)), tile("Not ordered yet", num(open.length)), tile("Value waiting", inrShort(open.reduce((a, c) => a + c.value, 0)))),
      h("p", { class: "sub", text: "Shoppers who chose to save their bag with their mobile number. Message them once, politely; don't add them to lists or ads." }),
      h("div", { class: "stack" }, carts.length ? carts.map(card) : h("div", { class: "card" }, h("p", { class: "empty", text: "No saved bags yet." }))));
  }

  /* ---------------- waitlist ---------------- */
  async function viewWaitlist(_, fresh) {
    const { waitlist } = await load("waitlist", fresh);
    const emails = waitlist.filter(w => w.type === "email"), wa = waitlist.filter(w => w.type !== "email");
    const csv = () => {
      const esc = v => /[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v;
      const body = ["Time,Name,Contact,Type", ...waitlist.map(w => [w.time, w.name, w.contact, w.type].map(esc).join(","))].join("\n");
      const url = URL.createObjectURL(new Blob([body], { type: "text/csv" }));
      const a = h("a", { href: url, download: `oonvale-waitlist-${ENV.name}.csv` }); document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    };
    return h("div", {},
      h("div", { class: "tiles" }, tile("Sign-ups", num(waitlist.length)), tile("By email", num(emails.length)), tile("By WhatsApp", num(wa.length)),
        tile("Last 7 days", num(waitlist.filter(w => Date.now() - D(w.time).getTime() < 7 * 86400000).length))),
      h("div", { class: "actions" },
        h("button", { type: "button", class: "btn small", text: "Copy all emails", on: { click: () => navigator.clipboard.writeText(emails.map(w => w.contact).join(", ")).then(() => toast(emails.length + " emails copied")) } }),
        h("button", { type: "button", class: "btn small", text: "Download CSV", on: { click: csv } })),
      h("section", { class: "card flush" }, waitlist.length ? h("table", { class: "data" },
        h("thead", {}, h("tr", {}, h("th", { text: "Name" }), h("th", { text: "Contact" }), h("th", { text: "Joined" }))),
        h("tbody", {}, waitlist.map(w => h("tr", {}, h("td", { text: w.name || "–" }), h("td", { text: w.contact }), h("td", { text: fmtDate(w.time) }))))) : h("p", { class: "empty", text: "No sign-ups yet." })));
  }

  /* ---------------- products: views, add to bag, sales ---------------- */
  async function viewProducts(_, fresh) {
    const d = await load("products", fresh);
    let range = store.get("oonvale-dash-range") || "30";
    let cat = store.get("oonvale-dash-pcat") || "all";
    let sort = store.get("oonvale-dash-psort") || "views";
    const wrap = h("div", {});
    const pct = (a, b) => b ? Math.round(a / b * 100) + "%" : "–";
    const paint = () => {
      const now = new Date(), day = 86400000;
      const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const from = rangeFrom(range, now);
      const stats = new Map(d.products.map(p => [p.slug, { p, views: 0, adds: 0, viewers: new Set(), adders: new Set(), sold: 0, revenue: 0 }]));
      const places = new Map(), states = new Map();
      d.events.forEach(([t, isAdd, slug, v, , , , , , city, state, country]) => {
        const s = stats.get(slug); if (!s || t < from) return;
        if (cat !== "all" && s.p.category !== cat) return;
        if (isAdd) { s.adds++; s.adders.add(v); } else { s.views++; s.viewers.add(v); }
        addPlace(places, city, state, country, isAdd ? "add" : "view", v);
        addPlace(states, "", state, country, isAdd ? "add" : "view", v);
      });
      d.sales.forEach(([t, slug, q, amt]) => { const s = stats.get(slug); if (s && t >= from) { s.sold += q; s.revenue += amt; } });
      let rows = [...stats.values()].filter(s => cat === "all" || s.p.category === cat);
      const key = { views: s => s.views, adds: s => s.adds, rate: s => s.viewers.size ? s.adders.size / s.viewers.size : -1, sold: s => s.sold, revenue: s => s.revenue }[sort];
      rows.sort((a, b) => key(b) - key(a) || b.views - a.views || a.p.no.localeCompare(b.p.no));
      const sum = f => rows.reduce((a, s) => a + f(s), 0);
      const allViewers = new Set(), allAdders = new Set();
      rows.forEach(s => { s.viewers.forEach(v => allViewers.add(v)); s.adders.forEach(v => allAdders.add(v)); });

      const segBtns = RANGES.map(([k, l]) => h("button", { type: "button", "aria-pressed": String(k === range), text: l, on: { click: () => { range = k; store.set("oonvale-dash-range", k); paint(); } } }));
      const cats = [["all", "All"]].concat(d.categories.map(c => [c.slug, c.name]));
      const catSel = h("select", { class: "select", "aria-label": "Category", on: { change: e => { cat = e.target.value; store.set("oonvale-dash-pcat", cat); paint(); } } },
        cats.map(([k, l]) => h("option", { value: k, text: l, ...(k === cat ? { selected: "" } : {}) })));
      const th = (k, label, cls) => h("th", { class: "r sortable" + (cls ? " " + cls : ""), "aria-sort": sort === k ? "descending" : "none" },
        h("button", { type: "button", text: label + (sort === k ? " ↓" : ""), on: { click: () => { sort = k; store.set("oonvale-dash-psort", k); paint(); } } }));
      const top = [...rows].sort((a, b) => b.views - a.views).filter(s => s.views).slice(0, 6).map(s => ({ label: s.p.name, value: s.views }));
      const topAdds = [...rows].sort((a, b) => b.adds - a.adds).filter(s => s.adds).slice(0, 6).map(s => ({ label: s.p.name, value: s.adds }));

      wrap.replaceChildren(
        h("div", { class: "filters" }, h("div", { class: "seg", role: "group", "aria-label": "Date range" }, segBtns), catSel),
        h("div", { class: "tiles" },
          tile("Product views", num(sum(s => s.views)), `${num(allViewers.size)} visitor${allViewers.size === 1 ? "" : "s"}`),
          tile("Added to bag", num(sum(s => s.adds)), `${num(allAdders.size)} visitor${allAdders.size === 1 ? "" : "s"}`),
          tile("Add-to-bag rate", pct(allAdders.size, allViewers.size), "Visitors who added something"),
          tile("Sold", num(sum(s => s.sold)), inr(sum(s => s.revenue)) + " from paid orders")),
        h("div", { class: "grid g-2" },
          h("section", { class: "card" }, h("h2", { text: "Most viewed" }), h("p", { class: "sub", text: "Times a product page was opened" }), h("div", { class: "mt" }, hbars(top))),
          h("section", { class: "card" }, h("h2", { text: "Most added to bag" }), h("p", { class: "sub", text: "Add to bag clicks" }), h("div", { class: "mt" }, hbars(topAdds)))),
        h("section", { class: "card flush mt" }, h("div", { class: "table-scroll" }, h("table", { class: "data products" },
          h("thead", {}, h("tr", {}, h("th", { text: "Product" }), th("views", "Views"), th("adds", "Added"), th("rate", "Add rate", "hide-s"), th("sold", "Sold"), th("revenue", "Revenue", "hide-s"))),
          h("tbody", {}, rows.map(s => h("tr", {},
            h("td", {}, h("a", { class: "prod", href: "#product/" + encodeURIComponent(s.p.slug), title: "See every view, where it came from, and what happened next" },
              h("img", { src: STORE + s.p.img, alt: "", width: "40", height: "50", loading: "lazy" }),
              h("span", {}, h("b", { text: s.p.name }), h("span", { class: "sub", text: `${s.p.no} · ${s.p.style} · ${inr(s.p.price)}` })))),
            h("td", { class: "r", text: num(s.views) }),
            h("td", { class: "r", text: num(s.adds) }),
            h("td", { class: "r hide-s", text: pct(s.adders.size, s.viewers.size) }),
            h("td", { class: "r", text: num(s.sold) }),
            h("td", { class: "r hide-s", text: s.revenue ? inr(s.revenue) : "–" }))))))),
        h("div", { class: "grid g-2" }, placesCard("Views by state", states), placesCard("Views by city", places, PLACE_NOTE)),
        h("p", { class: "sub mt", text: "Tap a product to see every view, where it came from (UTM source), and which views led to add to bag or a purchase. A view is counted once per visitor per product every 30 minutes. Add rate = visitors who added it ÷ visitors who opened it. Your own visits count too." })
      );
    };
    paint();
    return wrap;
  }

  /* ---------------- one product: every view, its source, and what it led to ---------------- */
  const placeName = (city, state, country) => {
    if (!city && !state) return country && country !== "India" ? country : "Not recorded";
    return [city, state].filter(Boolean).join(", ") + (country && country !== "India" ? " · " + country : "");
  };
  // places table: rows of { label, views, visitors:Set, adds }
  const placesCard = (title, list, note) => {
    const rows = [...list.values()].sort((a, b) => b.views - a.views || b.adds - a.adds);
    return h("section", { class: "card flush mt" }, h("h2", { class: "pad", text: title }),
      rows.length ? h("div", { class: "table-scroll" }, h("table", { class: "data" },
        h("thead", {}, h("tr", {}, h("th", { text: "Place" }), h("th", { class: "r", text: "Views" }), h("th", { class: "r hide-s", text: "Visitors" }), h("th", { class: "r", text: "Added" }))),
        h("tbody", {}, rows.slice(0, 50).map(r => h("tr", {},
          h("td", { text: r.label }), h("td", { class: "r", text: num(r.views) }), h("td", { class: "r hide-s", text: num(r.visitors.size) }), h("td", { class: "r", text: num(r.adds) })))))) :
        h("p", { class: "empty", text: "No views in this period." }),
      note ? h("p", { class: "sub pad", text: note }) : null);
  };
  const PLACE_NOTE = "Place is worked out from the visitor's internet address, so it's approximate: mobile data often shows a nearby big city (for example Jaipur or Delhi). Views before 26 Dec 2026 show 'Not recorded'.";
  const addPlace = (map, city, state, country, kind, v) => {
    const label = placeName(city, state, country);
    if (!map.has(label)) map.set(label, { label, views: 0, visitors: new Set(), adds: 0 });
    const r = map.get(label);
    if (kind === "add") r.adds++; else { r.views++; r.visitors.add(v); }
  };
  const SRC_LABEL = { direct: "Direct", "": "Not recorded" };
  const srcName = (src, med) => (SRC_LABEL[src] !== undefined ? SRC_LABEL[src] : src) + (med ? " · " + med : "");
  async function viewProduct(slug, fresh) {
    const d = await load("products", fresh);
    const p = d.products.find(x => x.slug === slug);
    if (!p) return h("div", { class: "card" }, h("p", { text: "This product isn't in the catalogue any more." }), h("a", { class: "btn small mt", href: "#products", text: "All products" }));
    let range = store.get("oonvale-dash-range") || "30";
    let srcFilter = "all";
    const wrap = h("div", {});
    const WINDOW = 7 * 86400000;                 // a view gets credit for an add or a purchase up to 7 days later
    const pct = (a, b) => b ? Math.round(a / b * 100) + "%" : "–";
    const colourName = code => { const c = (p.colours || []).find(x => x.code === code); return c ? c.name : code; };

    // views of this product, each with what the same visitor did next (before their next view, within 7 days)
    const views = [], adds = [], sales = d.sales.filter(x => x[1] === slug);
    d.events.filter(e => e[2] === slug).forEach(([t, isAdd, , v, src, med, cmp, col, size, city, state, country]) =>
      (isAdd ? adds : views).push({ t, v, src, med, cmp, col, size, place: placeName(city || "", state || "", country || "") }));
    views.sort((a, b) => a.t - b.t);
    const byVisitor = new Map();
    views.forEach(x => { if (!byVisitor.has(x.v)) byVisitor.set(x.v, []); byVisitor.get(x.v).push(x); });
    byVisitor.forEach(list => list.forEach((x, i) => { x.until = Math.min(list[i + 1] ? list[i + 1].t : Infinity, x.t + WINDOW); }));
    views.forEach(x => {
      x.add = adds.filter(a => a.v === x.v && a.t >= x.t && a.t < x.until).sort((a, b) => a.t - b.t)[0] || null;
      x.sale = sales.filter(sl => sl[4] && sl[4] === x.v && sl[0] >= x.t && sl[0] < x.until).sort((a, b) => a[0] - b[0])[0] || null;
    });

    const paint = () => {
      const now = new Date(), day = 86400000;
      const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const from = rangeFrom(range, now);
      const inRange = views.filter(x => x.t >= from);
      const addsIn = adds.filter(a => a.t >= from), salesIn = sales.filter(x => x[0] >= from);

      // by source: views, visitors, adds and purchases (an add or a sale is credited to its own source)
      const src = new Map();
      const row = (s0, m0) => { const k = s0 + "|" + m0; if (!src.has(k)) src.set(k, { src: s0, med: m0, views: 0, visitors: new Set(), adds: 0, bought: 0, revenue: 0 }); return src.get(k); };
      inRange.forEach(x => { const r = row(x.src, x.med); r.views++; r.visitors.add(x.v); });
      addsIn.forEach(a => { row(a.src, a.med).adds++; });
      salesIn.forEach(x => { const r = row(x[6], x[7]); r.bought += x[2]; r.revenue += x[3]; });
      const srcRows = [...src.values()].sort((a, b) => b.views - a.views || b.adds - a.adds);
      const pl = new Map();
      inRange.forEach(x => { if (!pl.has(x.place)) pl.set(x.place, { label: x.place, views: 0, visitors: new Set(), adds: 0 }); const r = pl.get(x.place); r.views++; r.visitors.add(x.v); });
      addsIn.forEach(a => { if (!pl.has(a.place)) pl.set(a.place, { label: a.place, views: 0, visitors: new Set(), adds: 0 }); pl.get(a.place).adds++; });

      const shown = inRange.filter(x => srcFilter === "all" || (x.src + "|" + x.med) === srcFilter).slice().reverse();
      const visitors = new Set(inRange.map(x => x.v)), adders = new Set(addsIn.map(a => a.v));

      const segBtns = RANGES.map(([k, l]) => h("button", { type: "button", "aria-pressed": String(k === range), text: l, on: { click: () => { range = k; store.set("oonvale-dash-range", k); srcFilter = "all"; paint(); } } }));
      const srcSel = h("select", { class: "select", "aria-label": "Source", on: { change: e => { srcFilter = e.target.value; paint(); } } },
        [h("option", { value: "all", text: "All sources" })].concat(srcRows.filter(r => r.views).map(r => {
          const k = r.src + "|" + r.med; return h("option", { value: k, text: srcName(r.src, r.med) + " (" + r.views + ")", ...(k === srcFilter ? { selected: "" } : {}) });
        })));

      const outcome = x => {
        const bits = [];
        if (x.sale) bits.push(h("a", { href: "#order/" + encodeURIComponent(x.sale[5]) }, chip("done", "Bought · " + x.sale[5])));
        if (x.add) bits.push(chip("paid", "Added to bag" + (x.add.col ? " · " + colourName(x.add.col) : "") + (x.add.size ? " · " + x.add.size : "")));
        if (!bits.length) bits.push(chip("muted", "Only viewed"));
        return bits;
      };

      wrap.replaceChildren(
        h("section", { class: "card prod-head" },
          h("img", { src: STORE + p.img, alt: "", width: "64", height: "80" }),
          h("div", {}, h("h2", { text: p.name }), h("p", { class: "sub", text: `${p.no} · ${p.style} · ${inr(p.price)}` }),
            h("a", { class: "btn small mt", href: STORE + "/shop/" + p.slug + "/", target: "_blank", rel: "noopener noreferrer" }, "Open on store ", icon("i-ext", 14)))),
        h("div", { class: "filters mt" }, h("div", { class: "seg", role: "group", "aria-label": "Date range" }, segBtns), srcSel),
        h("div", { class: "tiles" },
          tile("Views", num(inRange.length), `${num(visitors.size)} visitor${visitors.size === 1 ? "" : "s"}`),
          tile("Added to bag", num(addsIn.length), pct(adders.size, visitors.size) + " of visitors"),
          tile("Bought", num(salesIn.reduce((a, x) => a + x[2], 0)), inr(salesIn.reduce((a, x) => a + x[3], 0))),
          tile("Top source", srcRows[0] ? srcName(srcRows[0].src, srcRows[0].med) : "–", srcRows[0] ? num(srcRows[0].views) + " views" : "")),
        h("section", { class: "card flush mt" }, h("h2", { class: "pad", text: "Where views came from" }),
          srcRows.length ? h("div", { class: "table-scroll" }, h("table", { class: "data" },
            h("thead", {}, h("tr", {}, h("th", { text: "Source · medium" }), h("th", { class: "r", text: "Views" }), h("th", { class: "r hide-s", text: "Visitors" }),
              h("th", { class: "r", text: "Added" }), h("th", { class: "r", text: "Bought" }), h("th", { class: "r hide-s", text: "Revenue" }))),
            h("tbody", {}, srcRows.map(r => h("tr", { class: "click", on: { click: () => { srcFilter = r.src + "|" + r.med; paint(); } } },
              h("td", { text: srcName(r.src, r.med) }), h("td", { class: "r", text: num(r.views) }), h("td", { class: "r hide-s", text: num(r.visitors.size) }),
              h("td", { class: "r", text: num(r.adds) }), h("td", { class: "r", text: num(r.bought) }), h("td", { class: "r hide-s", text: r.revenue ? inr(r.revenue) : "–" })))))) :
            h("p", { class: "empty", text: "No views in this period." })),
        placesCard("Where viewers are", pl, PLACE_NOTE),
        h("section", { class: "card flush mt" }, h("h2", { class: "pad", text: srcFilter === "all" ? "Every view" : "Views from " + srcName(...srcFilter.split("|")) }),
          shown.length ? h("div", { class: "table-scroll" }, h("table", { class: "data views" },
            h("thead", {}, h("tr", {}, h("th", { text: "When" }), h("th", { class: "hide-s", text: "Source" }), h("th", { class: "hide-s", text: "Campaign" }), h("th", { class: "hide-s", text: "Place" }), h("th", { text: "What happened" }))),
            h("tbody", {}, shown.slice(0, 300).map(x => h("tr", {},
              h("td", { class: "when" }, h("span", { text: fmtTime(x.t) }), h("span", { class: "show-s src", text: srcName(x.src, x.med) }),
                h("span", { class: "sub block", text: "Visitor " + x.v.slice(0, 6) }), h("span", { class: "show-s sub block", text: x.place })),
              h("td", { class: "hide-s", text: srcName(x.src, x.med) }),
              h("td", { class: "hide-s sub", text: x.cmp || "–" }),
              h("td", { class: "hide-s", text: x.place }),
              h("td", {}, h("div", { class: "chips" }, outcome(x)))))))) :
            h("p", { class: "empty", text: "No views in this period." })),
        h("p", { class: "sub mt", text: "Source is where the visitor came from: the link's utm_source and utm_medium, else the site that sent them, else Direct. It is kept for 30 days, so a visitor who came from an ad and comes back later still shows the ad. A view gets credit for an add to bag or a purchase by the same visitor before their next view of this product, up to 7 days later. Views before 24 Dec 2026 show 'Not recorded'." }),
        ...(shown.length > 300 ? [h("p", { class: "sub", text: "Showing the latest 300 views." })] : [])
      );
    };
    paint();
    return wrap;
  }

  /* ---------------- settings ---------------- */
  async function viewSettings(_, fresh) {
    const s = await load("health", fresh);
    const yes = (ok, good, bad) => chip(ok ? "done" : "no", ok ? good : bad);
    const me = (session() || {}).email || "";
    return h("div", { class: "grid g-2" },
      h("section", { class: "card" }, h("h2", { text: "This environment" }),
        h("dl", { class: "kv mt" },
          h("dt", { text: "Environment" }), h("dd", {}, envPill()),
          h("dt", { text: "Store" }), h("dd", {}, h("a", { href: STORE, target: "_blank", rel: "noopener noreferrer", text: STORE.replace("https://", "") })),
          h("dt", { text: "Payments" }), h("dd", {}, chip(s.razorpay === "live" ? "done" : s.razorpay === "test" ? "paid" : "no", "Razorpay " + s.razorpay)),
          h("dt", { text: "Qikink" }), h("dd", {}, chip(s.qikink === "live" ? "done" : "paid", s.qikink === "live" ? "Live" : "Sandbox")),
          h("dt", { text: "Auto-send to Qikink" }), h("dd", {}, yes(s.qikinkAuto, "On", "Off · send paid orders by hand")),
          h("dt", { text: "Missed-payment check" }), h("dd", {}, yes(s.paymentSync, "Every 10 min", "Off")),
          h("dt", { text: "Tracking sync" }), h("dd", {}, yes(s.trackingSync, "Hourly" + (s.lastTrackingSync ? " · last " + ago(s.lastTrackingSync) : ""), "Off")),
          h("dt", { text: "Invoices" }), h("dd", { text: `${s.invoicePrefix}/YY-YY/0001 · ${s.gstin ? "GSTIN " + s.gstin : "no GST (not registered)"}` }))),
      h("section", { class: "card" }, h("h2", { text: "Account" }),
        h("dl", { class: "kv mt" }, h("dt", { text: "Signed in as" }), h("dd", { text: me }), h("dt", { text: "Session" }), h("dd", { text: "Ends after 12 hours" })),
        h("p", { class: "sub mt", text: "To change the password or sign out every device: Google Sheet → Oonvale menu." }),
        h("div", { class: "quick" }, h("button", { type: "button", class: "btn small", "data-signout": "", text: "Sign out" })),
        h("h2", { class: "mt", text: "Shortcuts" }),
        h("div", { class: "quick" },
          h("a", { class: "btn small", href: "https://dashboard.razorpay.com/app/payments", target: "_blank", rel: "noopener noreferrer" }, "Razorpay ", icon("i-ext", 14)),
          h("a", { class: "btn small", href: "https://dashboard.qikink.com/allOrders", target: "_blank", rel: "noopener noreferrer" }, "Qikink orders ", icon("i-ext", 14)),
          h("a", { class: "btn small", href: "https://dashboard.qikink.com/products/returns", target: "_blank", rel: "noopener noreferrer" }, "Qikink returns ", icon("i-ext", 14)))));
  }
  function viewMore() {
    return h("div", { class: "card" }, h("ul", { class: "more-list" },
      h("li", {}, h("a", { href: "#shipping" }, icon("i-truck", 22), "Shipping")),
      h("li", {}, h("a", { href: "#products" }, icon("i-chart", 22), "Products")),
      h("li", {}, h("a", { href: "#reviews" }, icon("i-star", 22), "Reviews")),
      h("li", {}, h("a", { href: "#carts" }, icon("i-bag", 22), "Saved bags")),
      h("li", {}, h("a", { href: "#waitlist" }, icon("i-users", 22), "Waitlist")),
      h("li", {}, h("a", { href: "#settings" }, icon("i-gear", 22), "Settings")),
      h("li", {}, h("a", { href: STORE, target: "_blank", rel: "noopener noreferrer" }, icon("i-ext", 22), "Open store")),
      h("li", {}, h("button", { type: "button", "data-signout": "" }, icon("i-out", 22), "Sign out"))));
  }

  /* ---------------- boot ---------------- */
  let autoTimer;
  function start() {
    $("#login").hidden = true; $("#app").hidden = false; $("#login-error").hidden = true;
    mountChat();
    route(true);
    clearInterval(autoTimer);
    autoTimer = setInterval(() => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
      if (document.visibilityState === "visible" && $("#modal").hidden && !typing && ["overview", "orders", "claims", "messages", "shipping", "products", "reviews"].includes(current.name)) { cache.clear(); render(true); }
    }, 180000);
  }
  document.addEventListener("click", e => { if (e.target.closest("[data-signout]")) { e.preventDefault(); signOut(false); } });
  $("#refresh").addEventListener("click", () => { cache.clear(); render(true); });
  $("#back").addEventListener("click", () => { if (history.length > 1) history.back(); else location.hash = "#orders"; });
  window.addEventListener("hashchange", () => { if (session()) { route(false); $("#main").focus({ preventScroll: true }); window.scrollTo(0, 0); } });
  $$("[data-env]").forEach(el => { el.className = "env-pill " + ENV.name; el.textContent = ENV.name === "prod" ? "Live" : "Test"; });
  $("#store-link").href = STORE;
  initLogin();
  if (session()) start(); else $("#login").hidden = false;
})();
