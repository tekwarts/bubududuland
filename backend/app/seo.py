"""Server-rendered HTML for crawlers and first paint.

The shop is a React app, but every public URL is answered by FastAPI with the
built index.html plus, filled in here:

- a per-page <head>: title, description, canonical, Open Graph / Twitter, JSON-LD
- readable content inside <div id="root"> (product names, prices, descriptions,
  photos, links), which React replaces when it starts
- the right status code: 404 for unknown pages, 301 for renamed / archived products

Crawlers (and shoppers on slow phones) get real content without running JS, and
checkout / sign-in keep running in React exactly as before.
"""

from __future__ import annotations

import html
import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path

from app.kv import get_kv
from app.schemas import Product
from app.shipping import rules as shipping_rules
from app.site import brand, get_settings_doc, handling_text, transit_text
from app.store import get_store, resolve_slug_redirect

TITLE_MAX = 60
HERO_POSTER = "/videos/sunset-hug.jpg"  # first frame of the home hero film
DESC_MAX = 155

# Pages that exist only in React (no product data needed) and are fine to index.
STATIC_PAGES: dict[str, dict] = {
    "/privacy": {"title": "Privacy Policy", "description": "How {brand} collects, uses and protects your data."},
    "/terms": {"title": "Terms of Service", "description": "The terms for shopping at {brand}."},
}
# Pages served to the browser but kept out of search results.
PRIVATE_PAGES = ("/account", "/admin")


# ---------- small helpers ----------
def e(value) -> str:
    return html.escape(str(value or ""), quote=True)


def site_url() -> str:
    return brand().get("site_url", "https://bubududuland.com").rstrip("/")


def money(cents: int) -> str:
    return f"${cents / 100:,.2f}"


def clip(text: str, limit: int) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) <= limit:
        return text
    cut = text[: limit - 1].rsplit(" ", 1)[0].rstrip(",;:—-")
    return cut + "…"


def iso_date(ts: int | None) -> str | None:
    return datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d") if ts else None


@lru_cache
def collections() -> list[dict]:
    here = Path(__file__).resolve()
    for candidate in (here.parents[1] / "config" / "collections.json", here.parents[2] / "config" / "collections.json"):
        if candidate.is_file():
            return json.loads(candidate.read_text(encoding="utf-8"))
    return []


def collection_by_slug(slug: str) -> dict | None:
    return next((c for c in collections() if c["slug"] == slug), None)


def is_pair_product(p: Product) -> bool:
    return any(v.pair_of for v in p.variants)


def in_collection(p: Product, c: dict) -> bool:
    if c.get("category"):
        return p.category == c["category"]
    if c.get("pairs"):
        return is_pair_product(p)
    if c.get("max_price_cents"):
        return p.price_cents <= c["max_price_cents"]
    return False


def primary_collection(p: Product) -> dict | None:
    return next((c for c in collections() if c.get("category") == p.category), None)


def variant_price(p: Product, v) -> int:
    return v.price_cents or p.price_cents


def variant_in_stock(v) -> bool:
    return v.in_stock and v.stock != 0


def price_range(p: Product) -> tuple[int, int]:
    prices = [variant_price(p, v) for v in p.variants] or [p.price_cents]
    return min(prices), max(prices)


def alt_for(p: Product, url: str, index: int, lang: str = "en") -> str:
    """Admin-written alt text, else "Product – variant", else "Product – photo N"."""
    custom = (p.image_alts.get(url) or {}).get(lang) or (p.image_alts.get(url) or {}).get("en")
    if custom:
        return custom
    variant = next((v for v in p.variants if v.image_url == url), None)
    if variant:
        return f"{p.name} – {variant.label}"
    return p.name if index == 0 else f"{p.name} – photo {index + 1}"


def card_src(p: Product, url: str) -> str:
    meta = p.image_meta.get(url) or {}
    return meta.get("webp_600") or url


