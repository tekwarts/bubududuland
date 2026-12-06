"""Product catalog used by the shop and the admin page.

Products are stored under the ``products`` key of the KV layer (a JSON file
locally, Upstash Redis on Vercel) and seeded from ``catalog.SEED_PRODUCTS`` the
first time. Every read goes to storage so all serverless instances agree.
"""

from __future__ import annotations

import re
import threading
import uuid
from functools import lru_cache

from app.catalog import SEED_PRODUCTS
from app.kv import get_kv
from app.schemas import Product, ProductInput, ProductVariant

PRODUCTS_KEY = "products"


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:80] or f"item-{uuid.uuid4().hex[:6]}"


class ProductStore:
    def __init__(self, kv):
        self.kv = kv
        self._lock = threading.RLock()

    # ---------- persistence ----------
    @property
    def _products(self) -> list[Product]:
        raw = self.kv.get(PRODUCTS_KEY)
        if raw is None:
            seed = [p.model_dump(mode="json") for p in SEED_PRODUCTS]
            self.kv.set(PRODUCTS_KEY, seed, nx=True)
            raw = self.kv.get(PRODUCTS_KEY) or seed
        return [Product.model_validate(item) for item in raw]

    def _save(self, products: list[Product]) -> None:
        self.kv.set(PRODUCTS_KEY, [p.model_dump(mode="json") for p in products])

    # ---------- reads ----------
    def all(self, include_inactive: bool = False) -> list[Product]:
        return [p for p in self._products if include_inactive or p.active]

    def get(self, product_id: str) -> Product | None:
        return next((p for p in self._products if p.id == product_id), None)

    def get_by_slug(self, slug: str) -> Product | None:
        return next((p for p in self._products if p.slug == slug), None)

    def get_product_and_variant(
        self, product_id: str, variant_id: str
    ) -> tuple[Product, ProductVariant] | None:
        product = self.get(product_id)
        if not product or not product.active:
            return None
        variant = next((v for v in product.variants if v.id == variant_id), None)
        return (product, variant) if variant else None

    # ---------- writes ----------
    def _unique_slug(self, products: list[Product], wanted: str, exclude_id: str | None = None) -> str:
        base = slugify(wanted)
        slug, n = base, 2
        while any(p.slug == slug and p.id != exclude_id for p in products):
            slug = f"{base}-{n}"
            n += 1
        return slug

    def _build(self, products: list[Product], data: ProductInput, product_id: str) -> Product:
        slug = self._unique_slug(products, data.slug or data.name, exclude_id=product_id)
        variants = [
            ProductVariant(
                id=v.id or f"var_{uuid.uuid4().hex[:10]}",
                label=v.label,
                color_hex=v.color_hex,
                in_stock=v.in_stock,
            )
            for v in data.variants
        ]
        fields = data.model_dump(exclude={"slug", "variants", "translations"})
        translations = {
            lang: t for lang, t in data.translations.items() if t.name or t.subtitle or t.description
        }
        return Product(
            id=product_id,
            slug=slug,
            variants=variants,
            translations=translations,
            **fields,
        )

    def create(self, data: ProductInput) -> Product:
        with self._lock:
            products = self._products
            product = self._build(products, data, f"prod_{uuid.uuid4().hex[:12]}")
            self._save([product, *products])
            return product

    def update(self, product_id: str, data: ProductInput) -> Product | None:
        with self._lock:
            products = self._products
            idx = next((i for i, p in enumerate(products) if p.id == product_id), None)
            if idx is None:
                return None
            product = self._build(products, data, product_id)
            products[idx] = product
            self._save(products)
            return product

    def delete(self, product_id: str) -> bool:
        with self._lock:
            products = self._products
            remaining = [p for p in products if p.id != product_id]
            if len(remaining) == len(products):
                return False
            self._save(remaining)
            return True


@lru_cache
def get_store() -> ProductStore:
    return ProductStore(get_kv())
