"""Multi-currency pricing rules shared by the catalog, checkout and locale API.

Every product has a USD base price. For a few key markets the admin may also set
an exact local price (e.g. ¥2,800 instead of a converted ¥2,743). When every item
in the bag has a local price for the shopper's currency, checkout charges exactly
those amounts in that currency. Otherwise checkout charges USD and Stripe Adaptive
Pricing converts at payment time.

All amounts are in Stripe's smallest unit for the currency: cents for USD/EUR/...,
whole yen for JPY (a zero-decimal currency).
"""

from __future__ import annotations

from app.catalog import FREE_SHIPPING_THRESHOLD_CENTS, compute_discount_cents
from app.currencies import BASE_CURRENCY, LOCAL_PRICE_CURRENCIES, ZERO_DECIMAL_CURRENCIES

__all__ = [
    "BASE_CURRENCY",
    "LOCAL_PRICE_CURRENCIES",
    "SHIPPING_FEES",
    "ZERO_DECIMAL_CURRENCIES",
    "charge_currency",
    "variant_prices",
    "compute_totals",
]

# Flat shipping fee per charge currency (smallest unit), applied below the
# free-shipping threshold. USD is the base; the others are rounded local prices.
SHIPPING_FEES: dict[str, int] = {
    "USD": 499,
    "EUR": 499,
    "GBP": 449,
    "JPY": 800,
    "CAD": 699,
    "AUD": 799,
}


def charge_currency(requested: str | None, local_prices: list[dict[str, int]]) -> str:
    """Pick the currency to charge: the requested one if every item has a local price in it."""
    cur = (requested or BASE_CURRENCY).strip().upper()
    if cur == BASE_CURRENCY or cur not in LOCAL_PRICE_CURRENCIES or not local_prices:
        return BASE_CURRENCY
    return cur if all(cur in prices for prices in local_prices) else BASE_CURRENCY


def compute_totals(
    *,
    subtotal: int,
    subtotal_usd_cents: int,
    currency: str,
    promo_code: str,
    distinct_land_count: int,
) -> dict[str, int]:
    """Discount, shipping and total in ``currency``.

    Free shipping is decided on the discounted USD value so the threshold is the
    same for everyone regardless of which currency they pay in.
    """
    discount = compute_discount_cents(subtotal, promo_code, distinct_land_count)
    discount_usd = compute_discount_cents(subtotal_usd_cents, promo_code, distinct_land_count)
    discounted = max(0, subtotal - discount)
    discounted_usd = max(0, subtotal_usd_cents - discount_usd)
    free = discounted_usd <= 0 or discounted_usd >= FREE_SHIPPING_THRESHOLD_CENTS
    shipping = 0 if free else SHIPPING_FEES[currency]
    return {
        "subtotal_cents": subtotal,
        "discount_cents": discount,
        "shipping_cents": shipping,
        "total_cents": discounted + shipping,
    }


def variant_prices(product, variant) -> tuple[int, dict[str, int]]:
    """USD price and exact local prices for one variant of a product.

    A variant may override the product's USD price (e.g. a full blind-box set).
    Local prices then scale by the same ratio so they stay consistent.
    """
    usd = variant.price_cents if variant.price_cents else product.price_cents
    if usd == product.price_cents or not product.price_cents:
        return usd, dict(product.prices)
    ratio = usd / product.price_cents
    return usd, {code: max(1, round(amount * ratio)) for code, amount in product.prices.items()}
