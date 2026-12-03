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

## Promo Codes
- `BUBUDUDU10` — 10% off
- `COUPLE15` — 15% off
- `GRANDTOUR20` — 20% off (unlocked when your bag includes souvenirs from all 5 Park Lands)
- Orders $50+ unlock Free Express Shipping automatically.
