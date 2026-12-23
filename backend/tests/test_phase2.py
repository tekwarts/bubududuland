"""Trust pages, shipping rules checked before payment, return and contact forms, one story everywhere."""

import json
import re
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import notifications, pages, shipping, stripe_service
from app.config import Settings, get_settings
from app.kv import get_kv
from app.main import _mount_frontend, app
from app.site import get_settings_doc
from mock_catalog import US_ADDRESS

ROOT = Path(__file__).resolve().parents[2]
client = TestClient(app)
CART = [{"product_id": "prod_cuddle_pillow", "variant_id": "var_cloud_white", "quantity": 1}]
COUNTRIES = "GB DE CA AU AT NL US FR IT ES SE PL CH NO JP SG MY NZ MX".split()


def checkout(**changes):
    address = {k: v for k, v in {**US_ADDRESS, **changes}.items() if v is not None}
    return client.post("/api/checkout/session", json={"items": CART, "shipping_address": address})


@pytest.fixture
def site(tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text(
        '<html><head><!--seo--><!--/seo--></head><body><div id="root"></div></body></html>'
    )
    web = FastAPI()
    _mount_frontend(web, tmp_path)
    return TestClient(web)


# ---------- where we ship ----------
def test_ships_to_exactly_the_19_countries():
    s = client.get("/api/site").json()
    assert sorted(s["shipping_countries"]) == sorted(COUNTRIES) and len(COUNTRIES) == 19
    assert s["duties_included_default"] is False and s["duties_included_countries"] == {"US": True}
    assert (s["handling_days_min"], s["handling_days_max"]) == (3, 7)
    assert (s["delivery_days_min"], s["delivery_days_max"]) == (10, 20)


def test_contiguous_us_and_dc_are_accepted():
    assert len(shipping.rules()["us_states"]) == 49
    assert checkout().status_code == 200
    assert checkout(state="DC", city="Washington", postal_code="20001-1234").status_code == 200
    assert checkout(state="california", city="Los Angeles", postal_code="90001").status_code == 200


@pytest.mark.parametrize(
    "state,city,postcode",
    [
        ("AK", "Anchorage", "99501"), ("HI", "Honolulu", "96813"), ("Hawaii", "Honolulu", "96813"),
        ("PR", "San Juan", "00901"), ("VI", "St Thomas", "00802"), ("GU", "Hagatna", "96910"),
        ("AS", "Pago Pago", "96799"), ("MP", "Saipan", "96950"),
        ("AE", "APO", "09012"), ("AP", "FPO", "96601"), ("AA", "DPO", "34001"),
        # A mainland state with a blocked ZIP, and a military city with a mainland ZIP.
        ("CA", "Honolulu", "96813"), ("NY", "New York", "09012"), ("TX", "A.P.O.", "78701"),
    ],
)
def test_other_us_addresses_are_blocked_before_payment(state, city, postcode):
    res = checkout(state=state, city=city, postal_code=postcode)
    assert res.status_code == 400 and res.json()["detail"]["code"] == "us_region"


def test_address_is_required_and_checked():
    res = client.post("/api/checkout/session", json={"items": CART})
    assert res.status_code == 400 and res.json()["detail"]["code"] == "incomplete"
    assert checkout(name="   ").json()["detail"]["code"] == "incomplete"
    assert checkout(postal_code="123").json()["detail"]["code"] == "postcode"
    assert checkout(state="").json()["detail"]["code"] == "state"
    for country in ("BE", "IE", "PT", "DK", "FI", "HK", "CN", "PR", "JE", "BR", "KR"):
        assert checkout(country=country).json()["detail"]["code"] == "country"


@pytest.mark.parametrize(
    "country,postcode,state",
    [("GB", "SW1A 1AA", ""), ("CA", "m5v 3l9", "ON"), ("NL", "1012 AB", ""), ("JP", "150-0001", "Tokyo"),
     ("PL", "00-001", ""), ("DE", "10115", ""), ("SG", "018956", "")],
)
def test_real_postcodes_pass(country, postcode, state):
    assert checkout(country=country, postal_code=postcode, state=state, city="City").status_code == 200


def test_remote_postcodes_are_blocked_before_payment():
    for address in (
        dict(country="ES", postal_code="35001", state="", city="Las Palmas"),
        dict(country="GB", postal_code="ZE1 0AA", state="", city="Lerwick"),
        dict(country="FR", postal_code="97400", state="", city="Saint-Denis"),
        dict(country="JP", postal_code="907-0012", state="Okinawa", city="Ishigaki"),
    ):
        assert checkout(**address).json()["detail"]["code"] == "remote", address
    assert checkout(country="ES", postal_code="28001", state="", city="Madrid").status_code == 200


def test_suggested_remote_postcodes_do_not_catch_neighbours():
    suggested = shipping.rules()["remote_suggested"]
    assert set(suggested) <= set(COUNTRIES) - {"US"} | {"BR", "KR"}

    def hit(country, postcode):
        return any(shipping.postcode_matches(country, postcode, p) for row in suggested[country] for p in row["prefixes"])

    for country, postcode in [("GB", "KW15 1AA"), ("GB", "JE2 3AB"), ("GB", "TR21 0AA"), ("GB", "GX11 1AA"),
                              ("FR", "97400"), ("JP", "100-0101"), ("JP", "907-0031"), ("NO", "9170")]:
        assert hit(country, postcode), postcode
    for country, postcode in [("GB", "KW1 5AB"), ("GB", "TR2 5AA"), ("GB", "IG1 1AA"), ("FR", "75001"),
                              ("JP", "100-0001"), ("JP", "100-0014"), ("NO", "9008")]:
        assert not hit(country, postcode), postcode


def test_stripe_gets_a_fixed_address(monkeypatch):
    seen = {}

    def create(**kw):
        seen.update(kw)
        return SimpleNamespace(id="cs_test_fixed", url="https://checkout.stripe.com/x")

    monkeypatch.setattr(stripe_service.stripe.checkout.Session, "create", create)
    app.dependency_overrides[get_settings] = lambda: Settings(stripe_secret_key="sk_test_x")
    try:
        assert checkout(state="HI", postal_code="96813").status_code == 400
        assert not seen  # refused before Stripe is called
        assert checkout().status_code == 200
    finally:
        app.dependency_overrides.clear()
    assert "shipping_address_collection" not in seen
    assert seen["payment_intent_data"]["shipping"]["address"]["state"] == "TX"
    label = seen["shipping_options"][0]["shipping_rate_data"]["display_name"]
    assert "3–7 business days" in label and "10–20 days" in label and len(label) <= 100
    assert stripe_service.load_order("cs_test_fixed").shipping["address"]["postal_code"] == "78701"
    # The public order lookup doesn't expose the address.
    app.dependency_overrides[get_settings] = lambda: Settings()
    try:
        assert "shipping" not in client.get("/api/checkout/session/cs_test_fixed").json()
    finally:
        app.dependency_overrides.clear()


# ---------- pages ----------
def test_pages_are_served_and_in_the_sitemap(site):
    sitemap = site.get("/sitemap.xml").text
    for slug in pages.SLUGS:
        res = site.get(f"/pages/{slug}")
        assert res.status_code == 200, slug
        assert not re.search(r"\{\w+\}", re.sub(r"<script.*?</script>", "", res.text, flags=re.S)), slug
        assert f"https://bubududuland.com/pages/{slug}</loc>" in sitemap
    assert site.get("/pages/nope").status_code == 404


def test_every_language_has_the_same_pages_and_placeholders():
    docs = {l: json.loads((ROOT / f"config/pages/{l}.json").read_text()) for l in ("en", "de", "fr", "es")}

    def shape(blocks):
        return [(b[0], len(b[1]) if len(b) > 1 and isinstance(b[1], list) else None) for b in blocks]

    for lang, doc in docs.items():
        for part in ("common", "forms", "chat"):
            assert doc[part].keys() == docs["en"][part].keys(), (lang, part)
        for slug in pages.SLUGS:
            here, en = doc["pages"][slug]["blocks"], docs["en"]["pages"][slug]["blocks"]
            assert shape(here) == shape(en), (lang, slug)
            marks = lambda b: sorted(re.findall(r"\{\w+\}|TODO", json.dumps(b)))  # noqa: E731
            assert marks(here) == marks(en), (lang, slug)


def test_policies_tell_one_story(site):
    returns, ship = site.get("/pages/returns").text, site.get("/pages/shipping").text
    for text in ("unused", "original packaging", "You pay the return postage", "Opened blind boxes", "Auraya Limited"):
        assert text in returns
    assert "3–7 business days" in ship and "10–20 days" in ship and "Alaska" in ship
    assert "<strong>United States:</strong> we pay the duties and import taxes" in ship
    assert "Other countries:" in ship and "may be payable by the recipient" in ship
    assert "Brazil" not in ship and "Korea" not in ship
    assert "we don&#x27;t refund the original shipping fee" in returns
    html = site.get("/products/cuddle-plush-pillow").text
    blocks = [json.loads(m) for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)]
    offer = next(b for b in blocks if b["@type"] == "Product")["offers"][0]
    policy, details = offer["hasMerchantReturnPolicy"], offer["shippingDetails"]
    assert policy["merchantReturnDays"] == get_settings_doc()["return_days"] == 14
    assert policy["returnPolicyCountry"] == "CA"
    assert policy["customerRemorseReturnFees"].endswith("ReturnFeesCustomerResponsibility")
    assert policy["itemDefectReturnFees"].endswith("FreeReturn")
    assert details["deliveryTime"]["handlingTime"]["maxValue"] == 7
    us = next(d for d in details["shippingDestination"] if d["addressCountry"] == "US")
    assert len(us["addressRegion"]) == 49 and not {"AK", "HI", "PR"} & set(us["addressRegion"])
    terms = (ROOT / "frontend/src/components/LegalPage.jsx").read_text()
    assert "3–7 business days" in terms and "10–20 days" in terms and "within 14 days" in terms


