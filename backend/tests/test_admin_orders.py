"""Admin: ship orders with tracking, decide on returns, keep the return address private."""

import pytest
from fastapi.testclient import TestClient

from app import notifications
from app.config import get_settings
from app.kv import get_kv
from app.main import app
from app.schemas import OrderSessionDetails
from app.stripe_service import mark_order_from_stripe_session, save_order
from mock_catalog import US_ADDRESS

client = TestClient(app)
ADDRESS = "Test Returns\n1 Example Street\nToronto ON\nCanada"


@pytest.fixture
def auth():
    token = client.post("/api/admin/login", json={"password": "test-pass"}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def outbox(monkeypatch):
    sent = []
    monkeypatch.setattr(notifications, "_send", lambda to, s, h, t, reply_to=None: sent.append((to[0], s, h, t)) or True)
    monkeypatch.setattr(get_settings(), "resend_api_key", "re_test")
    return sent


def order(sid, status="paid", email="ana@example.com"):
    line = {"product_id": "p", "variant_id": "v", "name": "Plush", "variant_label": "White", "quantity": 1,
            "unit_price_cents": 2000, "line_total_cents": 2000, "image_url": "/x.png"}
    address = {k: v for k, v in US_ADDRESS.items() if k != "name"}
    save_order(OrderSessionDetails(
        session_id=sid, status=status, mode="stripe", created_at=1, customer_email=email, subtotal_cents=2000,
        discount_cents=0, shipping_cents=499, total_cents=2499, items=[line],
        shipping={"name": "Bubu Fan", "address": address}))
    return sid


def new_return(sid, email="ana@example.com", ip="198.51.100.1"):
    get_kv().delete(f"support_email:{email}")
    res = client.post("/api/support/returns", headers={"X-Forwarded-For": ip}, json={
        "name": "Ana", "email": email, "order_number": sid[-12:], "reason": "Changed my mind", "elapsed_seconds": 20})
    assert res.status_code == 200, res.text
    return res.json()["id"]


def act(auth, rid, action, **extra):
    return client.post(f"/api/admin/returns/{rid}/action", headers=auth, json={"action": action, **extra})


def test_everything_needs_an_admin():
    for method, path in [("get", "/orders"), ("post", "/orders/x/ship"), ("get", "/returns"), ("post", "/returns/x/action"),
                         ("post", "/returns/x/email"), ("get", "/return-address"), ("put", "/return-address")]:
        kwargs = {} if method == "get" else {"json": {}}
        assert getattr(client, method)(f"/api/admin{path}", **kwargs).status_code == 401, path


def test_ship_order_emails_tracking_and_survives_the_webhook(auth, outbox):
    sid = order("cs_test_ship_000000000001")
    url = f"/api/admin/orders/{sid}/ship"
    assert client.post(url, headers=auth, json={}).status_code == 400  # no number to email
    assert client.post(url, headers=auth, json={"tracking_number": "<b>1</b>"}).status_code == 400
    bad = {"tracking_number": "YT123456", "tracking_url": "javascript:alert(1)"}
    assert client.post(url, headers=auth, json=bad).status_code == 400
    assert not outbox

    body = {"carrier": "Yanwen", "tracking_number": "YT123456", "tracking_url": "https://example.com/t?n=YT123456"}
    doc = client.post(url, headers=auth, json=body).json()
    assert doc["email_status"] == "sent" and doc["shipped_at"]
    to, _subject, html, text = outbox[-1]
    assert to == "ana@example.com" and "YT123456" in text and "https://example.com/t?n=YT123456" in html

    # Stripe can repeat its webhook after we shipped.
    mark_order_from_stripe_session({"id": sid, "payment_status": "paid"})
    listed = next(o for o in client.get("/api/admin/orders", headers=auth).json() if o["session_id"] == sid)
    assert listed["fulfilment"]["tracking_number"] == "YT123456"
    assert listed["shipping"]["address"]["city"] == US_ADDRESS["city"]

    # A corrected number saved quietly is not reported as emailed.
    count = len(outbox)
    quiet = client.post(url, headers=auth, json={**body, "tracking_number": "YT999999", "notify": False}).json()
    assert quiet["email_status"] is None and quiet["shipped_at"] == doc["shipped_at"] and len(outbox) == count


def test_only_paid_orders_ship(auth):
    sid = order("cs_test_ship_000000000002", status="unpaid")
    assert client.post(f"/api/admin/orders/{sid}/ship", headers=auth, json={"notify": False}).status_code == 409
    assert client.post("/api/admin/orders/nope/ship", headers=auth, json={"notify": False}).status_code == 404


def test_return_from_request_to_refund(auth, outbox):
    sid = order("cs_test_return_0000000001")
    rid = new_return(sid)
    get_kv().delete("return_address")
    listed = next(r for r in client.get("/api/admin/returns", headers=auth).json() if r["id"] == rid)
    assert listed["order_matched"] and listed["order_id"] == sid and listed["status"] == "new"
    assert act(auth, rid, "approve").status_code == 409  # no return address yet

    assert client.put("/api/admin/return-address", headers=auth, json={"text": "   short   "}).status_code == 422
    assert client.put("/api/admin/return-address", headers=auth, json={"text": ADDRESS}).status_code == 200
    assert not any("1 Example Street" in m[3] for m in outbox)
    assert act(auth, rid, "receive").status_code == 409
    assert act(auth, rid, "approve", our_fault=True).status_code == 400  # must say how postage is covered

    assert act(auth, rid, "approve").json()["status"] == "approved"
    to, _s, _h, text = outbox[-1]
    assert to == "ana@example.com" and "1 Example Street" in text and "You pay the return postage" in text
    assert act(auth, rid, "approve").status_code == 409  # no second approval
    count = len(outbox)
    assert client.post(f"/api/admin/returns/{rid}/email", headers=auth).json()["email_status"] == "sent"
    assert len(outbox) == count + 1

    assert act(auth, rid, "receive").json()["status"] == "received"
    assert len(outbox) == count + 1  # internal step
    done = act(auth, rid, "refund", amount="US$20.00").json()
    assert done["status"] == "refunded" and [h["status"] for h in done["history"]] == ["approved", "received", "refunded"]
    # Every step reaches the customer, and their address is still on the record.
    assert done["email"] == "ana@example.com" and {m[0] for m in outbox[-3:]} == {"ana@example.com"}
    assert "US$20.00" in outbox[-1][3] and "1 Example Street" not in outbox[-1][3]


def test_decline_needs_a_reason_and_can_be_reversed(auth, outbox):
    client.put("/api/admin/return-address", headers=auth, json={"text": ADDRESS})
    rid = new_return(order("cs_test_return_0000000002"), ip="198.51.100.2")
    assert act(auth, rid, "decline").status_code == 400
    assert act(auth, rid, "decline", note="Opened blind box").json()["status"] == "declined"
    assert "Opened blind box" in outbox[-1][3] and "1 Example Street" not in outbox[-1][3]
    assert act(auth, rid, "refund").status_code == 409
    approved = act(auth, rid, "approve", our_fault=True, note="We'll send you a label.").json()
    assert approved["status"] == "approved" and "You won't pay the return postage" in outbox[-1][3]


def test_email_failure_is_shown_and_can_be_retried(auth, monkeypatch):
    client.put("/api/admin/return-address", headers=auth, json={"text": ADDRESS})
    rid = new_return(order("cs_test_return_0000000003"), ip="198.51.100.3")
    assert act(auth, rid, "decline", note="Too late").json()["email_status"] == "off"  # no email key here
    monkeypatch.setattr(get_settings(), "resend_api_key", "re_test")

    def boom(*a, **k):
        raise RuntimeError("Resend 500")

    monkeypatch.setattr(notifications, "_send", boom)
    res = client.post(f"/api/admin/returns/{rid}/email", headers=auth)
    assert res.status_code == 200 and res.json()["email_status"] == "failed" and res.json()["status"] == "declined"


def test_return_address_is_never_public(auth):
    client.put("/api/admin/return-address", headers=auth, json={"text": ADDRESS})
    for path in ("/api/site", "/api/products", "/api/checkout/config"):
        assert "Example Street" not in client.get(path).text, path


def test_a_wrong_email_does_not_match_the_order(auth):
    sid = order("cs_test_return_0000000004")
    rid = new_return(sid, email="someone@example.com", ip="198.51.100.4")
    listed = next(r for r in client.get("/api/admin/returns", headers=auth).json() if r["id"] == rid)
    assert listed["order_matched"] is False and listed["order_id"] is None
