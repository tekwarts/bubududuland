# Bubu & Dudu Land — Official Souvenir Boutique

Full-stack souvenir storefront built with **React (Vite)** + **FastAPI** + **Stripe Checkout**.

## Project Structure

- `backend/` — FastAPI catalog API, server-side cart/promo/shipping calculation, and Stripe Checkout Session integration (with automatic Demo Mode fallback when `STRIPE_SECRET_KEY` is unset).
- `frontend/` — React storefront featuring all 5 Bubu & Dudu illustrations (`frontend/public/images/`), interactive 5-land village trail map, mood/land/category/sort filters, saved keepsakes, variant swatches, postcard gift note builder, and slide-over bag drawer.

## Running Locally

### 1. Start the FastAPI Backend
```bash
cd backend
cp .env.example .env   # Optional: add STRIPE_SECRET_KEY=sk_test_...
.venv/bin/uvicorn app.main:app --reload --port 8000
```

### 2. Start the React Frontend
```bash
cd frontend
npm run dev
```

Open http://localhost:5173 in your browser.

## Admin Page — add souvenirs for sale

Open http://localhost:5173/admin and sign in with `ADMIN_PASSWORD` from `backend/.env`
(if unset, the dev password is `bubududu-admin` and the page shows a warning).

- Upload up to 8 photos per product (drag to add; reorder; the first is the cover). Large phone photos are
  resized to ≤ 1600 px WebP in the browser before upload, so they fit Vercel's 4.5 MB request limit.
- Set name, "about" text (blank line = new paragraph), materials / size / care, price (USD), optional exact
  local prices (EUR, GBP, JPY, CAD, AUD), category, land, mood, badge and variants.
- Per variant: "On sale" toggle and optional stock count. Counted stock drops automatically when an order is
  paid (once per order) and the item shows "Only N left" / "Sold out".
- A live preview card shows exactly how the item will look in the shop.
- Two people editing the same product: the second save is rejected with "Load latest version" instead of
  silently overwriting. Stock edits are applied as a change (+/−), so sales made while a form is open are kept.
- Sign-in is limited to 10 failed attempts per IP per 15 minutes.
- Optional German / French / Spanish name, subtitle and description per product (empty fields fall back to English).
- Hide/show items, edit or delete them. Hidden items can't be bought.
- Products are stored one document per product (`product:<id>`) with stock in atomic counters, in Upstash Redis when
  configured (always on Vercel), otherwise in `backend/data/` locally. An older single-key catalog is migrated
  automatically on first start (the old `products` key is left in place as a backup).
  Images go to Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, otherwise to `backend/uploads/`.
- The **Orders** tab lists every checkout (paid / awaiting payment / expired) with items, promo and gift note.

## Shopper Accounts & User Center (`/account`)

Shoppers sign in with **Google** (Google Identity Services popup → the API verifies the ID token's signature,
audience and issuer → an HttpOnly, SameSite=Lax session cookie, 30 days). The **My Passport** page shows:

- **Purchase history** — every order with status, items, totals and gift note. Orders placed while signed in are
  linked to the account; guest orders paid via Stripe with the same verified Google email appear automatically.
  Expired / abandoned checkouts are hidden.
