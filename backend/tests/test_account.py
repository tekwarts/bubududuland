import time

import pytest
from fastapi.testclient import TestClient

from app import users
from app.config import get_settings
from app.main import app
from app.schemas import CheckoutLineSummary, OrderSessionDetails
from app.stripe_service import save_order
from mock_catalog import US_ADDRESS

CLIENT_ID = "test-client.apps.googleusercontent.com"


@pytest.fixture
def google(monkeypatch):
    """Enable Google sign-in and accept fake credentials of the form 'cred:<sub>:<email>'."""
    settings = get_settings()
    monkeypatch.setattr(settings, "google_client_id", CLIENT_ID)

    def fake_verify(credential, client_id):
        assert client_id == CLIENT_ID
        if not credential.startswith("cred:"):
            raise users.GoogleIdentityError("bad token")
        _, sub, email, _pad = credential.split(":")
        return {"iss": "https://accounts.google.com", "sub": sub, "email": email,
                "email_verified": True, "name": f"Shopper {sub}", "picture": ""}

    monkeypatch.setattr(users, "verify_google_credential", fake_verify)
    import app.routers.account as account_router
    monkeypatch.setattr(account_router, "verify_google_credential", fake_verify)
    return settings


def sign_in(sub: str, email: str) -> TestClient:
    client = TestClient(app)
    res = client.post("/api/auth/google", json={"credential": f"cred:{sub}:{email}:" + "x" * 20})
    assert res.status_code == 200, res.text
    return client


def demo_checkout(client: TestClient, items=None) -> str:
    payload = {
        "shipping_address": US_ADDRESS, "items": items or [{"product_id": "prod_cuddle_pillow", "variant_id": "var_cloud_white", "quantity": 2}],
        "gift_note": "",
        "promo_code": "",
    }
    res = client.post("/api/checkout/session", json=payload)
    assert res.status_code == 200, res.text
    return res.json()["session_id"]


def test_auth_config_and_anonymous_session():
    client = TestClient(app)
    cfg = client.get("/api/auth/config").json()
    assert cfg["dev_login"] is False
    assert client.get("/api/auth/session").json() == {"user": None}
    assert client.get("/api/account/summary").status_code == 401


def test_google_login_requires_configuration():
    client = TestClient(app)
    res = client.post("/api/auth/google", json={"credential": "x" * 40})
    assert res.status_code == 503


def test_google_login_sets_session_cookie(google):
    client = sign_in("1001", "Alice@Example.com")
    session = client.get("/api/auth/session").json()["user"]
    assert session["email"] == "alice@example.com"
    assert session["id"] == "g_1001"
    cookie = client.cookies.get(users.SESSION_COOKIE)
    assert cookie

    client.post("/api/auth/logout")
    client.cookies.clear()
    assert client.get("/api/auth/session").json() == {"user": None}


def test_invalid_google_credential_rejected(google):
    client = TestClient(app)
    res = client.post("/api/auth/google", json={"credential": "forged-token-" + "y" * 30})
    assert res.status_code == 401
    assert users.SESSION_COOKIE not in client.cookies


def test_tampered_session_cookie_rejected(google):
    client = sign_in("1002", "bob@example.com")
    token = client.cookies.get(users.SESSION_COOKIE)
    forged, _ = users.issue_session("g_1002", get_settings())
    assert users.read_session(forged, get_settings()) == "g_1002"
    other = TestClient(app)
    other.cookies.set(users.SESSION_COOKIE, token[:-4] + "AAAA")
    assert other.get("/api/account/summary").status_code == 401


def test_session_expires(google, monkeypatch):
    token, _ = users.issue_session("g_1003", get_settings())
    monkeypatch.setattr(users.time, "time", lambda: 10**12)
    assert users.read_session(token, get_settings()) is None


def test_signed_in_checkout_appears_in_history(google):
    client = sign_in("2001", "carol@example.com")
    sid = demo_checkout(client, [
        {"product_id": "prod_cuddle_pillow", "variant_id": "var_cloud_white", "quantity": 2},
        {"product_id": "prod_cuddle_stickers", "variant_id": "var_matte_finish", "quantity": 1},
    ])
    summary = client.get("/api/account/summary").json()
    assert [o["session_id"] for o in summary["orders"]] == [sid]
    assert "user_id" not in summary["orders"][0]
    assert summary["orders"][0]["customer_email"] == "carol@example.com"
    assert summary["stats"]["paid_orders"] == 1
    assert summary["stats"]["items_bought"] == 3
    assert summary["stats"]["lands_collected"] == ["Cuddle Meadow"]
    assert summary["tier"]["id"] == "explorer"
    assert summary["tier"]["orders_to_next"] == 2

    # Guests and other shoppers don't see it.
    stranger = sign_in("2002", "dave@example.com")
    assert stranger.get("/api/account/summary").json()["orders"] == []
    guest_sid = demo_checkout(TestClient(app))
    assert guest_sid not in [o["session_id"] for o in client.get("/api/account/summary").json()["orders"]]


