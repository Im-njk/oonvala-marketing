/**
 * OONVALE store MCP server (Cloudflare Worker, free plan).
 *
 * Claude connects to   https://<worker>.workers.dev/mcp/<KEY>
 * The Worker keeps no secret of its own: it passes <KEY> on to the store's Google Apps Script backend,
 * which checks it against Script properties → MCP_KEY (make one from the sheet: Oonvale → "Make a new Claude (MCP) key").
 * Reading tools, plus tools that hide/show/delete reviews, approve review photos, answer messages, decide claims and add order notes.
 * Adding reviews is not offered here on purpose. Streamable HTTP transport, stateless, JSON responses (MCP 2025-06-18).
 */
const BACKEND = "https://script.google.com/macros/s/AKfycby4xE3SVf3R2bwMXBhmrq_06sBjystb1hC3DxqSJK8J8KfzIjZyJtuhZH5aTt4Unw0/exec";
const TEST_BACKEND = "https://script.google.com/macros/s/AKfycby2RsFZkEiOAYiUxpjIQRFl9XfmeTq7EW3MerebLbnHUmjAioOLr86g_1z8bSvbC5wMsg/exec";
const ORIGINS = { "https://oonvale.in": BACKEND, "https://test.oonvale.in": TEST_BACKEND };
const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";   // Workers AI, free daily allowance
const PROTOCOL = "2025-06-18";

const days = { type: "number", description: "Only the last N days (1–400). Leave out for all time." };
const TOOLS = [
  { name: "store_overview", op: "overview", title: "Store overview",
    description: "Orders by stage, paid line items (product, colour, size, qty, amount), waitlist sign-ups, and what needs attention now (paid orders not sent to Qikink, late shipments, RTOs, open claims and messages).",
    inputSchema: { type: "object", properties: { days } } },
  { name: "list_orders", op: "orders", title: "List orders",
    description: "Recent orders, newest first. Customer shown by first name, city and last 4 phone digits.",
    inputSchema: { type: "object", properties: { days,
      stage: { type: "string", enum: ["unpaid", "paid", "printing", "shipped", "delivered", "rto", "cancelled"], description: "Only orders at this stage." },
      limit: { type: "number", description: "Most orders to return (default 50, max 200)." } } } },
  { name: "get_order", op: "order", title: "Get one order",
    description: "Everything about one order by its number (like OV1001): items, payment, address, Qikink and courier status, history. Includes the customer's contact details.",
    inputSchema: { type: "object", properties: { no: { type: "string", description: "Order number, like OV1001." } }, required: ["no"] } },
  { name: "product_stats", op: "products", title: "Product stats",
    description: "Per product: page views, unique viewers, adds to bag, pieces sold, revenue and top viewer cities (approximate, from IP).",
    inputSchema: { type: "object", properties: { days } } },
  { name: "list_reviews", op: "reviews", title: "List reviews",
    description: "Ratings and reviews with status (Live/Hidden), stars, text, source (order or in person) and photo status (Pending/Approved/Rejected).",
    inputSchema: { type: "object", properties: { days } } },
  { name: "list_messages", op: "queries", title: "Customer messages",
    description: "Messages from the contact form, with topic, status and any reply. Contact details shortened.",
    inputSchema: { type: "object", properties: { days, open: { type: "boolean", description: "Only unanswered messages." } } } },
  { name: "list_claims", op: "claims", title: "Claims",
    description: "Damage, misprint, wrong or missing item claims and their decision status. Contact details shortened.",
    inputSchema: { type: "object", properties: { days } } },
  { name: "thank_you_codes", op: "codes", title: "Thank-you codes",
    description: "₹100 photo-review thank-you codes: how many are active, reserved, used or cancelled, and the latest ones (codes shortened).",
    inputSchema: { type: "object", properties: {} } },
  { name: "saved_bags", op: "savedCarts", title: "Saved bags",
    description: "Bags that shoppers saved with their mobile number (optional box after Add to bag): items, value, and whether they ordered later.",
    inputSchema: { type: "object", properties: { days } } },
  { name: "waitlist_count", op: "waitlist", title: "Waitlist", description: "Waitlist sign-ups in total and in the last 30 days.",
    inputSchema: { type: "object", properties: {} } },
  { name: "store_health", op: "health", title: "Store health",
    description: "Whether Razorpay and Qikink are set up in live or test mode, the automatic sync triggers, and the last tracking sync.",
    inputSchema: { type: "object", properties: {} } },
].map(t => ({ ...t, annotations: { readOnlyHint: true, openWorldHint: false } }));