- **Buy again** — re-adds a whole order (or a single line) to the bag, skipping items that are sold out or gone.
- **Loyalty tier** — Visitor → Explorer (1 paid order) → Sweetheart (3) → Grand Tourer (6), with progress to the next.
- **Lifetime Land Passport** — a stamp for every Land the shopper has bought from (the bag's per-order passport, made permanent).
- **Picked for you** — products that stamp a missing Land first, then items from categories they already buy.
- **Saved keepsakes** — hearts sync to the account (merged with the device's hearts on first sign-in).
- After checkout, guests are offered "Keep this order in your Passport": signing in there claims the order (within 24 h).

Setup: create an OAuth client ID (type *Web application*) in Google Cloud Console, add your site and
`http://localhost:5173` as **Authorized JavaScript origins**, then set `GOOGLE_CLIENT_ID` and `USER_SESSION_SECRET`
(`vercel env add GOOGLE_CLIENT_ID production` etc.). Without a client ID, local dev can use `AUTH_DEV_LOGIN=true`.

**Admins with Google:** list admin emails in `ADMIN_EMAILS` (comma-separated). When one of those Google accounts
(verified email) signs in, it is taken to `/admin` and gets an "Admin" link in the navbar; the admin page also offers
"Sign in with Google (admin accounts)". The password login still works. Signing out of the admin page signs out of Google too.

Storage keys: `user:<uid>`, `user_orders:<uid>`, `email_orders:<email>`, `user_saved:<uid>`; orders carry `user_id`.

## Emails (Resend)

Sent from `bubududuland@bubududuland.com` through [Resend](https://resend.com) (free plan: 100/day, 3,000/month):

- **Welcome** — the first time someone signs in with Google (Bubu & Dudu GIFs in `frontend/public/images/email/`).
- **Order confirmation** — to the customer when an order is paid (items, totals, gift note, shipping address).
- **New-order alert** — to `ORDER_NOTIFY_EMAILS` (falls back to `ADMIN_EMAILS`).

Each email is sent once per order/user (a KV marker), retried on the next webhook if Resend fails, and never blocks
checkout or sign-in. Templates live in `backend/app/notifications.py`. Settings: `RESEND_API_KEY` (Secret Manager
`resend-api-key` on Cloud Run), `EMAIL_FROM`, `EMAIL_REPLY_TO`, `EMAIL_SITE_URL`, `ORDER_NOTIFY_EMAILS`.
DNS (Namecheap): `resend._domainkey` TXT, `send` / `rsend` CNAMEs, `_dmarc` TXT. Without a key, nothing is sent.

## Mobile & sharing

- Phones (≤ 640px) get an app-like layout: bottom tab bar (Shop · Saved · My Passport · Bag), 2-column product
  grid, swipeable filter chips, product details as a bottom sheet with a sticky "Add to Bag" bar, and 16px form
  fields (no iOS zoom). All phone styles are in the "PHONES" block at the end of `frontend/src/index.css`.
- Site icons (`favicon.ico`, PNG sizes, `apple-touch-icon.png`, `site.webmanifest`) and the link-preview card
  `og-image.jpg` (1200×630) live in `frontend/public/`; Open Graph / Twitter tags are in `frontend/index.html`.

## Languages & Currency

- UI languages: English, Deutsch, Français, Español — auto-picked from the visitor's country/browser, switchable from the globe button.
- `GET /api/locale` detects the visitor's country from CDN geo headers (Cloudflare / Vercel), then a GeoIP lookup of their IP
  (geojs.io, falling back to ipwho.is), then `Accept-Language`, and returns the local currency plus live USD exchange rates (open.er-api.com, cached 6 h,
  with offline fallback rates).
- Every product has a **USD** base price. Converted prices are shown with "≈" as estimates.
- If a product has an exact local price for the shopper's currency (EUR, GBP, JPY, CAD, AUD) and **every** item in
  the bag has one, checkout charges exactly those amounts in that currency (shipping from `SHIPPING_FEES` in
  `backend/app/pricing.py`). Otherwise checkout charges USD and Stripe Adaptive Pricing converts at payment.
- Free shipping is decided on the USD value ($50+) so the threshold is the same everywhere.
- Optional Stripe Tax: `STRIPE_AUTOMATIC_TAX=true`.
- Disable the external lookups with `GEOIP_LOOKUP_ENABLED=false` / `EXCHANGE_RATES_LIVE=false`.

## Tests

```bash
cd backend && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/python -m pytest -q
```

## Promo Codes
- `BUBUDUDU10` — 10% off
- `COUPLE15` — 15% off
- `GRANDTOUR20` — 20% off (unlocked when your bag includes souvenirs from all 5 Park Lands)
- Orders $50+ unlock free shipping automatically.

## Stripe Payments

1. Put your secret key in `backend/.env`: `STRIPE_SECRET_KEY=sk_test_...` (use `sk_live_...` in production).
2. Checkout creates a Stripe Checkout Session in USD (the shipping address is collected and checked in the bag first, see below; applies promo coupons) and saves an
   order. With `STRIPE_ADAPTIVE_PRICING=true`, Stripe shows the shopper their local currency at checkout
   (also enable Adaptive Pricing in Stripe Dashboard → Settings → Payments).
3. Add a webhook endpoint in Stripe Dashboard → Developers → Webhooks: `https://<your-domain>/api/checkout/webhook`, events
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`,
   `checkout.session.expired`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`. Unsigned webhook calls are rejected.
4. Local testing: `stripe listen --forward-to localhost:8000/api/checkout/webhook` and use the printed `whsec_...`.
   Test card: `4242 4242 4242 4242`, any future date, any CVC.

## Deploy to Vercel

The repo deploys as one Vercel project using **Vercel Services** (currently Beta): `frontend/` (Vite) and `backend/`
(FastAPI) ship together; `/api/*` goes to FastAPI, everything else to the SPA (see `vercel.json`).

```bash
vercel link                                  # create/link the project (from the repo root)
vercel install upstash                       # Upstash Redis → products & orders (sets KV_REST_API_URL/TOKEN)
vercel blob create-store bubududu-images     # Vercel Blob → product photos (public store), connect it to the project
vercel env add ADMIN_PASSWORD production     # required, the admin page refuses the default password on Vercel
vercel env add STRIPE_SECRET_KEY production
vercel env add STRIPE_WEBHOOK_SECRET production
vercel deploy                                # preview;  `vercel deploy --prod` for production
```

Notes:
- Demo checkout is disabled in Vercel production; without `STRIPE_SECRET_KEY` the bag shows "checkout opens soon".
- Stripe redirects go back to the deployment's own URL, so previews work; set `FRONTEND_URL` only to force a domain.
- Visitor country comes from Vercel's `X-Vercel-IP-Country` header, so no external GeoIP call is needed there.
- Uploads are limited to 4 MB (Vercel Functions accept bodies up to 4.5 MB).
- The first request seeds the 25 starter souvenirs into Redis; after that the admin page is the source of truth.

## Shipping rules and trust pages

- `config/shipping.json` — the countries we ship to, US states, postcode formats and blocked postcodes. The address is
  asked for in the bag and checked in `backend/app/shipping.py` before a Stripe session is created; Stripe's page can't
  change it. `remote_suggested` is only enforced once `remote_confirmed` is `true`.
- `config/pages/<en|de|fr|es>.json` — text of `/pages/shipping`, `returns`, `faq`, `about` and `contact`.
- Return and contact forms post to `/api/support/*`, are stored in the database and emailed to the shop (needs
  `RESEND_API_KEY`).
- `/admin` → **Orders & returns**: add a tracking number (emails the customer), approve or decline returns, mark parcels
  received and refunds done. Refunds themselves are made in Stripe. Approving needs a return address, which is entered
  there, stored in the database only and emailed to approved customers.
