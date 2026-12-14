"""Visitor locale detection: IP -> country -> display currency + language.

Country is resolved in this order:
1. CDN geo headers (Cloudflare ``CF-IPCountry``, Vercel ``X-Vercel-IP-Country``, ...)
2. A GeoIP lookup of the client IP (skipped for private/loopback addresses)
3. The region part of the browser's ``Accept-Language`` (e.g. ``zh-CN`` -> CN)
4. US

Prices are always stored and charged in USD; converted prices are a display estimate.
"""

from __future__ import annotations

import ipaddress
import time

import httpx
from fastapi import APIRouter, Depends, Request

from app.config import Settings, get_settings
from app.pricing import LOCAL_PRICE_CURRENCIES, SHIPPING_FEES, ZERO_DECIMAL_CURRENCIES
from app.catalog import FREE_SHIPPING_THRESHOLD_CENTS

router = APIRouter(prefix="/api", tags=["locale"])

BASE_CURRENCY = "USD"

# Approximate USD rates used when the live rate service is unreachable.
FALLBACK_RATES: dict[str, float] = {
    "USD": 1.0, "EUR": 0.92, "GBP": 0.79, "CNY": 7.20, "JPY": 150.0, "KRW": 1370.0,
    "HKD": 7.80, "TWD": 32.0, "SGD": 1.34, "AUD": 1.52, "CAD": 1.37, "NZD": 1.66,
    "CHF": 0.88, "MXN": 18.0, "BRL": 5.40, "INR": 84.0, "THB": 35.0, "MYR": 4.50,
}
SUPPORTED_CURRENCIES = list(FALLBACK_RATES.keys())

EUROZONE = {
    "AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT",
    "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK",
}
COUNTRY_CURRENCY: dict[str, str] = {
    "US": "USD", "GB": "GBP", "CN": "CNY", "JP": "JPY", "KR": "KRW", "HK": "HKD",
    "MO": "HKD", "TW": "TWD", "SG": "SGD", "AU": "AUD", "CA": "CAD", "NZ": "NZD",
    "CH": "CHF", "LI": "CHF", "MX": "MXN", "BR": "BRL", "IN": "INR", "TH": "THB",
    "MY": "MYR", **{c: "EUR" for c in EUROZONE},
}

SUPPORTED_LANGUAGES = ["en", "de", "fr", "es"]
COUNTRY_LANGUAGE: dict[str, str] = {
    # German
    "DE": "de", "AT": "de", "LI": "de",
    # French
    "FR": "fr", "MC": "fr", "LU": "fr", "SN": "fr", "CI": "fr", "CM": "fr",
    "MA": "fr", "TN": "fr", "DZ": "fr", "HT": "fr",
    # Spanish
    "ES": "es", "MX": "es", "AR": "es", "CO": "es", "CL": "es", "PE": "es",
    "VE": "es", "EC": "es", "GT": "es", "CU": "es", "BO": "es", "DO": "es",
    "HN": "es", "PY": "es", "SV": "es", "NI": "es", "CR": "es", "PA": "es", "UY": "es",
}
# Multilingual countries: let the browser language decide (e.g. de-CH vs fr-CH).
MULTILINGUAL = {"CH", "BE", "CA"}

GEO_HEADERS = ("cf-ipcountry", "x-vercel-ip-country", "cloudfront-viewer-country", "x-country-code")

_RATES_TTL = 6 * 3600
_GEO_TTL = 24 * 3600
_rates_cache: dict = {"rates": None, "fetched_at": 0.0, "updated": None}
_geo_cache: dict[str, tuple[str | None, float]] = {}


def _client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    real = request.headers.get("x-real-ip")
    if real:
        return real.strip()
    return request.client.host if request.client else None


def _is_public_ip(ip: str | None) -> bool:
    try:
        return bool(ip) and ipaddress.ip_address(ip).is_global
    except ValueError:
        return False