const review = { type: "string", description: "Review number, like R1019 (from list_reviews)." };
const WRITE_TOOLS = [
  { name: "hide_review", op: "hideReview", title: "Hide a review",
    description: "Takes a review off the store. It stays in the sheet and can be shown again.",
    inputSchema: { type: "object", properties: { review }, required: ["review"] }, destructive: false },
  { name: "show_review", op: "showReview", title: "Show a review again",
    description: "Puts a hidden review back on the store.",
    inputSchema: { type: "object", properties: { review }, required: ["review"] }, destructive: false },
  { name: "delete_review", op: "deleteReview", title: "Delete a review for good",
    description: "Deletes a review row and trashes its photos. This can't be undone; use hide_review to just take it off the store.",
    inputSchema: { type: "object", properties: { review }, required: ["review"] }, destructive: true },
  { name: "review_photos", op: "reviewPhotos", title: "Approve or reject review photos",
    description: "Approve puts a review's photos on the store and emails the buyer a ₹100 thank-you code. Reject removes the photos from Drive.",
    inputSchema: { type: "object", properties: { review, approve: { type: "boolean" } }, required: ["review", "approve"] }, destructive: true },
  { name: "reply_message", op: "replyMessage", title: "Reply to a customer message",
    description: "Emails the reply to the customer and saves it on the message. Closes the message unless close is false.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "Message number, from list_messages." },
      text: { type: "string", description: "The reply, as the owner approved it." }, close: { type: "boolean" } }, required: ["query", "text"] }, destructive: true },
  { name: "close_message", op: "closeMessage", title: "Close a message without replying",
    inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] }, destructive: false,
    description: "Marks a customer message as closed. No email is sent." },
  { name: "decide_claim", op: "decideClaim", title: "Approve or reject a claim",
    description: "Records the decision on a damage, misprint, wrong or missing item claim and emails the customer.",
    inputSchema: { type: "object", properties: { claim: { type: "string" }, approve: { type: "boolean" },
      note: { type: "string", description: "Optional note to the customer." } }, required: ["claim", "approve"] }, destructive: true },
  { name: "add_order_note", op: "orderNote", title: "Add a note to an order",
    description: "Adds a private note to an order (not shown to the customer).",
    inputSchema: { type: "object", properties: { no: { type: "string" }, text: { type: "string" } }, required: ["no", "text"] }, destructive: false },
].map(({ destructive, ...t }) => ({ ...t, annotations: { readOnlyHint: false, destructiveHint: destructive, idempotentHint: false, openWorldHint: destructive } }));
TOOLS.push(...WRITE_TOOLS);

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
const rpc = (id, result) => ({ jsonrpc: "2.0", id, result });
const rpcErr = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

async function callBackend(key, op, args, url = BACKEND, body = null) {
  const res = await fetch(url, { method: "POST", redirect: "follow",
    headers: { "content-type": "text/plain;charset=utf-8" },
    body: JSON.stringify(body || { action: "mcp", key, op, ...args }) });
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { ok: false, error: "The store backend did not answer with JSON (HTTP " + res.status + ")." }; }
}

async function handle(msg, key, backend = BACKEND) {
  const { id, method, params } = msg || {};
  if (method === "initialize")
    return rpc(id, { protocolVersion: params?.protocolVersion || PROTOCOL, capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "oonvale-store", title: "OONVALE store", version: "1.0.0" },
      instructions: "Data from the OONVALE hoodie store (oonvale.in): orders, products, reviews, customer messages, claims and codes, plus tools to hide, show or delete reviews, approve review photos, reply to messages, decide claims and add order notes. Before any tool that changes something, say exactly what will change and get the owner's yes. Amounts are in Indian rupees. Times are UTC ISO strings; the owner is in IST (UTC+5:30)." });
  if (method === "ping") return rpc(id, {});
  if (method === "tools/list") return rpc(id, { tools: TOOLS.map(({ op, ...t }) => t) });
  if (method === "tools/call") {
    const tool = TOOLS.find(t => t.name === params?.name);
    if (!tool) return rpcErr(id, -32602, "Unknown tool: " + params?.name);
    const data = await callBackend(key, tool.op, params?.arguments || {}, backend);
    if (data.auth === false) return rpcErr(id, -32001, data.error || "Wrong connector key.");
    return rpc(id, { content: [{ type: "text", text: JSON.stringify(data) }], isError: data.ok === false });
  }
  if (id === undefined) return null; // a notification, such as notifications/initialized
  return rpcErr(id, -32601, "Method not found: " + method);
}


/* ---------------- dashboard assistant: POST /chat, POST /chat/confirm ----------------
 * The dashboard sends its own signed-in session token; the backend checks it on every tool call (admin op "tool").
 * Reading tools run straight away. A tool that changes something is never run here: it comes back as "pending",
 * the owner presses Confirm in the dashboard, and only then /chat/confirm runs it. */
const cors = origin => ({ "access-control-allow-origin": origin, "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type", "access-control-max-age": "86400", vary: "origin" });
const asTool = t => ({ name: t.name, description: (t.description || t.title || "").slice(0, 400),
  parameters: { type: "object", properties: t.inputSchema.properties || {}, required: t.inputSchema.required || [] } });
const adminTool = (url, token, tool, args) => callBackend(null, null, null, url, { action: "admin", op: "tool", token, tool, args });