def product_title(p: Product) -> str:
    if p.seo_title:
        return clip(p.seo_title, TITLE_MAX)
    suffix = f" | {brand().get('brand_name', '')}"
    return p.name + suffix if len(p.name + suffix) <= TITLE_MAX else clip(p.name, TITLE_MAX)


def product_description(p: Product) -> str:
    if p.seo_description:
        return clip(p.seo_description, DESC_MAX)
    low, _ = price_range(p)
    lead = p.subtitle or p.description
    return clip(f"{p.name}. {lead}. From {money(low)}, shipped from Toronto.", DESC_MAX)


# ---------- page model ----------
@dataclass
class Page:
    status: int = 200
    title: str = ""
    description: str = ""
    canonical: str | None = None
    og_image: str | None = None
    og_image_alt: str = ""
    og_type: str = "website"
    jsonld: list[dict] = field(default_factory=list)
    body: str = ""
    noindex: bool = False
    redirect: str | None = None
    # Above-the-fold image to fetch early (LCP).
    preload_image: str | None = None


# ---------- JSON-LD ----------
def organization_ld() -> dict:
    b = brand()
    op = b.get("operator", {})
    return {
        "@context": "https://schema.org",
        "@type": "Organization",
        "@id": f"{site_url()}/#organization",
        "name": b.get("brand_name"),
        "legalName": op.get("legal_name"),
        "url": site_url() + "/",
        "logo": f"{site_url()}/icon-512.png",
        "email": b.get("contact_email"),
        "address": {
            "@type": "PostalAddress",
            "streetAddress": op.get("street"),
            "addressLocality": op.get("locality"),
            "addressRegion": "Hong Kong",
            "addressCountry": op.get("country_code"),
        },
    }


def website_ld() -> dict:
    return {
        "@context": "https://schema.org",
        "@type": "WebSite",
        "@id": f"{site_url()}/#website",
        "name": brand().get("brand_name"),
        "url": site_url() + "/",
        "publisher": {"@id": f"{site_url()}/#organization"},
    }


def breadcrumb_ld(items: list[tuple[str, str]]) -> dict:
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": name, "item": url}
            for i, (name, url) in enumerate(items)
        ],
    }


def _shipping_details(price_cents: int) -> dict:
    s = get_settings_doc()
    free = price_cents >= s["free_shipping_threshold_cents"]
    from app.pricing import SHIPPING_FEES

    return {
        "@type": "OfferShippingDetails",
        "shippingRate": {
            "@type": "MonetaryAmount",
            "value": "0.00" if free else f"{SHIPPING_FEES['USD'] / 100:.2f}",
            "currency": "USD",
        },
        # United States: only the states we serve (no Alaska, Hawaii, territories or military mail).
        "shippingDestination": [
            {"@type": "DefinedRegion", "addressCountry": c}
            | ({"addressRegion": list(shipping_rules()["us_states"])} if c == "US" else {})
            for c in s["shipping_countries"]
        ],
        "deliveryTime": {
            "@type": "ShippingDeliveryTime",
            "handlingTime": {
                "@type": "QuantitativeValue",
                "minValue": s["handling_days_min"],
                "maxValue": s["handling_days_max"],
                "unitCode": "DAY",
            },
            "transitTime": {
                "@type": "QuantitativeValue",
                "minValue": s["delivery_days_min"],
                "maxValue": s["delivery_days_max"],
                "unitCode": "DAY",
            },
        },
    }


def _return_policy() -> dict:
    s = get_settings_doc()
    return {
        "@type": "MerchantReturnPolicy",
        "applicableCountry": s["shipping_countries"],
        "returnPolicyCountry": brand().get("ships_from_country"),
        "returnPolicyCategory": "https://schema.org/MerchantReturnFiniteReturnWindow",
        "merchantReturnDays": s["return_days"],
        "returnMethod": "https://schema.org/ReturnByMail",
        "itemCondition": "https://schema.org/NewCondition",
        # Changed your mind: the buyer pays postage. Faulty or wrong item: we do.
        "returnFees": "https://schema.org/ReturnFeesCustomerResponsibility",
        "customerRemorseReturnFees": "https://schema.org/ReturnFeesCustomerResponsibility",
        "itemDefectReturnFees": "https://schema.org/FreeReturn",
        "refundType": "https://schema.org/FullRefund",
        "merchantReturnLink": f"{site_url()}/pages/returns",
    }


