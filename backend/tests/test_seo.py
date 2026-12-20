"""Server-rendered pages: real content in the HTML, per-page head, 404s, robots and sitemap."""

import json
import re

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import _mount_frontend

INDEX = """<!doctype html><html><head><meta charset="UTF-8" />
<!--seo--><title>Default</title><!--/seo-->
</head><body><div id="root"></div><script src="/assets/app.js"></script></body></html>"""


def _client(tmp_path, staging=False):
    (tmp_path / "assets").mkdir(exist_ok=True)
    (tmp_path / "assets" / "app.js").write_text("1")
    (tmp_path / "index.html").write_text(INDEX)
    app = FastAPI()
    _mount_frontend(app, tmp_path, staging)
    return TestClient(app)


@pytest.fixture
def client(tmp_path):
    return _client(tmp_path)


def jsonld(html):
    return [json.loads(m) for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)]


def test_product_page_has_content_and_structured_data(client):
    res = client.get("/products/cuddle-plush-pillow")
    assert res.status_code == 200
    html = res.text
    assert "<title>Default</title>" not in html
    assert "Cuddle" in html and "$" in html
    assert '<link rel="canonical" href="https://bubududuland.com/products/cuddle-plush-pillow"' in html
    assert 'property="og:image"' in html
    blocks = jsonld(html)
    types = {b["@type"] for b in blocks}
    assert {"Product", "BreadcrumbList"} <= types
    product = next(b for b in blocks if b["@type"] == "Product")
    offer = product["offers"][0]
    assert offer["priceCurrency"] == "USD" and offer["sku"]
    assert offer["shippingDetails"]["deliveryTime"]["transitTime"]["maxValue"] == 20
    assert offer["hasMerchantReturnPolicy"]["merchantReturnDays"] == 14
    assert "aggregateRating" not in product and "review" not in product
    assert "AggregateRating" not in html and '"Review"' not in html
    m = re.search(r"<title>(.*?)</title>", html)
    assert len(m.group(1)) <= 60
    desc = re.search(r'<meta name="description" content="(.*?)"', html).group(1)
    assert len(desc) <= 155


def test_home_has_organization(client):
    html = client.get("/").text
    types = {b["@type"] for b in jsonld(html)}
    assert {"Organization", "WebSite"} <= types
    org = next(b for b in jsonld(html) if b["@type"] == "Organization")
    assert org["legalName"] == "Auraya Limited"
    assert 'href="/products/' in html


def test_collection_page(client):
    res = client.get("/collections/home-desk")
    assert res.status_code == 200 and "Home &amp; Desk" in res.text
    assert client.get("/collections/nope").status_code == 404


def test_unknown_urls_are_real_404s(client):
    for path in ("/xyz-not-exist", "/products/not-a-product", "/a/b/c"):
        res = client.get(path)
        assert res.status_code == 404
        assert 'name="robots" content="noindex' in res.text
    assert client.head("/xyz-not-exist").status_code == 404
    assert client.head("/").status_code == 200


def test_archived_product_redirects_to_collection(client):
    from app.store import get_store

    store = get_store()
    p = next(x for x in store.all() if x.category == "Home & Desk")
    doc = store.kv.get(f"product:{p.id}")
    store.kv.set(f"product:{p.id}", dict(doc, active=False))
    try:
        res = client.get(f"/products/{p.slug}", follow_redirects=False)
        assert res.status_code == 301 and res.headers["location"] == "/collections/home-desk"
    finally:
        store.kv.set(f"product:{p.id}", doc)


def test_renamed_slug_redirects(client):
    from app.kv import get_kv

    get_kv().set("slug_redirect:old-pillow-name", "cuddle-plush-pillow")
    res = client.get("/products/old-pillow-name", follow_redirects=False)
    assert res.status_code == 301 and res.headers["location"] == "/products/cuddle-plush-pillow"


def test_robots_and_sitemap(client):
    robots = client.get("/robots.txt").text
    for bot in ("Googlebot", "Bingbot", "GPTBot", "OAI-SearchBot", "PerplexityBot", "ClaudeBot", "Google-Extended"):
        assert f"User-agent: {bot}" in robots
    assert "Disallow: /admin" in robots and "Disallow: /api/" in robots and "Disallow: /account" in robots
    assert "Sitemap: https://bubududuland.com/sitemap.xml" in robots
    sm = client.get("/sitemap.xml")
    assert sm.status_code == 200 and sm.headers["content-type"].startswith("application/xml")
    assert "/products/cuddle-plush-pillow</loc>" in sm.text and "/collections/" in sm.text


def test_staging_is_noindex_everywhere(tmp_path):
    client = _client(tmp_path, staging=True)
    assert "Disallow: /\n" in client.get("/robots.txt").text
    assert 'content="noindex, nofollow"' in client.get("/products/cuddle-plush-pillow").text


def test_private_pages_are_noindex(client):
    for path in ("/account", "/admin"):
        res = client.get(path)
        assert res.status_code == 200 and "noindex" in res.text
