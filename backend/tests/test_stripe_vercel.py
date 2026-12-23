import hashlib
import hmac
import json
import time

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.kv import RedisKV
from app.main import app
from app.schemas import OrderSessionDetails
from app.stripe_service import load_order, save_order
from mock_catalog import US_ADDRESS

client = TestClient(app)
WEBHOOK_SECRET = "whsec_test_secret"


@pytest.fixture
def webhook_settings():
    app.dependency_overrides[get_settings] = lambda: Settings(stripe_webhook_secret=WEBHOOK_SECRET)
    yield
    app.dependency_overrides.clear()


def _signed(payload: dict) -> tuple[bytes, str]:
    body = json.dumps(payload).encode()
    ts = int(time.time())
    sig = hmac.new(WEBHOOK_SECRET.encode(), f"{ts}.".encode() + body, hashlib.sha256).hexdigest()
    return body, f"t={ts},v1={sig}"


def _event(event_type: str, session: dict) -> dict:
    return {"id": "evt_1", "object": "event", "type": event_type, "data": {"object": session}}


def test_webhook_marks_order_paid(webhook_settings):
    save_order(
        OrderSessionDetails(
            session_id="cs_test_123", status="unpaid", mode="stripe", subtotal_cents=3400,
            discount_cents=0, shipping_cents=499, total_cents=3899, items=[],
        )
    )
    body, sig = _signed(
        _event(
            "checkout.session.completed",
            {"id": "cs_test_123", "object": "checkout.session", "payment_status": "paid",
             "status": "complete", "customer_details": {"email": "fan@example.com"}},
        )
    )
    res = client.post("/api/checkout/webhook", content=body, headers={"Stripe-Signature": sig})
    assert res.status_code == 200
    order = load_order("cs_test_123")
    assert order.status == "paid"
    assert order.customer_email == "fan@example.com"

    # The success page reads the stored order
    assert client.get("/api/checkout/session/cs_test_123").json()["status"] == "paid"


def test_webhook_rejects_bad_signature(webhook_settings):
    body, _ = _signed(_event("checkout.session.completed", {"id": "cs_x"}))
    res = client.post("/api/checkout/webhook", content=body, headers={"Stripe-Signature": "t=1,v1=bad"})
    assert res.status_code == 400
    assert client.post("/api/checkout/webhook", content=body).status_code == 400


def test_webhook_requires_secret():
    assert client.post("/api/checkout/webhook", content=b"{}").status_code == 503


def test_demo_orders_listed_for_admin():
    order = client.post(
        "/api/checkout/session",
        json={"shipping_address": US_ADDRESS, "items": [{"product_id": "prod_cuddle_pillow", "variant_id": "var_cloud_white", "quantity": 1}]},
    ).json()
    token = client.post("/api/admin/login", json={"password": "test-pass"}).json()["token"]
    orders = client.get("/api/admin/orders", headers={"Authorization": f"Bearer {token}"}).json()
    assert orders[0]["session_id"] == order["session_id"]
    assert orders[0]["status"] == "paid"


def test_vercel_production_disables_demo_checkout_and_default_password(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("VERCEL_ENV", "production")
    app.dependency_overrides[get_settings] = lambda: Settings(admin_password="")
    try:
        res = client.post(
            "/api/checkout/session",
            json={"shipping_address": US_ADDRESS, "items": [{"product_id": "prod_cuddle_pillow", "variant_id": "var_cloud_white", "quantity": 1}]},
        )
        assert res.status_code == 503
        assert client.get("/api/checkout/config").json()["mode"] == "unavailable"
        assert client.post("/api/admin/login", json={"password": "bubududu-admin"}).status_code == 403
    finally:
        app.dependency_overrides.clear()


def test_redis_kv_speaks_upstash_rest():
    store: dict = {}
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["authorization"] == "Bearer tok"
        cmd = json.loads(request.content)
        calls.append(cmd)
        op, key, *rest = cmd
        if op == "GET":
            return httpx.Response(200, json={"result": store.get(key)})
        if op == "SET":
            if "NX" in rest and key in store:
                return httpx.Response(200, json={"result": None})
            store[key] = rest[0]
            return httpx.Response(200, json={"result": "OK"})
        if op == "LREM":
            store[key] = [v for v in store.get(key, []) if v != rest[1]]
        elif op == "LPUSH":
            store[key] = [rest[0], *store.get(key, [])]
        elif op == "LTRIM":
            store[key] = store.get(key, [])[: int(rest[1]) + 1]
        elif op == "LRANGE":
            return httpx.Response(200, json={"result": store.get(key, [])[: int(rest[1]) + 1]})
        return httpx.Response(200, json={"result": 1})

    kv = RedisKV("https://example.upstash.io", "tok")
    kv.client = httpx.Client(transport=httpx.MockTransport(handler))

    assert kv.get("products") is None
    assert kv.set("products", [{"id": "a"}], nx=True) is True
    assert kv.set("products", [{"id": "b"}], nx=True) is False
    assert kv.get("products") == [{"id": "a"}]
    kv.push_front("orders", "o1", 2)
    kv.push_front("orders", "o2", 2)
    kv.push_front("orders", "o3", 2)
    assert kv.range("orders", 10) == ["o3", "o2"]
    assert calls[0] == ["GET", "bubududu:products"]


def test_upload_goes_to_vercel_blob(monkeypatch):
    from app.routers import admin as admin_router

    sent = {}

    async def fake_upload(token, pathname, data, content_type):
        sent.update(token=token, pathname=pathname, content_type=content_type)
        return f"https://store.public.blob.vercel-storage.com/{pathname}"

    monkeypatch.setenv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_x")
    monkeypatch.setattr(admin_router, "_upload_to_vercel_blob", fake_upload)
    token = client.post("/api/admin/login", json={"password": "test-pass"}).json()["token"]
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 32
    res = client.post(
        "/api/admin/upload",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("a.png", png, "image/png")},
    )
    assert res.status_code == 200
    assert res.json()["url"].startswith("https://store.public.blob.vercel-storage.com/products/")
    assert sent["token"] == "vercel_blob_rw_x" and sent["content_type"] == "image/png"