def product_ld(p: Product, url: str) -> dict:
    offers = []
    for v in p.variants:
        price = variant_price(p, v)
        offers.append(
            {
                "@type": "Offer",
                "name": v.label,
                "sku": v.sku or f"{p.slug}--{v.id}",
                "url": f"{url}?variant={v.id}",
                "price": f"{price / 100:.2f}",
                "priceCurrency": "USD",
                "availability": "https://schema.org/InStock"
                if variant_in_stock(v)
                else "https://schema.org/OutOfStock",
                "itemCondition": "https://schema.org/NewCondition",
                "seller": {"@id": f"{site_url()}/#organization"},
                "shippingDetails": _shipping_details(price),
                "hasMerchantReturnPolicy": _return_policy(),
            }
        )
    # No Review / AggregateRating on purpose (see the brief): there are no
    # website reviews yet, and Etsy reviews must never count toward a rating.
    return {
        "@context": "https://schema.org",
        "@type": "Product",
        "name": p.name,
        "description": clip(p.description or p.subtitle, 5000),
        "image": [p.image_meta.get(u, {}).get("webp") or u for u in p.images],
        "sku": p.slug,
        "url": url,
        "category": p.category,
        "offers": offers,
    }


# ---------- HTML fragments ----------
def _nav() -> str:
    links = "".join(f'<li><a href="/collections/{e(c["slug"])}">{e(c["title"])}</a></li>' for c in collections())
    return (
        f'<header class="ssr-header"><a class="ssr-brand" href="/">{e(brand().get("brand_name"))}</a>'
        f'<nav aria-label="Collections"><ul>{links}</ul></nav></header>'
    )


def _footer() -> str:
    b = brand()
    op = b.get("operator", {})
    return (
        '<footer class="ssr-footer">'
        f"<p>{e(b.get('brand_name'))} is operated by {e(op.get('legal_name'))}, {e(op.get('address_line'))}.</p>"
        f'<p><a href="mailto:{e(b.get("contact_email"))}">{e(b.get("contact_email"))}</a> · '
        '<a href="/pages/shipping">Shipping</a> · <a href="/pages/returns">Returns</a> · '
        '<a href="/pages/faq">FAQ</a> · <a href="/pages/about">About</a> · <a href="/pages/contact">Contact</a> · '
        '<a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p></footer>'
    )


def _card(p: Product, eager: bool = False) -> str:
    low, high = price_range(p)
    price = money(low) if low == high else f"From {money(low)}"
    meta = p.image_meta.get(p.image_url) or {}
    size = f' width="{meta["w"]}" height="{meta["h"]}"' if meta.get("w") else ""
    loading = "" if eager else ' loading="lazy"'
    return (
        f'<li class="ssr-card"><a href="/products/{e(p.slug)}">'
        f'<img src="{e(card_src(p, p.image_url))}" alt="{e(alt_for(p, p.image_url, 0))}"{size}{loading}>'
        f"<span class=\"ssr-card-name\">{e(p.name)}</span> <span class=\"ssr-card-price\">{e(price)}</span></a></li>"
    )


def _grid(products: list[Product], eager: int = 4) -> str:
    return '<ul class="ssr-grid">' + "".join(_card(p, i < eager) for i, p in enumerate(products)) + "</ul>"


def _wrap(inner: str) -> str:
    return f'<div class="ssr">{_nav()}<main class="ssr-main">{inner}</main>{_footer()}</div>'