def _valid_country(code: str | None) -> str | None:
    code = (code or "").strip().upper()
    return code if len(code) == 2 and code.isalpha() and code not in {"XX", "T1"} else None


def _geoip_country(ip: str, settings: Settings) -> str | None:
    cached = _geo_cache.get(ip)
    if cached and time.time() - cached[1] < _GEO_TTL:
        return cached[0]
    country = None
    try:
        res = httpx.get(
            settings.geoip_url_template.format(ip=ip),
            timeout=2.5,
            headers={"User-Agent": "bubududuland-shop/1.0"},
        )
        if res.status_code == 200:
            country = _valid_country(res.text)
    except httpx.HTTPError:
        country = None
    _geo_cache[ip] = (country, time.time())
    return country


def _accept_language(request: Request) -> tuple[str | None, str | None]:
    """Return (language, region) from the first Accept-Language entry."""
    header = request.headers.get("accept-language", "")
    first = header.split(",")[0].split(";")[0].strip()
    if not first:
        return None, None
    parts = first.replace("_", "-").split("-")
    lang = parts[0].lower()
    region = None
    for part in parts[1:]:
        if len(part) == 2 and part.isalpha():
            region = part.upper()
    if lang == "zh" and not region:
        region = "TW" if "hant" in first.lower() else "CN"
    return lang, region


def get_rates(settings: Settings) -> tuple[dict[str, float], str, str | None]:
    now = time.time()
    if _rates_cache["rates"] and now - _rates_cache["fetched_at"] < _RATES_TTL:
        return _rates_cache["rates"], "live", _rates_cache["updated"]
    if settings.exchange_rates_live:
        try:
            res = httpx.get(settings.exchange_rates_url, timeout=3.0)
            data = res.json()
            raw = data.get("rates") or {}
            rates = {c: float(raw[c]) for c in SUPPORTED_CURRENCIES if c in raw}
            if res.status_code == 200 and len(rates) == len(SUPPORTED_CURRENCIES):
                _rates_cache.update(
                    rates=rates, fetched_at=now, updated=data.get("time_last_update_utc")
                )
                return rates, "live", _rates_cache["updated"]
        except (httpx.HTTPError, ValueError, TypeError):
            pass
    return dict(FALLBACK_RATES), "fallback", None


@router.get("/locale")
def detect_locale(request: Request, settings: Settings = Depends(get_settings)) -> dict:
    country, source = None, "default"

    for header in GEO_HEADERS:
        country = _valid_country(request.headers.get(header))
        if country:
            source = "cdn-header"
            break

    if not country and settings.geoip_lookup_enabled:
        ip = _client_ip(request)
        if _is_public_ip(ip):
            country = _geoip_country(ip, settings)
            if country:
                source = "ip"

    browser_lang, browser_region = _accept_language(request)
    if not country and browser_region:
        country, source = browser_region, "browser"
    country = country or "US"

    language = None if country in MULTILINGUAL else COUNTRY_LANGUAGE.get(country)
    if not language:
        language = browser_lang if browser_lang in SUPPORTED_LANGUAGES else "en"

    rates, rates_source, rates_updated = get_rates(settings)
    return {
        "country": country,
        "country_source": source,
        "currency": COUNTRY_CURRENCY.get(country, BASE_CURRENCY),
        "language": language,
        "base_currency": BASE_CURRENCY,
        "rates": rates,
        "rates_source": rates_source,
        "rates_updated_at": rates_updated,
        "supported_currencies": SUPPORTED_CURRENCIES,
        "supported_languages": SUPPORTED_LANGUAGES,
        # Exact-price checkout: see app/pricing.py
        "local_price_currencies": list(LOCAL_PRICE_CURRENCIES),
        "zero_decimal_currencies": sorted(ZERO_DECIMAL_CURRENCIES),
        "shipping_fees": SHIPPING_FEES,
        "free_shipping_threshold_usd_cents": FREE_SHIPPING_THRESHOLD_CENTS,
    }
