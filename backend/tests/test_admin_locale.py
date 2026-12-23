from fastapi.testclient import TestClient

from app.main import app
from mock_catalog import US_ADDRESS

client = TestClient(app)

PNG_1PX = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
    b"\x00\x00\x00\rIDATx\x9cc\xf8\xcf\xc0\xf0\x1f\x00\x05\x00\x01\xff\x89\x99=\x1d\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _auth() -> dict:
    res = client.post("/api/admin/login", json={"password": "test-pass"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['token']}"}


def _payload(**overrides) -> dict:
    data = {
        "name": "Dudu Honey Cheek Plush",
        "subtitle": "Hand-made 8-inch plush",
        "description": "A squishy bear with honey cheeks.",
        "category": "Plushies",
        "mood": "Cozy",
        "land": "Cuddle Meadow",
        "price_cents": 2500,
        "image_url": "/uploads/x.png",
        "variants": [{"label": "Honey", "color_hex": "#D9A066"}],
        "translations": {"zh": {"name": "蜂蜜脸颊小熊公仔"}},
    }
    data.update(overrides)
    return data


def test_admin_requires_login():
    assert client.get("/api/admin/products").status_code == 401
    assert client.post("/api/admin/login", json={"password": "nope"}).status_code == 401
    bad = {"Authorization": "Bearer forged"}
    assert client.get("/api/admin/products", headers=bad).status_code == 401


def test_admin_product_crud_and_purchase():
    h = _auth()
    created = client.post("/api/admin/products", json=_payload(), headers=h)
    assert created.status_code == 201
    product = created.json()
    assert product["slug"] == "dudu-honey-cheek-plush"
    assert product["translations"]["zh"]["name"] == "蜂蜜脸颊小熊公仔"
    variant_id = product["variants"][0]["id"]

    shop = client.get("/api/products").json()
    assert any(p["id"] == product["id"] for p in shop)

    # Shoppers can buy the newly uploaded item
    checkout = client.post(
        "/api/checkout/session",
        json={"shipping_address": US_ADDRESS, "items": [{"product_id": product["id"], "variant_id": variant_id, "quantity": 2}]},
    )
    assert checkout.status_code == 200
    assert checkout.json()["subtotal_cents"] == 5000

    # Hide it: no longer listed or purchasable
    payload = _payload(active=False, variants=[{"id": variant_id, "label": "Honey", "color_hex": "#D9A066"}])
    updated = client.put(f"/api/admin/products/{product['id']}", json=payload, headers=h)
    assert updated.status_code == 200
    assert updated.json()["variants"][0]["id"] == variant_id
    assert all(p["id"] != product["id"] for p in client.get("/api/products").json())
    hidden_checkout = client.post(
        "/api/checkout/session",
        json={"shipping_address": US_ADDRESS, "items": [{"product_id": product["id"], "variant_id": variant_id, "quantity": 1}]},
    )
    assert hidden_checkout.status_code == 400

    assert client.delete(f"/api/admin/products/{product['id']}", headers=h).status_code == 204
    assert client.delete(f"/api/admin/products/{product['id']}", headers=h).status_code == 404


def test_admin_upload_validates_images():
    h = _auth()
    ok = client.post("/api/admin/upload", headers=h, files={"file": ("a.png", PNG_1PX, "image/png")})
    assert ok.status_code == 200
    url = ok.json()["url"]
    assert url.startswith("/uploads/") and url.endswith(".png")
    assert client.get(url).content == PNG_1PX

    fake = client.post("/api/admin/upload", headers=h, files={"file": ("a.png", b"<script>", "image/png")})
    assert fake.status_code == 415
    wrong_type = client.post("/api/admin/upload", headers=h, files={"file": ("a.txt", b"hi", "text/plain")})
    assert wrong_type.status_code == 415


def test_locale_from_cdn_header():
    data = client.get("/api/locale", headers={"CF-IPCountry": "JP"}).json()
    assert data["country"] == "JP"
    assert data["currency"] == "JPY"
    assert data["language"] == "en"  # Japanese UI not offered -> English
    assert data["rates"]["USD"] == 1.0
    assert data["rates_source"] == "fallback"


def test_locale_eurozone_and_browser_fallback():
    de = client.get("/api/locale", headers={"X-Vercel-IP-Country": "DE", "Accept-Language": "de-DE"}).json()
    assert de["currency"] == "EUR" and de["language"] == "de"

    fr = client.get("/api/locale", headers={"CF-IPCountry": "FR"}).json()
    assert fr["currency"] == "EUR" and fr["language"] == "fr"

    mx = client.get("/api/locale", headers={"Accept-Language": "es-MX,es;q=0.9"}).json()
    assert mx["country"] == "MX" and mx["currency"] == "MXN" and mx["language"] == "es"

    swiss_fr = client.get("/api/locale", headers={"CF-IPCountry": "CH", "Accept-Language": "fr-CH"}).json()
    assert swiss_fr["currency"] == "CHF" and swiss_fr["language"] == "fr"

    default = client.get("/api/locale").json()
    assert default["country"] == "US" and default["currency"] == "USD"