# ---------- pages ----------
def home_page(products: list[Product]) -> Page:
    b = brand()
    cols = "".join(
        f'<li><a href="/collections/{e(c["slug"])}">{e(c["title"])}</a> – {e(c["description"])}</li>'
        for c in collections()
    )
    hero = HERO_POSTER
    body = _wrap(
        f'<img class="ssr-hero" src="{hero}" alt="Bubu and Dudu hugging at sunset" width="1150" height="560" fetchpriority="high">'
        f"<h1>{e(b.get('brand_name'))}: Bubu &amp; Dudu plush, blind boxes &amp; gifts</h1>"
        f"<p>{e(b.get('tagline'))}. {e(b.get('sub_tagline'))}.</p>"
        f"<p>Packed in {e(b.get('ships_from'))} in {e(handling_text())}, then {e(transit_text())} in transit.</p>"
        f"<h2>Shop by collection</h2><ul class=\"ssr-collections\">{cols}</ul>"
        f"<h2>All products</h2>{_grid(products)}"
    )
    return Page(
        title=f"{b.get('brand_name')} — Bubu & Dudu Plush, Blind Boxes & Gifts"[:TITLE_MAX],
        description=clip(
            "Matching gifts for you & your loved one: Bubu & Dudu plush charms, blind boxes and bags. "
            f"Ships from Toronto to {len(get_settings_doc()['shipping_countries'])} countries.",
            DESC_MAX,
        ),
        canonical=site_url() + "/",
        og_image=f"{site_url()}/og-image.jpg",
        og_image_alt="Bubu and Dudu hugging next to the words Bubu & Dudu Land",
        jsonld=[organization_ld(), website_ld()],
        body=body,
        preload_image=hero,
    )


def collection_page(c: dict, products: list[Product]) -> Page:
    url = f"{site_url()}/collections/{c['slug']}"
    items = [p for p in products if in_collection(p, c)]
    body = _wrap(
        f'<nav class="ssr-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>{e(c["title"])}</span></nav>'
        f"<h1>{e(c['title'])}</h1><p>{e(c['description'])}</p>"
        f"<p>{len(items)} products</p>{_grid(items)}"
    )
    title = f"{c['title']} | {brand().get('brand_name')}"
    return Page(
        title=title if len(title) <= TITLE_MAX else clip(c["title"], TITLE_MAX),
        description=clip(c["description"], DESC_MAX),
        canonical=url,
        og_image=(items[0].image_meta.get(items[0].image_url, {}).get("webp") or items[0].image_url) if items else None,
        og_image_alt=c["title"],
        jsonld=[breadcrumb_ld([("Home", site_url() + "/"), (c["title"], url)])],
        body=body,
    )


