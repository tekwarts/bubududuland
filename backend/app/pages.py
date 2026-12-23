"""Content pages: shipping, returns, FAQ, about, contact.

The text lives in config/pages/<language>.json, shared with the React pages, and every
number in it (days, countries, thresholds) comes from the shop settings. The server
renders the English version for crawlers and first paint; React shows the shopper's language.
"""

from __future__ import annotations

import html
import json
import re
from functools import lru_cache
from pathlib import Path

from app.site import brand, get_settings_doc

SLUGS = ("shipping", "returns", "faq", "about", "contact")

# English names for the countries we may list ("United States" etc.).
COUNTRY_NAMES = {
    "US": "United States", "CA": "Canada", "GB": "United Kingdom", "DE": "Germany", "FR": "France",
    "ES": "Spain", "IT": "Italy", "NL": "Netherlands", "AT": "Austria", "CH": "Switzerland",
    "SE": "Sweden", "NO": "Norway", "PL": "Poland", "AU": "Australia", "NZ": "New Zealand",
    "JP": "Japan", "KR": "South Korea", "SG": "Singapore", "MY": "Malaysia", "MX": "Mexico", "BR": "Brazil",
}


@lru_cache
def content() -> dict:
    here = Path(__file__).resolve()
    for base in (here.parents[1], here.parents[2]):  # container, repo
        path = base / "config" / "pages" / "en.json"
        if path.is_file():
            return json.loads(path.read_text(encoding="utf-8"))
    raise RuntimeError("config/pages/en.json is missing")


def _vars() -> dict[str, str]:
    from app.pricing import SHIPPING_FEES

    s, b = get_settings_doc(), brand()
    op = b.get("operator", {})
    free = s["free_shipping_threshold_cents"] / 100
    common = content()["common"]
    return {
        "handling": f"{s['handling_days_min']}–{s['handling_days_max']}",
        "transit": f"{s['delivery_days_min']}–{s['delivery_days_max']}",
        "days": str(s["return_days"]),
        "count": str(len(s["shipping_countries"])),
        "free": f"US${free:g}",
        "fee": f"US${SHIPPING_FEES['USD'] / 100:.2f}",
        "email": b.get("contact_email", ""),
        "tagline": b.get("tagline", ""),
        "brand": b.get("brand_name", ""),
        "legal": op.get("legal_name", ""),
        "address": op.get("address_line", ""),
        "registration": op.get("registration", ""),
        "duties": _duties(common, s),
    }


def _duties(common: dict, s: dict) -> str:
    if s["duties_included_default"]:
        return common["duties_on"]
    paid = [c for c in s["shipping_countries"] if s["duties_included_countries"].get(c)]
    if not paid:
        return common["duties_off"]
    return common["duties_some"].replace("{countries}", ", ".join(COUNTRY_NAMES.get(c, c) for c in paid))


def _fill(text: str, values: dict[str, str]) -> str:
    return re.sub(r"\{(\w+)\}", lambda m: values.get(m.group(1), m.group(0)), text)


def _inline(text: str, values: dict[str, str]) -> str:
    """Escape, then allow **bold**, [label](/path) and a clickable contact email."""
    out = html.escape(_fill(text, values))
    out = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", out)
    out = re.sub(r"\[([^\]]+)\]\((/[^)\s]*)\)", r'<a href="\2">\1</a>', out)
    email = html.escape(values["email"])
    return out.replace(email, f'<a href="mailto:{email}">{email}</a>') if email else out


def _block(block: list, values: dict[str, str]) -> str:
    kind = block[0]
    arg = block[1] if len(block) > 1 else None
    if kind == "h":
        return f"<h2>{_inline(arg, values)}</h2>"
    if kind in ("p", "lead"):
        return f"<p>{_inline(arg, values)}</p>"
    if kind in ("ul", "ol"):
        return f"<{kind}>" + "".join(f"<li>{_inline(x, values)}</li>" for x in arg) + f"</{kind}>"
    if kind == "qa":
        return "".join(f"<h3>{_inline(q, values)}</h3><p>{_inline(a, values)}</p>" for q, a in arg)
    if kind == "countries":
        names = sorted(COUNTRY_NAMES.get(c, c) for c in get_settings_doc()["shipping_countries"])
        return "<ul>" + "".join(f"<li>{html.escape(n)}</li>" for n in names) + "</ul>"
    if kind == "duties":
        return f"<p>{_inline('{duties}', values)}</p>"
    if kind == "operator":
        return f"<p>{_inline(content()['common']['operator'], values)}</p>"
    if kind == "form":  # interactive in React; crawlers and no-JS visitors get the email route
        label = content()["forms"][f"{arg}_title"]
        return f"<p>{html.escape(label)}: {_inline('{email}', values)}</p>"
    return ""


def render_page(path: str, wrap):
    from app import seo

    slug = path.removeprefix("/pages/")
    if slug not in SLUGS:
        return None
    page, values = content()["pages"][slug], _vars()
    url = seo.site_url() + path
    body = wrap(f"<h1>{html.escape(page['title'])}</h1>" + "".join(_block(b, values) for b in page["blocks"]))
    return seo.Page(
        title=f"{page['title']} | {values['brand']}",
        description=seo.clip(_fill(page["description"], values), seo.DESC_MAX),
        canonical=url,
        jsonld=[seo.breadcrumb_ld([("Home", seo.site_url() + "/"), (page["title"], url)])],
        body=body,
    )


def sitemap_entries() -> list[tuple[str, int | None]]:
    return [(f"/pages/{slug}", None) for slug in SLUGS]