def test_valentines_cutoff():
    a = client.get("/api/site").json()["announcement"]
    assert a["deadline"] == "2027-01-20"
    assert a["text"]["en"] == "Order by Jan 20 for the best chance of Valentine's delivery"
    assert "24" not in json.dumps(a["text"]) and "guarantee" not in json.dumps(a["text"]).lower()


# ---------- forms ----------
RETURN = {"name": "Ana", "email": "ana@example.com", "order_number": "abc123def456", "elapsed_seconds": 20}


def test_return_request_is_stored_and_emailed(monkeypatch):
    sent = []
    monkeypatch.setattr(notifications, "_send", lambda to, s, h, t, reply_to=None: sent.append((to, s, h, t, reply_to)) or True)
    monkeypatch.setattr(get_settings(), "resend_api_key", "re_test")
    res = client.post("/api/support/returns", json={**RETURN, "reason": "<b>too big</b>"})
    assert res.status_code == 200 and res.json()["email_sent"] is True
    rid = res.json()["id"]
    assert get_kv().get(f"return_request:{rid}")["order_number"] == "abc123def456"
    shop = next(m for m in sent if m[0] == ["bubududuland@bubududuland.com"])
    shopper = next(m for m in sent if m[0] == ["ana@example.com"])
    assert shop[4] == "ana@example.com" and "Order matches email" in shop[3]
    assert "Order matches email" not in shopper[3]  # never tell a visitor whether an order exists
    assert rid in shopper[3] and "UTC" in shopper[3]
    assert "<b>too big" not in shopper[2]