function systemPrompt() {
  const now = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
  return `You are the assistant inside the OONVALE owner dashboard (a print-on-demand hoodie store at oonvale.in, Rajasthan only, prepaid via Razorpay, printed by Qikink).
It is now ${now} IST. The owner writes in Hinglish or English; answer in the same language, short and clear, with ₹ amounts.
Use the tools for every fact about orders, products, reviews, messages, claims or codes. Never guess or invent numbers, names or orders; if a tool fails, say so.
Tool times are UTC; show them in IST. "days" means the last N days.
For a change (hide/show/delete review, approve/reject review photos, reply to or close a message, decide a claim, add an order note), call that tool with exact arguments: the owner will see a Confirm button before anything happens.
You cannot add or write reviews; if asked, say that reviews come from buyers or from the owner's "+ Add a review" button on the Reviews page.`;
}

async function chat(env, url, token, history) {
  const tools = TOOLS.map(asTool);
  const messages = [{ role: "system", content: systemPrompt() },
    ...history.slice(-12).map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 2000) }))];
  const used = [];
  for (let round = 0; round < 4; round++) {
    const out = await env.AI.run(MODEL, { messages, tools, max_tokens: 700 });
    const calls = (out && out.tool_calls) || [];
    if (!calls.length) return { ok: true, reply: String((out && out.response) || "").trim() || "Maaf kijiye, jawab nahi ban paaya. Dobara poochhiye.", used };
    for (const c of calls.slice(0, 3)) {
      const tool = TOOLS.find(t => t.name === c.name);
      let args = c.arguments || {};
      if (typeof args === "string") { try { args = JSON.parse(args); } catch { args = {}; } }
      if (!tool) { messages.push({ role: "tool", name: String(c.name), content: "Unknown tool." }); continue; }
      if (!tool.annotations.readOnlyHint) return { ok: true, reply: "", pending: { tool: tool.name, title: tool.title, args }, used };
      const data = await adminTool(url, token, tool.op, args);
      if (data.auth === false) return { ok: false, auth: false, error: data.error || "Please sign in again." };
      used.push(tool.title);
      messages.push({ role: "assistant", content: JSON.stringify({ tool_call: tool.name, arguments: args }) });
      messages.push({ role: "tool", name: tool.name, content: JSON.stringify(data).slice(0, 7000) });
    }
  }
  return { ok: true, reply: "Is sawal ke liye bahut saare steps lag rahe hain. Thoda seedha poochhiye.", used };
}

async function handleChat(request, env, path) {
  const origin = request.headers.get("origin") || "";
  const url = ORIGINS[origin];
  if (!url) return json({ ok: false, error: "Not allowed." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (request.method !== "POST") return new Response(null, { status: 405, headers: cors(origin) });
  let b; try { b = await request.json(); } catch { return json({ ok: false, error: "Bad request." }, 400, cors(origin)); }
  const token = String(b.token || "");
  if (!token) return json({ ok: false, auth: false, error: "Please sign in again." }, 200, cors(origin));
  try {
    if (path === "/chat/confirm") {
      const tool = TOOLS.find(t => t.name === b.tool && !t.annotations.readOnlyHint);
      if (!tool) return json({ ok: false, error: "Unknown change." }, 200, cors(origin));
      return json(await adminTool(url, token, tool.op, b.args || {}), 200, cors(origin));
    }
    if (!env.AI) return json({ ok: false, error: "Workers AI is not bound to this Worker." }, 200, cors(origin));
    const history = Array.isArray(b.messages) ? b.messages : [];
    return json(await chat(env, url, token, history), 200, cors(origin));
  } catch (err) {
    return json({ ok: false, error: /neuron|limit|quota|429/i.test(String(err)) ? "Aaj ki free AI limit khatam ho gayi. Kal phir try kijiye." : "Assistant error: " + String(err).slice(0, 200) }, 200, cors(origin));
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/chat" || url.pathname === "/chat/confirm") return handleChat(request, env, url.pathname);
    // /mcp/<key> → live store; /test/mcp/<key> → test store (test.oonvale.in)
    const m = url.pathname.match(/^(\/test)?\/mcp\/(ov_[a-z0-9]{40})\/?$/);
    if (url.pathname === "/" ) return new Response("OONVALE store MCP server. Connect Claude to /mcp/<key>.", { status: 200 });
    if (!m) return json({ error: "Not found" }, 404);
    if (request.method === "GET") return new Response(null, { status: 405, headers: { allow: "POST" } });
    if (request.method === "DELETE") return new Response(null, { status: 405 });
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST" } });
    let body;
    try { body = await request.json(); } catch { return json(rpcErr(null, -32700, "Parse error"), 400); }
    if (Array.isArray(body)) {
      const out = (await Promise.all(body.map(b => handle(b, m[2], m[1] ? TEST_BACKEND : BACKEND)))).filter(Boolean);
      return out.length ? json(out) : new Response(null, { status: 202 });
    }
    const out = await handle(body, m[2], m[1] ? TEST_BACKEND : BACKEND);
    return out ? json(out, 200, { "mcp-protocol-version": PROTOCOL }) : new Response(null, { status: 202 });
  },
};
