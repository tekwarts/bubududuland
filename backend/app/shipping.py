"""Where we ship, checked before any payment starts.

Rules live in config/shipping.json (shared with the bag's address form). The shopper's
address is collected in the bag, validated here, and passed to Stripe as fixed shipping
details, so it can't be changed to a place we don't serve on the payment page.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

from pydantic import BaseModel, Field


@lru_cache
def rules() -> dict:
    here = Path(__file__).resolve()
    # Container: /app/config. Repo: <root>/config.
    for candidate in (here.parents[1] / "config" / "shipping.json", here.parents[2] / "config" / "shipping.json"):
        if candidate.is_file():
            return json.loads(candidate.read_text(encoding="utf-8"))
    raise RuntimeError("config/shipping.json is missing")


class ShippingAddress(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    line1: str = Field(min_length=1, max_length=200)
    line2: str = Field(default="", max_length=200)
    city: str = Field(min_length=1, max_length=100)
    state: str = Field(default="", max_length=60)
    postal_code: str = Field(min_length=1, max_length=16)
    country: str = Field(min_length=2, max_length=2)

    def as_order_shipping(self) -> dict:
        """The shape Stripe uses, and that orders and emails already store."""
        address = {k: getattr(self, k) for k in ("line1", "line2", "city", "state", "postal_code", "country")}
        return {"name": self.name, "address": {k: v for k, v in address.items() if v}}


class ShippingNotAvailable(ValueError):
    """``code`` lets the storefront show the message in the shopper's language."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def normalize_postcode(value: str | None) -> str:
    return re.sub(r"[^A-Z0-9]", "", (value or "").upper())


def postcode_matches(country: str, postcode: str, prefix: str) -> bool:
    code, prefix = normalize_postcode(postcode), normalize_postcode(prefix)
    if not code or not prefix:
        return False
    if country == "GB":
        # Compare the outward code only: "KW1 5AB" is not in KW15.
        outward = code[:-3]
        if prefix[-1].isdigit():
            return outward == prefix
        return re.match(r"[A-Z]*", outward).group() == prefix
    return code.startswith(prefix)


def is_remote(country: str, postcode: str, extra_prefixes: list[str] | None = None) -> bool:
    """Overseas territories and remote islands (the suggested list only counts once confirmed)."""
    prefixes = list(extra_prefixes or [])
    if rules()["remote_confirmed"]:
        prefixes += [p for row in rules()["remote_suggested"].get(country, []) for p in row["prefixes"]]
    return any(postcode_matches(country, postcode, p) for p in prefixes)


def check_address(
    address: ShippingAddress, countries: list[str], remote_postcodes: dict[str, list[str]] | None = None
) -> ShippingAddress:
    """Return a tidy copy of the address, or raise ShippingNotAvailable."""
    clean = ShippingAddress.model_construct(
        **{k: re.sub(r"\s+", " ", v).strip() for k, v in address.model_dump().items()}
    )
    clean.country = clean.country.upper()
    r = rules()
    if not all((clean.name, clean.line1, clean.city, clean.postal_code)):
        raise ShippingNotAvailable("incomplete", "Please complete your shipping address.")
    if clean.country not in countries:
        raise ShippingNotAvailable("country", "Sorry, we don't ship to that country yet.")
    code = normalize_postcode(clean.postal_code)
    pattern = r["postcode_patterns"].get(clean.country)
    if pattern and not re.fullmatch(pattern, code):
        raise ShippingNotAvailable("postcode", "Please check the postcode for that country.")
    if clean.country in r["state_required"] and not clean.state:
        raise ShippingNotAvailable("state", "Please add your state, province or region.")
    if clean.country == "US":
        clean.state = _us_state(clean.state)
        military_city = re.fullmatch(r"(APO|FPO|DPO)", clean.city.replace(".", "").upper())
        if (
            clean.state not in r["us_states"]
            or military_city
            or any(code.startswith(p) for p in r["us_blocked_zip_prefixes"])
        ):
            raise ShippingNotAvailable(
                "us_region",
                "Sorry, in the United States we only ship to the 48 contiguous states and Washington, D.C. "
                "We can't ship to Alaska, Hawaii, U.S. territories or APO/FPO/DPO addresses.",
            )
    if is_remote(clean.country, code, (remote_postcodes or {}).get(clean.country)):
        raise ShippingNotAvailable("remote", "Sorry, we can't deliver to that postcode.")
    return clean


def _us_state(value: str) -> str:
    """"california" / "ca" -> "CA"; anything we don't serve is returned as typed."""
    typed = value.strip().upper()
    names = {name.upper(): code for code, name in rules()["us_states"].items()}
    return names.get(typed, typed)
