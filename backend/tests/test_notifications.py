import time

import pytest
from fastapi.testclient import TestClient

from app import notifications
from app.config import get_settings
from app.main import app
from app.schemas import CheckoutLineSummary, OrderSessionDetails
from app.stripe_service import mark_order_from_stripe_session, save_order
from mock_catalog import US_ADDRESS
from tests.test_account import google, sign_in  # noqa: F401 — fixture reuse


class FakeResend:
    def __init__(self):
        self.sent = []
        self.fail = False

    def __call__(self, url, json, headers, timeout):
        assert url == notifications.RESEND_URL
        assert headers["Authorization"] == "Bearer re_test"
        if self.fail:
            return type("R", (), {"status_code": 500, "text": "boom"})()
        self.sent.append(json)
        return type("R", (), {"status_code": 200, "text": "{}"})()


@pytest.fixture
def resend(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "resend_api_key", "re_test")
    monkeypatch.setattr(settings, "order_notify_emails", "owner@example.com")
    fake = FakeResend()
    monkeypatch.setattr(notifications.httpx, "post", fake)
    return fake


def _order(sid, **kw):
    base = dict(
        session_id=sid, status="unpaid", mode="stripe", created_at=int(time.time()),
        customer_email=None, subtotal_cents=4200, discount_cents=0, shipping_cents=0, total_cents=4200,
        currency="eur", gift_note="<b>Love</b> you",
        items=[CheckoutLineSummary(product_id="prod_cuddle_pillow", variant_id="var_cloud_white",
                                   name="Mochi <Pillow>", variant_label="White", quantity=1,
                                   unit_price_cents=4200, line_total_cents=4200, image_url="/images/x.png")],
    )
    base.update(kw)
    return OrderSessionDetails(**base)


def _stripe_session(sid, status="paid"):
    return {
        "id": sid, "status": "complete", "payment_status": status,
        "customer_details": {"email": "buyer@example.com", "name": "Bea"},
        "collected_information": {"shipping_details": {"name": "Bea Buyer", "address": {
            "line1": "1 Hug Lane", "city": "Paris", "postal_code": "75001", "country": "FR"}}},
    }


def test_paid_order_sends_customer_and_owner_emails_once(resend):
    save_order(_order("cs_mail_1"))
    mark_order_from_stripe_session(_stripe_session("cs_mail_1"))
    assert [m["to"] for m in resend.sent] == [["buyer@example.com"], ["owner@example.com"]]
    customer, owner = resend.sent
    assert customer["from"] == "Bubu & Dudu Land <bubududuland@bubududuland.com>"
    assert "€42.00" in customer["subject"]
    assert "1 Hug Lane" in customer["html"] and "75001 Paris" in customer["text"]
    # User-provided text is escaped.
    assert "<b>Love</b>" not in customer["html"] and "&lt;b&gt;Love&lt;/b&gt;" in customer["html"]
    assert "Mochi &lt;Pillow&gt;" in owner["html"]
    assert "buyer@example.com" in owner["subject"]

    # Webhook + success page both report "paid": still one email each.
    mark_order_from_stripe_session(_stripe_session("cs_mail_1"))
    assert len(resend.sent) == 2


def test_unpaid_order_sends_nothing(resend):
    save_order(_order("cs_mail_2"))
    mark_order_from_stripe_session(_stripe_session("cs_mail_2", status="unpaid"))
    assert resend.sent == []


def test_failed_send_is_retried_later(resend):
    save_order(_order("cs_mail_3"))
    resend.fail = True
    mark_order_from_stripe_session(_stripe_session("cs_mail_3"))  # must not raise
    assert resend.sent == []
    resend.fail = False
    mark_order_from_stripe_session(_stripe_session("cs_mail_3"))
    assert len(resend.sent) == 2


def test_no_api_key_sends_nothing(monkeypatch):
    calls = []
    monkeypatch.setattr(notifications.httpx, "post", lambda *a, **k: calls.append(1))
    save_order(_order("cs_mail_4"))
    mark_order_from_stripe_session(_stripe_session("cs_mail_4"))
    assert calls == []


def test_demo_guest_placeholder_gets_no_customer_email(resend):
    res = TestClient(app).post("/api/checkout/session", json={
        "shipping_address": US_ADDRESS, "items": [{"product_id": "prod_cuddle_pillow", "variant_id": "var_cloud_white", "quantity": 1}]})
    assert res.status_code == 200
    assert [m["to"] for m in resend.sent] == [["owner@example.com"]]


def test_welcome_email_only_on_first_sign_in(resend, google):  # noqa: F811
    sign_in("8001", "newbie@example.com")
    welcome = [m for m in resend.sent if m["to"] == ["newbie@example.com"]]
    assert len(welcome) == 1
    assert "Welcome" in welcome[0]["subject"]
    assert "/images/email/welcome-hug.gif" in welcome[0]["html"]
    sign_in("8001", "newbie@example.com")
    assert len([m for m in resend.sent if m["to"] == ["newbie@example.com"]]) == 1


def test_money_formatting():
    assert notifications.money(123456, "usd") == "$1,234.56"
    assert notifications.money(2800, "jpy") == "¥2,800"
