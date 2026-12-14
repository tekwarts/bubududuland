"""Currency constants with no app imports (safe to use from schemas)."""

BASE_CURRENCY = "USD"

# Currencies the admin can set exact local prices for.
LOCAL_PRICE_CURRENCIES: tuple[str, ...] = ("EUR", "GBP", "JPY", "CAD", "AUD")

# Stripe zero-decimal currencies among the ones we support.
ZERO_DECIMAL_CURRENCIES = frozenset({"JPY", "KRW"})
