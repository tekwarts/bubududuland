"""Gallery images, stock, optimistic locking, local-currency pricing, login limit, migration."""

import json
import uuid

import httpx
from fastapi.testclient import TestClient

from app.kv import FileKV, RedisKV
from app.main import app
from app.schemas import Product
from app.store import ProductStore
from mock_catalog import US_ADDRESS

client = TestClient(app)


def _auth() -> dict:
    res = client.post("/api/admin/login", json={"password": "test-pass"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['token']}"}


def _payload(**overrides) -> dict:
    data = {
        "name": f"Bubu Mochi Keychain {uuid.uuid4().hex[:6]}",
        "category": "Keychains",
        "mood": "Sweet",
        "land": "Cuddle Meadow",
        "price_cents": 2000,
        "images": ["/uploads/a.webp", "/uploads/b.webp"],
        "variants": [{"label": "Cream", "color_hex": "#FAF6F0", "stock": 3}],
        "details": {"materials": "PVC", "dimensions": "6 cm", "care": "Wipe clean"},
    }
    data.update(overrides)
    return data


def _create(h, **overrides) -> dict:
    res = client.post("/api/admin/products", json=_payload(**overrides), headers=h)
    assert res.status_code == 201, res.text
    return res.json()


def _buy(product, qty=1, currency="USD"):
    return client.post(
        "/api/checkout/session",
        json={
            "shipping_address": US_ADDRESS, "items": [{"product_id": product["id"], "variant_id": product["variants"][0]["id"], "quantity": qty}],
            "currency": currency,
        },
    )


def test_gallery_and_details_round_trip():
    h = _auth()
    p = _create(h)
    assert p["images"] == ["/uploads/a.webp", "/uploads/b.webp"]
    assert p["image_url"] == "/uploads/a.webp"
    assert p["details"]["materials"] == "PVC"
    assert p["version"] == 1

    # Legacy clients that send only image_url still work.
    legacy = _create(h, images=[], image_url="/uploads/legacy.png")
    assert legacy["images"] == ["/uploads/legacy.png"]

    # No image at all is rejected.
    res = client.post("/api/admin/products", json=_payload(images=[]), headers=h)
    assert res.status_code == 422


def test_stock_limits_and_decrements_once_per_paid_order():
    h = _auth()
    p = _create(h)
    assert p["variants"][0]["stock"] == 3

    assert _buy(p, qty=4).status_code == 400  # more than available
    assert _buy(p, qty=2).status_code == 200  # demo checkout = paid immediately
    fresh = client.get(f"/api/admin/products/{p['id']}", headers=h).json()
    assert fresh["variants"][0]["stock"] == 1

    from app.store import get_store
    from app.stripe_service import list_orders

    order = next(o for o in list_orders(5) if o.items[0].product_id == p["id"])
    assert get_store().apply_sale(order.session_id, order.items) is False  # idempotent
    assert client.get(f"/api/admin/products/{p['id']}", headers=h).json()["variants"][0]["stock"] == 1

    assert _buy(p, qty=1).status_code == 200
    sold_out = _buy(p, qty=1)
    assert sold_out.status_code == 400 and "out of stock" in sold_out.json()["detail"]


def test_admin_save_does_not_reset_stock_sold_meanwhile():
    h = _auth()
    p = _create(h)
    stale_form = _payload(name=p["name"], expected_version=p["version"])
    stale_form["variants"][0].update(id=p["variants"][0]["id"], stock=3, stock_base=3)
    assert _buy(p, qty=1).status_code == 200  # a sale happens while the form is open
    saved = client.put(f"/api/admin/products/{p['id']}", json=stale_form, headers=h)
    assert saved.status_code == 200
    assert saved.json()["variants"][0]["stock"] == 2  # untouched stock keeps the sale

    # Admin restocks +10 from the stale view (2 → 12, not 13).
    restock = _payload(name=p["name"], expected_version=2)
    restock["variants"][0].update(id=p["variants"][0]["id"], stock=13, stock_base=3)
    res = client.put(f"/api/admin/products/{p['id']}", json=restock, headers=h)
    assert res.json()["variants"][0]["stock"] == 12


def test_concurrent_edit_is_rejected_with_409():
    h = _auth()
    p = _create(h)
    first = client.put(
        f"/api/admin/products/{p['id']}", json=_payload(name="Edit A", expected_version=1), headers=h
    )
    assert first.status_code == 200 and first.json()["version"] == 2
    second = client.put(
        f"/api/admin/products/{p['id']}", json=_payload(name="Edit B", expected_version=1), headers=h
    )
    assert second.status_code == 409
    assert client.get(f"/api/admin/products/{p['id']}", headers=h).json()["name"] == "Edit A"


def test_local_price_is_charged_exactly_in_that_currency():
    h = _auth()
    p = _create(h, prices={"eur": 1790, "JPY": 2800}, variants=[{"label": "Cream", "color_hex": "#FAF6F0"}])
    assert p["prices"] == {"EUR": 1790, "JPY": 2800}

    eur = _buy(p, qty=2, currency="EUR").json()
    assert eur["currency"] == "eur"
    assert eur["subtotal_cents"] == 3580
    assert eur["shipping_cents"] == 499  # $40 USD value is under the $50 free-shipping line
    eur3 = _buy(p, qty=3, currency="EUR").json()
    assert eur3["shipping_cents"] == 0 and eur3["total_cents"] == 5370
    jpy = _buy(p, qty=1, currency="JPY").json()
    assert jpy["currency"] == "jpy" and jpy["subtotal_cents"] == 2800 and jpy["shipping_cents"] == 800

    # No GBP price → falls back to a USD charge.
    gbp = _buy(p, qty=1, currency="GBP").json()
    assert gbp["currency"] == "usd" and gbp["subtotal_cents"] == 2000


def test_unsupported_local_price_currency_rejected():
    h = _auth()
    res = client.post("/api/admin/products", json=_payload(prices={"XYZ": 100}), headers=h)
    assert res.status_code == 422


def test_login_is_rate_limited_per_ip():
    ip = {"X-Forwarded-For": "203.0.113.77"}
    for _ in range(10):
        assert client.post("/api/admin/login", json={"password": "nope"}, headers=ip).status_code == 401
    assert client.post("/api/admin/login", json={"password": "test-pass"}, headers=ip).status_code == 429
    # A spoofed left-most X-Forwarded-For entry doesn't reset the counter.
    spoofed = {"X-Forwarded-For": "10.9.9.9, 203.0.113.77"}
    assert client.post("/api/admin/login", json={"password": "test-pass"}, headers=spoofed).status_code == 429
    # Other IPs are unaffected.
    other = {"X-Forwarded-For": "203.0.113.78"}
    assert client.post("/api/admin/login", json={"password": "test-pass"}, headers=other).status_code == 200


def test_locale_exposes_local_pricing_rules():
    data = client.get("/api/locale").json()
    assert "EUR" in data["local_price_currencies"]
    assert data["shipping_fees"]["JPY"] == 800
    assert "JPY" in data["zero_decimal_currencies"]


def test_legacy_single_key_catalog_is_migrated(tmp_path):
    kv = FileKV(tmp_path)
    old = Product(
        id="prod_old",
        slug="old",
        name="Old Plush",
        subtitle="",
        description="",
        category="Plushies",
        mood="Cozy",
        land="Cuddle Meadow",
        price_cents=1000,
        image_url="/images/x.png",
        mockup_type="photo",
        variants=[{"id": "v1", "label": "One", "color_hex": "#FFFFFF"}],
    ).model_dump(mode="json")
    old.pop("images")
    kv.set("products", [old])
    store = ProductStore(kv)
    products = store.all()
    assert [p.id for p in products] == ["prod_old"]
    assert products[0].images == ["/images/x.png"]
    assert kv.get("catalog_version") == 2
    # Second store instance doesn't duplicate anything.
    assert [p.id for p in ProductStore(kv).all()] == ["prod_old"]


def test_redis_kv_counters_and_mget():
    store: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        op, *args = json.loads(request.content)
        if op == "MGET":
            return httpx.Response(200, json={"result": [store.get(k) for k in args]})
        if op == "SET":
            store[args[0]] = args[1]
            return httpx.Response(200, json={"result": "OK"})
        if op == "INCRBY":
            store[args[0]] = str(int(store.get(args[0], "0")) + int(args[1]))
            return httpx.Response(200, json={"result": int(store[args[0]])})
        return httpx.Response(200, json={"result": 1})

    kv = RedisKV("https://example.upstash.io", "tok")
    kv.client = httpx.Client(transport=httpx.MockTransport(handler))
    kv.set_counter("stock:p:v", 5)
    assert kv.incr("stock:p:v", -2) == 3
    assert kv.counters(["stock:p:v", "missing"]) == [3, None]
    kv.set("product:a", {"id": "a"})
    assert kv.mget(["product:a", "product:b"]) == [{"id": "a"}, None]
    assert kv.mget([]) == []


def test_variant_price_and_image_override():
    h = _auth()
    p = _create(
        h,
        price_cents=300,
        prices={"EUR": 280},
        variants=[
            {"label": "Single box", "color_hex": "#FAF6F0"},
            {"label": "Full set", "color_hex": "#FAF6F0", "price_cents": 3600, "image_url": "/uploads/set.webp"},
        ],
    )
    single, full = p["variants"]
    assert single["price_cents"] is None and full["price_cents"] == 3600
    assert full["image_url"] == "/uploads/set.webp"
    res = client.post(
        "/api/checkout/session",
        json={"shipping_address": US_ADDRESS, "items": [{"product_id": p["id"], "variant_id": full["id"], "quantity": 2}], "currency": "USD"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["subtotal_cents"] == 7200
    res = client.post(
        "/api/checkout/session",
        json={"shipping_address": US_ADDRESS, "items": [{"product_id": p["id"], "variant_id": full["id"], "quantity": 1}], "currency": "EUR"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["currency"].lower() == "eur"
    assert res.json()["subtotal_cents"] == 3360  # 280 * 12


def test_drop_alert_subscribe_is_idempotent_and_listed_for_admin():
    for _ in range(2):
        res = client.post("/api/subscribe", json={"email": " Fan@Example.com ", "language": "en"})
        assert res.status_code == 200, res.text
    assert client.post("/api/subscribe", json={"email": "not-an-email"}).status_code == 422
    subs = client.get("/api/admin/subscribers", headers=_auth()).json()
    assert [s["email"] for s in subs].count("fan@example.com") == 1
    assert client.get("/api/admin/subscribers").status_code == 401
