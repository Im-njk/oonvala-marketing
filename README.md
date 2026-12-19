# OONVALE — oonvale.in

Static site on GitHub Pages (no build step needed to deploy) plus a Google Apps Script backend.

| Path | What it is |
|---|---|
| `index.html`, `style.css`, `script.js` | Home page and waitlist form |
| `shop/`, `shop/<design>/` | Shop grid and the 8 product pages |
| `bag/` | Bag and checkout |
| `track/` | Order tracking |
| `policies/…`, `contact/` | Shipping, returns, privacy, terms, contact |
| `shop.css`, `shop.js` | Shop styles; bag, checkout and tracking code |
| `data/catalog.json` | Products, colours, sizes, prices (generated) |
| `assets/p/` | Product images, one front and one back per colour |
| `assets/print/` | Print-ready design files (Qikink pulls these by URL) |
| `backend/Code.gs`, `backend/Catalog.gs` | Apps Script: waitlist, orders, Qikink, tracking |
| `tools/` | Python scripts that generate the data, images and pages |

## Change a product, price or colour

1. Edit `DESIGNS` in `tools/catalog.py`.
2. Run `python3 tools/catalog.py && python3 tools/render_products.py && python3 tools/build_pages.py`.
3. Paste the new `backend/Catalog.gs` into Apps Script, then deploy a new version (step 3 below).
4. Commit and push.

## Backend setup (one time, about 10 minutes)

The backend lives in the same Apps Script as the waitlist, bound to the **Oonvale Waitlist** Google Sheet, so the web app URL does not change.

1. Open the Oonvale Waitlist sheet → **Extensions → Apps Script**.
2. Replace everything in `Code.gs` with `backend/Code.gs`. Add a new script file named `Catalog` and paste `backend/Catalog.gs`. Save.
3. **Deploy → Manage deployments →** pencil icon on the existing web app → **Version: New version → Deploy**. Approve the new permissions (it now sends email and calls Qikink). Same URL, nothing to change on the site.
4. **Project Settings (gear) → Script properties → Add**:
   - `QIKINK_CLIENT_ID` — from Qikink → Integrations → Open API
   - `QIKINK_CLIENT_SECRET` — the sandbox secret on that page (later the live one)
   - `QIKINK_ENV` — `sandbox` for now, `live` after Qikink approves live API
5. Reload the Google Sheet. A new **Oonvale** menu appears. Run **Oonvale → Test Qikink connection**, then **Turn on hourly tracking sync**.

## Handling an order (until online payment is added)

1. A customer orders → a row appears in the **Orders** tab with status *Awaiting payment*, and you get an email.
2. Send the customer a UPI payment link or request for the exact total.
3. When the money arrives: click the order's row → **Oonvale → Mark selected order as Paid**.
4. **Oonvale → Push selected order to Qikink** sends it to print. In `live` mode Qikink takes the cost from your wallet, so keep it topped up.
5. The hourly sync fills in Qikink status, AWB and the tracking link, and emails the customer when it ships. Customers can also check on `/track/`.

## Qikink live API

Qikink gives sandbox access first. Place 3 test orders in sandbox (mark a test order as Paid and push it), then press **Request Live API Credentials** on the Open API page. When live access arrives, set `QIKINK_ENV` to `live` and `QIKINK_CLIENT_SECRET` to the live secret.

Orders are sent with each colour's design code from Qikink → My Designs, the print size and placement, the print file URL in `assets/print/` and the product image as the mockup.

## Razorpay (online payment)

1. Razorpay Dashboard → Account & Settings → API Keys → Generate key (Test mode first).
2. Apps Script → Project Settings → Script properties: add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
3. Deploy → Manage deployments → edit → New version (only needed after code changes).
4. Sheet menu Oonvale → Turn on automatic sync (checks missed payments every 10 minutes).

Flow: checkout creates the order (status "Awaiting payment") and a Razorpay order for the same total →
customer pays in Razorpay Checkout → the backend checks the signature and the payment with Razorpay,
captures it if needed and marks the order "Paid" → emails go to you and the customer →
on the live Qikink account (`QIKINK_ENV=live`) the order goes to Qikink automatically
(set `QIKINK_AUTO_PUSH=off` to push by hand). Without the two Razorpay keys the site falls back
to "pay by link". Going live: swap both keys for the `rzp_live_` pair after KYC is approved.

## Environments

| | prod | test |
|---|---|---|
| Branch | `main` | `test` |
| Website | https://oonvale.in (this repo's GitHub Pages) | https://test.oonvale.in (repo `Im-njk/oonvale-test`, built from this repo's `test` branch) |
| Backend | Apps Script "Oonvale Waitlist" + sheet "Oonvale Waitlist" | Apps Script "Oonvale TEST backend" + sheet "Oonvale TEST" |
| Razorpay | live keys | test-mode keys |
| Qikink | live API (`QIKINK_ENV=live`) | sandbox (`QIKINK_ENV=sandbox`) |

`env.js` picks the backend from the hostname, so the same code runs in both places.
Workflow: commit to `test` → check on test.oonvale.in (yellow TEST bar at the bottom) →
merge `test` into `main` to release. Backend code changes are pasted into the matching Apps Script
project and released with Deploy → Manage deployments → New version.
The test site's deploy workflow is kept in `tools/test-site/deploy-test.yml`.
