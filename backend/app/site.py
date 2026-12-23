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

from app import shipping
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


DEFAULT_SETTINGS: dict = {
    "shipping_countries": shipping.rules()["countries"],
    # When True the site says "Ships internationally" instead of "Ships to N countries".
    "shipping_countries_provisional": False,
    # {"CA": ["X0A", "X0B"], ...}: extra postcode prefixes we cannot deliver to.
    "remote_postcodes": {},
    # Business days to pack an order, then calendar days in transit.
    "handling_days_min": 3,
    "handling_days_max": 7,
    "delivery_days_min": 10,
    "delivery_days_max": 20,
    "free_shipping_threshold_cents": 5000,
    # Who pays duties: the customer by default; we pay for the countries set to True here.
    "duties_included_default": False,
    "duties_included_countries": {"US": True},
    # "Only X left" — off until stock counts are confirmed real.
    "show_low_stock": False,
    "low_stock_threshold": 5,
    "return_days": 14,
    "announcement": {
        "enabled": True,
        # Last day it is shown (Toronto time).
        "deadline": "2027-01-20",
        "text": {
            "en": "Order by Jan 20 for the best chance of Valentine's delivery",
            "de": "Am besten bis 20. Januar bestellen, damit es zum Valentinstag klappen kann",
            "fr": "Commande d'ici le 20 janvier pour mettre toutes les chances de ton côté avant la Saint-Valentin",
            "es": "Haz tu pedido hasta el 20 de enero para tener más opciones de recibirlo por San Valentín",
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


def handling_text() -> str:
    s = get_settings_doc()
    return f"{s['handling_days_min']}–{s['handling_days_max']} business days"


def transit_text() -> str:
    s = get_settings_doc()
    return f"{s['delivery_days_min']}–{s['delivery_days_max']} days"


def public_settings() -> dict:
    """What the storefront may see (never promo codes)."""
    s = get_settings_doc()
    return {
        "brand": brand(),
        "shipping_countries": s["shipping_countries"],
        "shipping_countries_provisional": s["shipping_countries_provisional"],
        "handling_days_min": s["handling_days_min"],
        "handling_days_max": s["handling_days_max"],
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
