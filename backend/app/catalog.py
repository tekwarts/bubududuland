import json
from pathlib import Path

from app.schemas import Product

# Seed catalog for a brand-new database: the real Bubu & Dudu products. On first start
# they are copied into the persistent product store; after that the admin page is the
# source of truth. (Tests swap in their own mock catalog, see tests/conftest.py.)
_SEED_FILE = Path(__file__).with_name("seed_products.json")
SEED_PRODUCTS: list[Product] = [
    Product.model_validate(item) for item in json.loads(_SEED_FILE.read_text(encoding="utf-8"))
] if _SEED_FILE.exists() else []

ALL_LANDS: list[str] = [
    "Cuddle Meadow",
    "Piggyback Plaza",
    "Paper Plane Skyport",
    "Starlight Heart Pier",
    "Scooter Boardwalk",
]

TOTAL_PARK_LANDS = len(ALL_LANDS)

# Promo codes live in app/promos.py (server-side only). Shipping thresholds and
# countries live in app/site.py (admin-editable settings).