def product_page(p: Product, products: list[Product]) -> Page:
    url = f"{site_url()}/products/{p.slug}"
    col = primary_collection(p)
    crumbs = [("Home", site_url() + "/")]
    if col:
        crumbs.append((col["title"], f"{site_url()}/collections/{col['slug']}"))
    crumbs.append((p.name, url))
    crumb_html = " › ".join(
        [f'<a href="/">Home</a>']
        + ([f'<a href="/collections/{e(col["slug"])}">{e(col["title"])}</a>'] if col else [])
        + [f"<span>{e(p.name)}</span>"]
    )
    photos = ""
    for i, src in enumerate(p.images):
        meta = p.image_meta.get(src) or {}
        size = f' width="{meta["w"]}" height="{meta["h"]}"' if meta.get("w") else ""
        attrs = ' fetchpriority="high"' if i == 0 else ' loading="lazy"'
        img = f'<img src="{e(src)}" alt="{e(alt_for(p, src, i))}"{size}{attrs}>'
        if meta.get("webp"):
            img = f'<picture><source type="image/webp" srcset="{e(meta["webp"])}">{img}</picture>'
        photos += img
    variants = "".join(
        f"<li>{e(v.label)} — {e(money(variant_price(p, v)))}"
        f"{'' if variant_in_stock(v) else ' (sold out)'}</li>"
        for v in p.variants
    )
    details = "".join(
        f"<dt>{label}</dt><dd>{e(value)}</dd>"
        for label, value in (
            ("Materials", p.details.materials),
            ("Size", p.details.dimensions),
            ("Care", p.details.care),
        )
        if value
    )
    low, high = price_range(p)
    price = money(low) if low == high else f"{money(low)} – {money(high)}"
    related = [x for x in products if x.id != p.id and col and in_collection(x, col)][:4]
    paragraphs = "".join(f"<p>{e(para)}</p>" for para in re.split(r"\n{2,}", p.description) if para.strip())
    body = _wrap(
        f'<nav class="ssr-crumbs" aria-label="Breadcrumb">{crumb_html}</nav>'
        f'<article class="ssr-product"><div class="ssr-photos">{photos}</div><div>'
        f"<h1>{e(p.name)}</h1><p class=\"ssr-price\">{e(price)}</p>"
        f"<p>{e(p.subtitle)}</p>{paragraphs}"
        f"<h2>Options</h2><ul>{variants}</ul>"
        + (f"<h2>Details</h2><dl>{details}</dl>" if details else "")
        + f"<p>Packed in Toronto in {e(handling_text())}, then {e(transit_text())} in transit. "
        f'<a href="/pages/shipping">Shipping</a> · <a href="/pages/returns">14-day returns</a></p>'
        "</div></article>"
        + (f"<h2>You may also like</h2>{_grid(related, 0)}" if related else "")
    )
    return Page(
        title=product_title(p),
        description=product_description(p),
        canonical=url,
        og_image=p.image_url,  # original JPEG/PNG: the widest link-preview support
        og_image_alt=alt_for(p, p.image_url, 0),
        og_type="product",
        jsonld=[product_ld(p, url), breadcrumb_ld(crumbs)],
        body=body,
        preload_image=(p.image_meta.get(p.image_url) or {}).get("webp") or p.image_url,
    )


def not_found_page(products: list[Product]) -> Page:
    picks = [p for p in products if any(variant_in_stock(v) for v in p.variants)][:8]
    body = _wrap(
        "<h1>Page not found</h1><p>Sorry, we couldn't find that page. Here are a few favourites instead.</p>"
        f'<p><a href="/">Back to the shop</a></p>{_grid(picks)}'
    )
    return Page(status=404, title=f"Page not found | {brand().get('brand_name')}", description="", body=body, noindex=True)


def static_page(path: str) -> Page:
    meta = STATIC_PAGES[path]
    name = brand().get("brand_name", "")
    return Page(
        title=f"{meta['title']} | {name}",
        description=meta["description"].format(brand=name),
        canonical=site_url() + path,
        body=_wrap(f"<h1>{e(meta['title'])}</h1>"),
    )


# ---------- routing ----------
def _normalize(path: str) -> str:
    return "/" + path.strip("/") if path.strip("/") else "/"


def render(path: str) -> Page:
    path = _normalize(path)
    if path.startswith(PRIVATE_PAGES):
        return Page(title=brand().get("brand_name", ""), noindex=True)
    if path in STATIC_PAGES:
        return static_page(path)
    from app import pages as content_pages

    if path.startswith("/pages/"):
        page = content_pages.render_page(path, _wrap)
        if page:
            return page

    store = get_store()
    products = store.all(include_inactive=True)
    active = [p for p in products if p.active]
    if path == "/":
        return home_page(active)
    m = re.fullmatch(r"/collections/([a-z0-9-]+)", path)
    if m:
        c = collection_by_slug(m.group(1))
        return collection_page(c, active) if c else not_found_page(active)
    m = re.fullmatch(r"/products/([a-z0-9-]+)", path)
    if m:
        slug = m.group(1)
        p = next((x for x in products if x.slug == slug), None)
        if p and p.active:
            return product_page(p, active)
        if p and not p.active:
            col = primary_collection(p)
            return Page(status=301, redirect=f"/collections/{col['slug']}" if col else "/")
        target = resolve_slug_redirect(get_kv(), slug)
        if target:
            return Page(status=301, redirect=f"/products/{target}")
    return not_found_page(active)


