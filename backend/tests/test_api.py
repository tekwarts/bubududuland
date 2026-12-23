from fastapi.testclient import TestClient

from app.main import app
from mock_catalog import US_ADDRESS

client = TestClient(app)


def test_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_list_products_and_filters():
    res = client.get("/api/products")
    assert res.status_code == 200
    products = res.json()
    assert len(products) == 25

    cozy = client.get("/api/products?mood=Cozy").json()
    assert len(cozy) == 5
    assert all(p["mood"] == "Cozy" for p in cozy)

    breezy = client.get("/api/products?mood=Breezy").json()
    assert len(breezy) == 5
    assert all(p["land"] == "Scooter Boardwalk" for p in breezy)

    skyport = client.get("/api/products?land=Paper%20Plane%20Skyport").json()
    assert len(skyport) == 5
    assert all(p["land"] == "Paper Plane Skyport" for p in skyport)

    boardwalk = client.get("/api/products?land=Scooter%20Boardwalk").json()
    assert len(boardwalk) == 5

    search = client.get("/api/products?q=hoodie").json()
    assert any(p["slug"] == "piggyback-cozy-hoodie" for p in search)

    sorted_asc = client.get("/api/products?sort=price_asc").json()
    prices = [p["price_cents"] for p in sorted_asc]
    assert prices == sorted(prices)


def test_lands_and_moods_endpoints():
    lands = client.get("/api/lands").json()
    assert len(lands) == 5
    assert "Scooter Boardwalk" in lands
    moods = client.get("/api/moods").json()
    assert set(moods) == {"Cozy", "Playful", "Adventure", "Sweet", "Breezy"}


def test_checkout_session_demo_mode_and_promo():
    assert client.post("/api/subscribe", json={"email": "demo-promo@example.com"}).status_code == 200
    from app.promos import welcome_code_for

    code = welcome_code_for("demo-promo@example.com")
    payload = {
        "shipping_address": US_ADDRESS, "items": [
            {"product_id": "prod_cuddle_pillow", "variant_id": "var_cloud_white", "quantity": 1},
            {"product_id": "prod_cuddle_stickers", "variant_id": "var_matte_finish", "quantity": 1},
        ],
        "gift_note": "Happy Anniversary Bubu!",
        "promo_code": code,
    }
    res = client.post("/api/checkout/session", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["mode"] == "demo"
    assert data["subtotal_cents"] == 4300  # $34 + $9
    assert data["discount_cents"] == 430  # 10% off
    assert data["shipping_cents"] == 499  # under $50 after discount
    assert data["total_cents"] == 4369

    order = client.get(f"/api/checkout/session/{data['session_id']}")
    assert order.status_code == 200
    order_data = order.json()
    assert order_data["gift_note"] == "Happy Anniversary Bubu!"
    assert len(order_data["items"]) == 2


def test_grand_tour_promo_requires_all_five_lands():
    incomplete_payload = {
        "shipping_address": US_ADDRESS, "items": [
            {"product_id": "prod_cuddle_pillow", "variant_id": "var_cloud_white", "quantity": 1},
        ],
        "promo_code": "GRANDTOUR20",
    }
    res = client.post("/api/checkout/session", json=incomplete_payload)
    assert res.status_code == 400
    assert "5 Lands" in res.json()["detail"]

    promo_check = client.post(
        "/api/checkout/promo",
        json={"code": "GRANDTOUR20", "subtotal_cents": 5000, "distinct_land_count": 4},
    )
    assert promo_check.status_code == 400

    complete_payload = {
        "shipping_address": US_ADDRESS, "items": [
            {"product_id": "prod_cuddle_pillow", "variant_id": "var_cloud_white", "quantity": 1},
            {"product_id": "prod_piggyback_pin", "variant_id": "var_rose_gold", "quantity": 1},
            {"product_id": "prod_paper_plane_keychain", "variant_id": "var_gold_clasp", "quantity": 1},
            {"product_id": "prod_heart_stars_mug", "variant_id": "var_butter_yellow", "quantity": 1},
            {"product_id": "prod_scooter_bell", "variant_id": "var_bell_pink", "quantity": 1},
        ],
        "promo_code": "GRANDTOUR20",
    }
    ok_res = client.post("/api/checkout/session", json=complete_payload)
    assert ok_res.status_code == 200
    data = ok_res.json()
    assert data["subtotal_cents"] == 9500  # 3400 + 1400 + 1200 + 1900 + 1600
    assert data["discount_cents"] == 1900  # 20% off
    assert data["shipping_cents"] == 0
    assert data["total_cents"] == 7600


def test_checkout_rejects_invalid_product():
    res = client.post(
        "/api/checkout/session",
        json={"shipping_address": US_ADDRESS, "items": [{"product_id": "nope", "variant_id": "nope", "quantity": 1}]},
    )
    assert res.status_code == 400
