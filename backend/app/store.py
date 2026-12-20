"""Product catalog used by the shop and the admin page.

Storage layout (KV layer: JSON files locally, Upstash Redis on Vercel):

- ``product:<id>``          one JSON document per product
- ``product_index``         list of product ids, newest first
- ``stock:<pid>:<vid>``     atomic stock counter for variants that track stock
- ``catalog_version``       schema marker; 2 = per-product documents

One document per product means two admins editing *different* products can never
overwrite each other (the old layout kept the whole catalog under one key, so any
two concurrent saves lost one of them). Edits to the *same* product are guarded by
an optimistic ``version`` check. Stock lives in counters so that concurrent
purchases decrement atomically instead of read-modify-writing a product document.
"""

from __future__ import annotations

import hashlib
import re
import threading
import time
import uuid
from functools import lru_cache

from app import catalog
from app.kv import get_kv
from app.schemas import CheckoutLineSummary, Product, ProductInput, ProductVariant

LEGACY_PRODUCTS_KEY = "products"
INDEX_KEY = "product_index"
VERSION_KEY = "catalog_version"
CATALOG_VERSION = 2
MAX_PRODUCTS = 2000


def apply_pair_rule(product_price_cents: int, variants: list[ProductVariant]) -> None:
    """Price pair variants at (sum of their singles) × 0.8 unless manually overridden."""
    from app.pricing import pair_rule_cents

    by_id = {v.id: v for v in variants}
    holder = type("P", (), {"price_cents": product_price_cents})
    for v in variants:
        if v.pair_of and not v.price_override:
            rule = pair_rule_cents(holder, v, by_id)
            if rule is not None:
                v.price_cents = rule


class VersionConflict(Exception):
    """The product changed since the admin opened it."""


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:80] or f"item-{uuid.uuid4().hex[:6]}"


def image_meta_key(url: str) -> str:
    return "imgmeta:" + hashlib.sha1(url.encode()).hexdigest()


def resolve_slug_redirect(kv, slug: str) -> str | None:
    """Follow renamed-slug redirects (at most a few hops)."""
    target = None
    for _ in range(5):
        nxt = kv.get(f"slug_redirect:{slug}")
        if not nxt or nxt == slug:
            break
        target = slug = nxt
    return target


def _doc_key(product_id: str) -> str:
    return f"product:{product_id}"


def _stock_key(product_id: str, variant_id: str) -> str:
    return f"stock:{product_id}:{variant_id}"