def test_return_request_is_honest_when_email_is_off():
    res = client.post("/api/support/returns", json={**RETURN, "email": "off@example.com"})
    assert res.status_code == 200 and res.json()["email_sent"] is False


def test_contact_form_and_spam_checks(monkeypatch):
    sent = []
    monkeypatch.setattr(notifications, "_send", lambda to, *a, **k: sent.append(to) or True)
    monkeypatch.setattr(get_settings(), "resend_api_key", "re_test")
    msg = {"name": "Bo", "email": "bo@example.com", "message": "Hello there", "elapsed_seconds": 9}
    h = {"X-Forwarded-For": "203.0.113.7"}
    assert client.post("/api/support/contact", json=msg, headers=h).status_code == 200
    assert sent == [["bubududuland@bubududuland.com"]]  # no auto-reply to strangers
    assert client.post("/api/support/contact", json={**msg, "website": "spam"}, headers=h).status_code == 400
    assert client.post("/api/support/contact", json={**msg, "elapsed_seconds": 0.2}, headers=h).status_code == 400
    assert client.post("/api/support/contact", json={**msg, "email": "nope"}, headers=h).status_code == 422
    codes = [client.post("/api/support/contact", json=msg, headers=h).status_code for _ in range(6)]
    assert codes[-1] == 429
