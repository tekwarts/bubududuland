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

- Upload a product photo (PNG/JPG/WEBP/GIF, ≤ 5 MB), set name, price (USD), category, land, mood, badge and variants.
- Optional German / French / Spanish name, subtitle and description per product (empty fields fall back to English).
- Hide/show items, edit or delete them. Hidden items can't be bought.
- Products and orders are stored in Upstash Redis when configured (always on Vercel), otherwise in `backend/data/` locally.
  Images go to Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, otherwise to `backend/uploads/`.
- The **Orders** tab lists every checkout (paid / awaiting payment / expired) with items, promo and gift note.

## Languages & Currency

- UI languages: English, Deutsch, Français, Español — auto-picked from the visitor's country/browser, switchable from the globe button.
- `GET /api/locale` detects the visitor's country from CDN geo headers (Cloudflare / Vercel), then a GeoIP lookup of their IP
  (ipapi.co), then `Accept-Language`, and returns the local currency plus live USD exchange rates (open.er-api.com, cached 6 h,
  with offline fallback rates).
- Prices are stored and charged in **USD**; converted prices are display estimates and the bag shows the actual USD charge.
- Disable the external lookups with `GEOIP_LOOKUP_ENABLED=false` / `EXCHANGE_RATES_LIVE=false`.

## Tests

```bash
cd backend && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/python -m pytest -q
```

## Promo Codes
- `BUBUDUDU10` — 10% off
- `COUPLE15` — 15% off
- `GRANDTOUR20` — 20% off (unlocked when your bag includes souvenirs from all 5 Park Lands)
- Orders $50+ unlock Free Express Shipping automatically.

## Stripe Payments

1. Put your secret key in `backend/.env`: `STRIPE_SECRET_KEY=sk_test_...` (use `sk_live_...` in production).
2. Checkout creates a Stripe Checkout Session in USD (collects shipping address, applies promo coupons) and saves an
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
