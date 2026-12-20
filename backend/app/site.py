"""Brand facts (config/site.json) and shop-wide settings.

Brand/operator facts live in one JSON file shared with the frontend. Shop settings
(shipping countries, duties switch, low-stock display, announcement…) have code
defaults here and can be overridden by the admin; overrides are stored in the KV
layer under ``site_settings`` and merged over the defaults on every read.
"""

from __future__ import annotations

import copy
import json
import os
import time
from functools import lru_cache
from pathlib import Path

from app.kv import get_kv

SETTINGS_KEY = "site_settings"


def _find_site_json() -> Path | None:
    here = Path(__file__).resolve()
    # Container: /app/config/site.json. Repo: <root>/config/site.json.
    for candidate in (here.parents[1] / "config" / "site.json", here.parents[2] / "config" / "site.json"):
        if candidate.is_file():
            return candidate
    return None


@lru_cache
def brand() -> dict:
    path = _find_site_json()
    data = json.loads(path.read_text(encoding="utf-8")) if path else {}
    return {k: v for k, v in data.items() if not k.startswith("_") and not k.endswith("_todo")}


# Countries Stripe Checkout accepts today. [TODO: Rachel 确认] replace with the
# Yanwen (燕文) destination list; remote areas go in ``remote_postcodes``.
INITIAL_SHIPPING_COUNTRIES = [
    "US", "CA", "GB", "DE", "FR", "ES", "IT", "NL", "BE", "AT", "CH",
    "IE", "PT", "SE", "DK", "FI", "NO", "PL", "AU", "NZ", "JP", "SG",
    "HK", "MX",
]

DEFAULT_SETTINGS: dict = {
    "shipping_countries": INITIAL_SHIPPING_COUNTRIES,
    # True until Rachel replaces the list above; the site then says
    # "Ships internationally" instead of "Ships to N countries".
    "shipping_countries_provisional": True,
    # {"CA": ["X0A", "X0B"], ...}: postcode prefixes we cannot deliver to.
    "remote_postcodes": {},
    "delivery_days_min": 10,
    "delivery_days_max": 20,
    "free_shipping_threshold_cents": 5000,
    # DUTIES_INCLUDED: off by default; per-country overrides {"CA": true}.
    "duties_included_default": False,
    "duties_included_countries": {},
    # "Only X left" — off until stock counts are confirmed real.
    "show_low_stock": False,
    "low_stock_threshold": 5,
    "return_days": 14,
    "announcement": {
        "enabled": True,
        "deadline": "2027-01-24",
        "text": {
            "en": "Order by Jan 24 for Valentine's delivery",
            "de": "Bis 24. Jan. bestellen für Lieferung zum Valentinstag",
            "fr": "Commandez avant le 24 janv. pour une livraison à la Saint-Valentin",
            "es": "Pide antes del 24 de enero para recibirlo en San Valentín",
        },
    },
}


def _env_duties_default() -> bool | None:
    raw = os.environ.get("DUTIES_INCLUDED", "").strip().lower()
    if raw in ("1", "true", "yes", "on"):
        return True
    if raw in ("0", "false", "no", "off"):
        return False
    return None


_cache: dict = {"at": 0.0, "value": None}
CACHE_SECONDS = 15


def get_settings_doc(fresh: bool = False) -> dict:
    """Defaults merged with the admin's overrides (cached briefly per instance)."""
    now = time.time()
    if not fresh and _cache["value"] is not None and now - _cache["at"] < CACHE_SECONDS:
        return _cache["value"]
    merged = copy.deepcopy(DEFAULT_SETTINGS)
    stored = get_kv().get(SETTINGS_KEY) or {}
    for key, value in stored.items():
        if key in merged:
            merged[key] = value
    env = _env_duties_default()
    if env is not None:
        merged["duties_included_default"] = env
    _cache.update(at=now, value=merged)
    return merged


def save_settings(changes: dict) -> dict:
    stored = get_kv().get(SETTINGS_KEY) or {}
    for key, value in changes.items():
        if key in DEFAULT_SETTINGS:
            stored[key] = value
    get_kv().set(SETTINGS_KEY, stored)
    _cache["value"] = None
    return get_settings_doc(fresh=True)


def duties_included(country: str | None) -> bool:
    s = get_settings_doc()
    if country and country.upper() in s["duties_included_countries"]:
        return bool(s["duties_included_countries"][country.upper()])
    return bool(s["duties_included_default"])


def shipping_countries() -> list[str]:
    return [c.upper() for c in get_settings_doc()["shipping_countries"]]


def is_remote_postcode(country: str | None, postcode: str | None) -> bool:
    if not country or not postcode:
        return False
    prefixes = get_settings_doc()["remote_postcodes"].get(country.upper(), [])
    norm = postcode.replace(" ", "").upper()
    return any(norm.startswith(p.replace(" ", "").upper()) for p in prefixes if p)


def public_settings() -> dict:
    """What the storefront may see (never promo codes)."""
    s = get_settings_doc()
    return {
        "brand": brand(),
        "shipping_countries": s["shipping_countries"],
        "shipping_countries_provisional": s["shipping_countries_provisional"],
        "delivery_days_min": s["delivery_days_min"],
        "delivery_days_max": s["delivery_days_max"],
        "free_shipping_threshold_cents": s["free_shipping_threshold_cents"],
        "duties_included_default": s["duties_included_default"],
        "duties_included_countries": s["duties_included_countries"],
        "show_low_stock": s["show_low_stock"],
        "low_stock_threshold": s["low_stock_threshold"],
        "return_days": s["return_days"],
        "announcement": s["announcement"],
    }
