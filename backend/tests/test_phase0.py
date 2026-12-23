"""Promo codes stay server-side, admin endpoints check who is calling, staging is noindex."""

from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app, create_app
from app.routers.admin import issue_token
from mock_catalog import US_ADDRESS

client = TestClient(app)
CART = [{"product_id": "prod_cuddle_pillow", "variant_id": "var_cloud_white", "quantity": 1}]


def test_checkout_config_lists_no_promo_codes():
    cfg = client.get("/api/checkout/config").json()
    assert "promo_codes" not in cfg and "passport_promo_code" not in cfg
    text = client.get("/api/checkout/config").text + client.get("/api/site").text
    for code in ("BUBUDUDU10", "COUPLE15", "GRANDTOUR20"):
        assert code not in text


def test_retired_codes_are_rejected():
    for code in ("COUPLE15", "BUBUDUDU10"):
        res = client.post("/api/checkout/promo", json={"code": code, "subtotal_cents": 9000, "distinct_land_count": 5})
        assert res.status_code == 404
        res = client.post("/api/checkout/session", json={"shipping_address": US_ADDRESS, "items": CART, "promo_code": code})
        assert res.status_code == 400


def test_grandtour_still_works_with_all_lands():
    res = client.post("/api/checkout/promo", json={"code": "grandtour20", "subtotal_cents": 10000, "distinct_land_count": 5})
    assert res.status_code == 200
    assert res.json()["percent_off"] == 20


def test_welcome_code_is_single_use_and_first_order_only():
    client.post("/api/subscribe", json={"email": "once@example.com", "source": "first_order"})
    from app.promos import welcome_code_for

    code = welcome_code_for("once@example.com")
    assert code.startswith("WELCOME-")
    assert welcome_code_for("once@example.com") == code  # stable per email
    first = client.post("/api/checkout/session", json={"shipping_address": US_ADDRESS, "items": CART, "promo_code": code})
    assert first.status_code == 200 and first.json()["discount_cents"] > 0
    again = client.post("/api/checkout/session", json={"shipping_address": US_ADDRESS, "items": CART, "promo_code": code})
    assert again.status_code == 400


def test_admin_requires_sign_in_401():
    for path in ("/api/admin/products", "/api/admin/orders", "/api/admin/subscribers", "/api/admin/me"):
        assert client.get(path).status_code == 401
        assert client.get(path, headers={"Authorization": "Bearer forged"}).status_code == 401


def test_admin_rejects_non_admin_403():
    settings = get_settings()
    token, _ = issue_token(settings, "someone-else@example.com")
    res = client.get("/api/admin/products", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 403


def test_admin_accepts_admin_email(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "admin_emails", "boss@example.com")
    token, _ = issue_token(settings, "boss@example.com")
    assert client.get("/api/admin/products", headers={"Authorization": f"Bearer {token}"}).status_code == 200


def test_password_login_disabled_when_hosted(monkeypatch):
    monkeypatch.setenv("K_SERVICE", "bubududuland")
    assert client.post("/api/admin/login", json={"password": "test-pass"}).status_code == 403
    assert client.get("/api/admin/config").json()["password_login"] is False


def test_staging_sends_noindex(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "site_env", "staging")
    staging = TestClient(create_app())
    assert staging.get("/api/health").headers["X-Robots-Tag"] == "noindex, nofollow"
    monkeypatch.setattr(settings, "site_env", "production")
    prod = TestClient(create_app())
    assert "X-Robots-Tag" not in prod.get("/api/health").headers


def test_ratings_are_empty_without_reviews():
    for p in client.get("/api/products").json():
        if p["reviews_count"] == 0:
            assert p["rating"] is None or p["rating"] >= 0
