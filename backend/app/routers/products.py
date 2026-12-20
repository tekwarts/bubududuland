import re
import time

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field

from app import promos
from app.catalog import ALL_LANDS
from app.notifications import send_welcome_code
from app.schemas import Product
from app.kv import get_kv
from app.store import get_store

router = APIRouter(prefix="/api", tags=["catalog"])


@router.get("/products", response_model=list[Product])
def list_products(
    category: str | None = Query(default=None),
    mood: str | None = Query(default=None),
    land: str | None = Query(default=None),
    q: str | None = Query(default=None),
    sort: str | None = Query(default=None),
) -> list[Product]:
    results = get_store().all()
    if category and category.lower() != "all":
        results = [p for p in results if p.category.lower() == category.lower()]
    if mood and mood.lower() != "all":
        results = [p for p in results if p.mood.lower() == mood.lower()]
    if land and land.lower() != "all":
        results = [p for p in results if p.land.lower() == land.lower()]
    if q:
        needle = q.strip().lower()
        results = [
            p
            for p in results
            if needle in p.name.lower()
            or needle in p.subtitle.lower()
            or needle in p.description.lower()
            or needle in p.land.lower()
            or needle in p.mood.lower()
            or any(
                needle in t.name.lower() or needle in t.description.lower()
                for t in p.translations.values()
            )
        ]
    if sort == "price_asc":
        results.sort(key=lambda p: p.price_cents)
    elif sort == "price_desc":
        results.sort(key=lambda p: -p.price_cents)
    return results


@router.get("/products/{slug}", response_model=Product)
def get_product(slug: str) -> Product:
    product = get_store().get_by_slug(slug)
    if not product or not product.active:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


@router.get("/categories", response_model=list[str])
def list_categories() -> list[str]:
    seen: list[str] = []
    for p in get_store().all():
        if p.category not in seen:
            seen.append(p.category)
    return seen


@router.get("/moods", response_model=list[str])
def list_moods() -> list[str]:
    seen: list[str] = []
    for p in get_store().all():
        if p.mood not in seen:
            seen.append(p.mood)
    return seen


@router.get("/lands", response_model=list[str])
def list_lands() -> list[str]:
    return ALL_LANDS


# ---------- drop alerts (email list) ----------
SUBSCRIBERS_KEY = "subscribers"
# The index is one Firestore document (1 MiB cap), so keep it to ~20k addresses.
MAX_SUBSCRIBERS = 20_000
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


SUBSCRIBE_SOURCES = {"first_order", "quiz", "footer", "drop_alerts", "checkout"}


class SubscribeRequest(BaseModel):
    email: str = Field(max_length=254)
    language: str = Field(default="en", max_length=8)
    # Where the sign-up came from (first-order offer, quiz, footer...).
    source: str = Field(default="footer", max_length=24)


@router.post("/subscribe")
def subscribe(payload: SubscribeRequest, request: Request) -> dict:
    """Join the "drop alerts" list (new series, restocks, offers). Idempotent per email."""
    email = payload.email.strip().lower()
    if not _EMAIL_RE.match(email):
        raise HTTPException(status_code=422, detail="Please enter a valid email address.")
    kv = get_kv()
    ip = request.client.host if request.client else "unknown"
    if kv.incr(f"subscribe_rate:{ip}", 1, ttl_seconds=3600) > 20:
        raise HTTPException(status_code=429, detail="Too many sign-ups. Try again later.")
    source = payload.source if payload.source in SUBSCRIBE_SOURCES else "footer"
    record = {
        "email": email,
        "language": payload.language[:8],
        "source": source,
        "status": "subscribed",
        "created_at": int(time.time()),
    }
    if kv.set(f"subscriber:{email}", record, nx=True):
        kv.push_front(SUBSCRIBERS_KEY, email, MAX_SUBSCRIBERS)
    # The 10% first-order code is only ever sent by email, never shown on the site.
    code = promos.welcome_code_for(email)
    send_welcome_code(email, code)
    return {"ok": True, "code_emailed": True}