def _stripe_order(sid, email, status="paid", user_id=None, created_at=None):
    save_order(OrderSessionDetails(
        session_id=sid, status=status, mode="stripe", created_at=created_at or int(time.time()),
        customer_email=email, user_id=user_id, subtotal_cents=1000, discount_cents=0,
        shipping_cents=0, total_cents=1000,
        items=[CheckoutLineSummary(product_id="prod_cuddle_pillow", variant_id="var_cloud_white",
                                   name="Pillow", variant_label="White", quantity=1,
                                   unit_price_cents=1000, line_total_cents=1000, image_url="/x.png")],
    ))


def test_guest_orders_linked_by_verified_email(google):
    _stripe_order("cs_guest_erin", "erin@example.com")
    _stripe_order("cs_expired_erin", "erin@example.com", status="expired")
    _stripe_order("cs_stale_erin", "erin@example.com", status="unpaid", created_at=int(time.time()) - 3 * 86400)
    # Same email, but placed while signed in to a different account: not Erin's.
    _stripe_order("cs_other_account", "erin@example.com", user_id="g_someone_else")
    client = sign_in("3001", "Erin@example.com")
    ids = [o["session_id"] for o in client.get("/api/account/summary").json()["orders"]]
    assert ids == ["cs_guest_erin"]


def test_saved_keepsakes_sync(google):
    client = sign_in("4001", "fay@example.com")
    assert client.get("/api/account/saved").json() == {"product_ids": []}
    client.put("/api/account/saved", json={"product_ids": ["a", "b"], "mode": "replace"})
    res = client.put("/api/account/saved", json={"product_ids": ["b", "c"], "mode": "merge"})
    assert res.json()["product_ids"] == ["a", "b", "c"]
    res = client.put("/api/account/saved", json={"product_ids": ["c"]})
    assert res.json()["product_ids"] == ["c"]
    assert TestClient(app).get("/api/account/saved").status_code == 401


def test_dev_login_only_when_enabled_and_local(monkeypatch):
    settings = get_settings()
    client = TestClient(app)
    assert client.post("/api/auth/dev-login", json={}).status_code == 404

    monkeypatch.setattr(settings, "auth_dev_login", True)
    res = client.post("/api/auth/dev-login", json={"email": "dev@example.com", "name": "Dev"})
    assert res.status_code == 200
    assert client.get("/api/auth/session").json()["user"]["email"] == "dev@example.com"

    monkeypatch.setenv("VERCEL", "1")
    assert TestClient(app).post("/api/auth/dev-login", json={}).status_code == 404


def test_tiers():
    assert users.tier_for(0)["id"] == "visitor"
    assert users.tier_for(1)["id"] == "explorer"
    assert users.tier_for(3)["id"] == "sweetheart"
    top = users.tier_for(9)
    assert top["id"] == "grand_tourer" and top["next_id"] is None


def test_claim_guest_order_after_checkout(google):
    guest = TestClient(app)
    sid = demo_checkout(guest)
    client = sign_in("5001", "gina@example.com")
    assert client.post("/api/account/claim-order", json={"session_id": sid}).json() == {"claimed": True}
    assert [o["session_id"] for o in client.get("/api/account/summary").json()["orders"]] == [sid]
    # Idempotent for the owner; refused for anyone else.
    assert client.post("/api/account/claim-order", json={"session_id": sid}).status_code == 200
    thief = sign_in("5002", "hal@example.com")
    assert thief.post("/api/account/claim-order", json={"session_id": sid}).status_code == 409
    assert thief.post("/api/account/claim-order", json={"session_id": "demo_cs_missing0"}).status_code == 404


def test_claim_refused_for_old_orders(google):
    _stripe_order("cs_old_guest_order", "ivy@example.com", created_at=int(time.time()) - 3 * 86400)
    client = sign_in("6001", "someone@example.com")
    assert client.post("/api/account/claim-order", json={"session_id": "cs_old_guest_order"}).status_code == 409


def test_google_admin_allowlist(google, monkeypatch):
    monkeypatch.setattr(get_settings(), "admin_emails", "Rachel.Admin@example.com, other@example.com")
    admin = sign_in("7001", "rachel.admin@example.com")
    assert admin.get("/api/auth/session").json()["user"]["is_admin"] is True
    res = admin.post("/api/admin/google-session")
    assert res.status_code == 200
    token = res.json()["token"]
    assert admin.get("/api/admin/orders", headers={"Authorization": f"Bearer {token}"}).status_code == 200

    shopper = sign_in("7002", "shopper@example.com")
    assert shopper.get("/api/auth/session").json()["user"]["is_admin"] is False
    assert shopper.post("/api/admin/google-session").status_code == 403
    assert TestClient(app).post("/api/admin/google-session").status_code == 401


def test_admin_requires_verified_email(google, monkeypatch):
    monkeypatch.setattr(get_settings(), "admin_emails", "unverified@example.com")
    users.upsert_user(sub="7003", email="unverified@example.com", email_verified=False, name="", picture="")
    client = TestClient(app)
    token, _ = users.issue_session("g_7003", get_settings())
    client.cookies.set(users.SESSION_COOKIE, token)
    assert client.post("/api/admin/google-session").status_code == 403