class ProductStore:
    def __init__(self, kv):
        self.kv = kv
        self._lock = threading.RLock()
        self._ready = False

    # ---------- setup / migration ----------
    def _ensure_ready(self) -> None:
        if self._ready:
            return
        with self._lock:
            if self._ready:
                return
            if self.kv.get(VERSION_KEY) != CATALOG_VERSION:
                self._migrate()
            self._ready = True

    def _migrate(self) -> None:
        """Copy the legacy single-key catalog (or the seed) into per-product docs.

        Idempotent: running it twice (e.g. two cold starts racing) rewrites the
        same documents, and ``push_front`` de-duplicates the index.
        """
        legacy = self.kv.get(LEGACY_PRODUCTS_KEY)
        source = legacy if legacy is not None else [p.model_dump(mode="json") for p in catalog.SEED_PRODUCTS]
        products = [Product.model_validate(item) for item in source]
        # Push oldest last-to-first so the index ends up in the original order.
        for product in reversed(products):
            self._write_doc(product)
            self.kv.push_front(INDEX_KEY, product.id, MAX_PRODUCTS)
            self._write_stock(product)
        self.kv.set(VERSION_KEY, CATALOG_VERSION)

    # ---------- persistence helpers ----------
    def _write_doc(self, product: Product) -> None:
        doc = product.model_dump(mode="json")
        for v in doc["variants"]:
            # The counter is the source of truth; the doc only marks "tracked".
            if v["stock"] is not None:
                v["stock"] = 0
        self.kv.set(_doc_key(product.id), doc)

    def _write_stock(self, product: Product) -> None:
        for v in product.variants:
            if v.stock is not None:
                self.kv.set_counter(_stock_key(product.id, v.id), v.stock)

    def _hydrate(self, docs: list[dict]) -> list[Product]:
        """Attach live stock counters to product documents."""
        products = [Product.model_validate(d) for d in docs]
        tracked = [(p, v) for p in products for v in p.variants if v.stock is not None]
        counts = self.kv.counters([_stock_key(p.id, v.id) for p, v in tracked])
        for (_, v), count in zip(tracked, counts):
            v.stock = max(0, count or 0)
        return products

    def _load_all(self) -> list[Product]:
        self._ensure_ready()
        ids = self.kv.range(INDEX_KEY, MAX_PRODUCTS)
        docs = self.kv.mget([_doc_key(i) for i in ids])
        return self._hydrate([d for d in docs if d])

    # ---------- reads ----------
    def all(self, include_inactive: bool = False) -> list[Product]:
        return [p for p in self._load_all() if include_inactive or p.active]

    def get(self, product_id: str) -> Product | None:
        self._ensure_ready()
        doc = self.kv.get(_doc_key(product_id))
        return self._hydrate([doc])[0] if doc else None

    def get_by_slug(self, slug: str) -> Product | None:
        return next((p for p in self._load_all() if p.slug == slug), None)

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

    def _build(self, products: list[Product], data: ProductInput, product_id: str, version: int) -> Product:
        slug = self._unique_slug(products, data.slug or data.name, exclude_id=product_id)
        variants = [
            ProductVariant(
                id=v.id or f"var_{uuid.uuid4().hex[:10]}",
                label=v.label,
                color_hex=v.color_hex,
                in_stock=v.in_stock,
                stock=v.stock,
                price_cents=v.price_cents,
                image_url=(v.image_url or "").strip() or None,
                pair_of=[x for x in v.pair_of if x],
                price_override=v.price_override,
                sku=(v.sku or "").strip() or None,
            )
            for v in data.variants
        ]
        apply_pair_rule(data.price_cents, variants)
        fields = data.model_dump(
            exclude={"slug", "variants", "translations", "expected_version", "image_url", "images"}
        )
        translations = {
            lang: t for lang, t in data.translations.items() if t.name or t.subtitle or t.description
        }
        metas = self.kv.mget([image_meta_key(u) for u in data.images])
        return Product(
            id=product_id,
            slug=slug,
            variants=variants,
            translations=translations,
            images=data.images,
            image_url=data.images[0],
            version=version,
            image_meta={u: m for u, m in zip(data.images, metas) if m},
            image_alts={u: a for u, a in data.image_alts.items() if u in data.images},
            updated_at=int(time.time()),
            **{k: v for k, v in fields.items() if k != "image_alts"},
        )

    def create(self, data: ProductInput) -> Product:
        with self._lock:
            products = self._load_all()
            product = self._build(products, data, f"prod_{uuid.uuid4().hex[:12]}", version=1)
            self._write_doc(product)
            self._write_stock(product)
            self.kv.push_front(INDEX_KEY, product.id, MAX_PRODUCTS)
            return product

    def update(self, product_id: str, data: ProductInput) -> Product | None:
        with self._lock:
            products = self._load_all()
            current = next((p for p in products if p.id == product_id), None)
            if current is None:
                return None
            if data.expected_version is not None and data.expected_version != current.version:
                raise VersionConflict(current.version)
            product = self._build(products, data, product_id, version=current.version + 1)
            self._write_doc(product)
            if product.slug != current.slug:
                # Old links keep working: /products/<old> 301s to the new slug.
                self.kv.set(f"slug_redirect:{current.slug}", product.slug)
            before = {v.id: v.stock for v in current.variants}
            for v, submitted in zip(product.variants, data.variants):
                key = _stock_key(product.id, v.id)
                if v.stock is None:
                    continue
                if before.get(v.id) is None or submitted.stock_base is None:
                    # Newly tracked variant, or an absolute "set to N".
                    self.kv.set_counter(key, v.stock)
                elif v.stock != submitted.stock_base:
                    # Apply only the admin's change; concurrent sales are kept.
                    self.kv.incr(key, v.stock - submitted.stock_base)
            return self.get(product_id)

    def delete(self, product_id: str) -> bool:
        with self._lock:
            self._ensure_ready()
            doc = self.kv.get(_doc_key(product_id))
            if not doc:
                return False
            self.kv.delete(_doc_key(product_id))
            self.kv.list_remove(INDEX_KEY, product_id)
            for v in doc.get("variants", []):
                self.kv.delete(_stock_key(product_id, v["id"]))
            return True

    # ---------- inventory ----------
    def apply_sale(self, order_id: str, lines: list[CheckoutLineSummary]) -> bool:
        """Decrement stock for a paid order exactly once (webhook and success page may both call)."""
        if not self.kv.set(f"stock_applied:{order_id}", 1, nx=True):
            return False
        for line in lines:
            product = self.get(line.product_id)
            variant = product and next((v for v in product.variants if v.id == line.variant_id), None)
            if variant and variant.stock is not None:
                self.kv.incr(_stock_key(line.product_id, line.variant_id), -line.quantity)
        return True


@lru_cache
def get_store() -> ProductStore:
    return ProductStore(get_kv())
