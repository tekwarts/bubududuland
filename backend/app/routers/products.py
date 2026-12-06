from fastapi import APIRouter, HTTPException, Query

from app.catalog import ALL_LANDS
from app.schemas import Product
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
    elif sort == "rating":
        results.sort(key=lambda p: (-p.rating, -p.reviews_count))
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