# ---------- document assembly ----------
HEAD_START = "<!--seo-->"
HEAD_END = "<!--/seo-->"


def head_html(page: Page, staging: bool) -> str:
    out = [f"<title>{e(page.title)}</title>"]
    if page.preload_image:
        out.append(f'<link rel="preload" as="image" href="{e(page.preload_image)}" fetchpriority="high" />')
    if page.description:
        out.append(f'<meta name="description" content="{e(page.description)}" />')
    if page.noindex or staging:
        out.append('<meta name="robots" content="noindex, nofollow" />')
    if page.canonical:
        out.append(f'<link rel="canonical" href="{e(page.canonical)}" />')
    name = brand().get("brand_name", "")
    og = {
        "og:type": page.og_type,
        "og:site_name": name,
        "og:title": page.title,
        "og:description": page.description,
        "og:url": page.canonical,
        "og:image": page.og_image,
        "og:image:alt": page.og_image_alt if page.og_image else None,
    }
    out += [f'<meta property="{k}" content="{e(v)}" />' for k, v in og.items() if v]
    tw = {
        "twitter:card": "summary_large_image" if page.og_image else "summary",
        "twitter:title": page.title,
        "twitter:description": page.description,
        "twitter:image": page.og_image,
    }
    out += [f'<meta name="{k}" content="{e(v)}" />' for k, v in tw.items() if v]
    for block in page.jsonld:
        data = json.dumps(block, ensure_ascii=False).replace("</", "<\\/")
        out.append(f'<script type="application/ld+json">{data}</script>')
    return "\n    ".join(out)


def assemble(index_html: str, page: Page, staging: bool) -> str:
    start, end = index_html.find(HEAD_START), index_html.find(HEAD_END)
    head = head_html(page, staging)
    if start != -1 and end != -1:
        doc = index_html[: start + len(HEAD_START)] + "\n    " + head + "\n    " + index_html[end:]
    else:
        doc = index_html.replace("</head>", f"    {head}\n  </head>", 1)
    if page.body:
        doc = doc.replace('<div id="root"></div>', f'<div id="root">{page.body}</div>', 1)
    return doc


# ---------- robots.txt / sitemap.xml ----------
CRAWLERS = ["Googlebot", "Bingbot", "GPTBot", "OAI-SearchBot", "PerplexityBot", "ClaudeBot", "Google-Extended", "*"]
DISALLOW = ["/admin", "/account", "/api/", "/cart", "/checkout", "/*?checkout="]


def robots_txt() -> str:
    lines = []
    for bot in CRAWLERS:
        lines.append(f"User-agent: {bot}")
        lines.append("Allow: /")
        lines += [f"Disallow: {d}" for d in DISALLOW]
        lines.append("")
    lines.append(f"Sitemap: {site_url()}/sitemap.xml")
    return "\n".join(lines) + "\n"


def sitemap_xml(extra_pages: list[tuple[str, int | None]] | None = None) -> str:
    products = get_store().all()
    newest = max((p.updated_at or 0 for p in products), default=0) or None
    urls: list[tuple[str, str | None]] = [(site_url() + "/", iso_date(newest))]
    for c in collections():
        members = [p for p in products if in_collection(p, c)]
        if members:
            urls.append(
                (f"{site_url()}/collections/{c['slug']}", iso_date(max((p.updated_at or 0) for p in members) or None))
            )
    for p in products:
        urls.append((f"{site_url()}/products/{p.slug}", iso_date(p.updated_at)))
    for path, ts in extra_pages or []:
        urls.append((site_url() + path, iso_date(ts)))
    body = "".join(
        f"<url><loc>{e(loc)}</loc>" + (f"<lastmod>{mod}</lastmod>" if mod else "") + "</url>" for loc, mod in urls
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>\n'
    )
