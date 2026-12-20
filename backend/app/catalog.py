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

PROMO_CODES: dict[str, int] = {
    "BUBUDUDU10": 10,
    "COUPLE15": 15,
    "GRANDTOUR20": 20,
}

PASSPORT_PROMO_CODE = "GRANDTOUR20"
TOTAL_PARK_LANDS = len(ALL_LANDS)

FREE_SHIPPING_THRESHOLD_CENTS = 5000
STANDARD_SHIPPING_CENTS = 499


def validate_promo_eligibility(promo_code: str, distinct_land_count: int) -> tuple[bool, str | None]:
    normalized = promo_code.strip().upper()
    if not normalized:
        return True, None
    if normalized not in PROMO_CODES:
        return False, "Promo code not recognized. Try BUBUDUDU10 or COUPLE15."
    if normalized == PASSPORT_PROMO_CODE and distinct_land_count < TOTAL_PARK_LANDS:
        return (
            False,
            f"{PASSPORT_PROMO_CODE} requires souvenirs from all {TOTAL_PARK_LANDS} Lands "
            f"({distinct_land_count}/{TOTAL_PARK_LANDS} stamped).",
        )
    return True, None


def compute_discount_cents(subtotal_cents: int, promo_code: str, distinct_land_count: int = TOTAL_PARK_LANDS) -> int:
    normalized = promo_code.strip().upper()
    ok, _ = validate_promo_eligibility(normalized, distinct_land_count)
    if not ok:
        return 0
    pct = PROMO_CODES.get(normalized, 0)
    if pct <= 0:
        return 0
    return (subtotal_cents * pct) // 100


def compute_shipping_cents(discounted_subtotal_cents: int) -> int:
    if discounted_subtotal_cents <= 0 or discounted_subtotal_cents >= FREE_SHIPPING_THRESHOLD_CENTS:
        return 0
    return STANDARD_SHIPPING_CENTS
