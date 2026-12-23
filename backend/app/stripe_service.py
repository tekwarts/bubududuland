"""Checkout: Stripe Checkout Sessions (or demo mode) plus order records.

Every checkout stores an order under ``order:<session_id>`` in the KV layer and
adds it to the ``orders`` index, so the success page and the admin Orders tab
work on any serverless instance. Stripe orders start as ``unpaid`` and are
marked ``paid`` by the signed webhook (or by a fallback lookup on the success page).
"""

from __future__ import annotations

import os
import time
import uuid

import stripe
from fastapi import HTTPException, Request

from app import promos, shipping
from app.config import Settings
from app.kv import get_kv
from app.schemas import (
    CheckoutLineSummary,
    CheckoutSessionRequest,
    CheckoutSessionResponse,
    OrderSessionDetails,
)
from app.pricing import BASE_CURRENCY, charge_currency, compute_totals, variant_prices
from app.notifications import send_order_emails
from app.site import get_settings_doc, handling_text, shipping_countries, transit_text
from app.store import get_store
from app.users import User, index_order

ORDERS_INDEX = "orders"
MAX_ORDERS_INDEXED = 1000


# ---------- order persistence ----------
def save_order(order: OrderSessionDetails) -> None:
    kv = get_kv()
    kv.set(f"order:{order.session_id}", order.model_dump(mode="json"))
    kv.push_front(ORDERS_INDEX, order.session_id, MAX_ORDERS_INDEXED)
    index_order(order)


def load_order(session_id: str) -> OrderSessionDetails | None:
    raw = get_kv().get(f"order:{session_id}")
    return OrderSessionDetails.model_validate(raw) if raw else None


def list_orders(limit: int = 100) -> list[OrderSessionDetails]:
    kv = get_kv()
    orders = []
    for sid in kv.range(ORDERS_INDEX, limit):
        raw = kv.get(f"order:{sid}")
        if raw:
            orders.append(OrderSessionDetails.model_validate(raw))
    return orders


def as_dict(obj) -> dict:
    """stripe-python objects don't support dict methods like .get(); convert first."""
    return obj.to_dict() if hasattr(obj, "to_dict") else dict(obj)


def mark_order_from_stripe_session(session, payment_status: str | None = None) -> OrderSessionDetails | None:
    """Update the stored order from a Stripe Checkout Session object."""
    session = as_dict(session)
    order = load_order(session["id"])
    if not order:
        return None
    details = session.get("customer_details") or {}
    order.status = payment_status or session.get("payment_status") or order.status
    if session.get("status") == "expired":
        order.status = "expired"
    order.customer_email = details.get("email") or order.customer_email
    shipping = (session.get("collected_information") or {}).get("shipping_details") or session.get(
        "shipping_details"
    )
    if shipping:
        order.shipping = {"name": shipping.get("name"), "address": dict(shipping.get("address") or {})}
    save_order(order)
    if order.status == "paid":
        get_store().apply_sale(order.session_id, order.items)
        promos.record_use(order.promo_code, order.session_id, order.customer_email)
        send_order_emails(order)
    return order


# ---------- helpers ----------
def public_base_url(request: Request, settings: Settings) -> str:
    if settings.frontend_url.strip():
        return settings.frontend_url.strip().rstrip("/")
    if os.environ.get("VERCEL") or os.environ.get("K_SERVICE"):
        host = request.headers.get("x-forwarded-host") or request.headers.get("host")
        if host:
            return f"https://{host}"
    return "http://localhost:5173"


class _Priced:
    """Cart lines priced in the charge currency, plus the USD subtotal."""

    def __init__(self, lines, subtotal, subtotal_usd, currency, land_count, line_usd=None):
        self.lines = lines
        self.line_usd = line_usd or []
        self.subtotal = subtotal
        self.subtotal_usd = subtotal_usd
        self.currency = currency
        self.land_count = land_count


def _price_cart(payload: CheckoutSessionRequest) -> _Priced:
    resolved_items = []
    lands_in_cart: set[str] = set()
    wanted: dict[tuple[str, str], int] = {}
    store = get_store()

    for item in payload.items:
        resolved = store.get_product_and_variant(item.product_id, item.variant_id)
        if not resolved:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid product or variant: {item.product_id} / {item.variant_id}",
            )
        product, variant = resolved
        if not variant.in_stock or variant.stock == 0:
            raise HTTPException(
                status_code=400,
                detail=f"{product.name} ({variant.label}) is currently out of stock.",
            )
        key = (product.id, variant.id)
        wanted[key] = wanted.get(key, 0) + item.quantity
        if variant.stock is not None and wanted[key] > variant.stock:
            raise HTTPException(
                status_code=400,
                detail=f"We don't have that many of {product.name} ({variant.label}) in stock.",
            )
        lands_in_cart.add(product.land)
        resolved_items.append((product, variant, item.quantity))

    currency = charge_currency(payload.currency, [p.prices for p, _, _ in resolved_items])
    lines: list[CheckoutLineSummary] = []
    subtotal = subtotal_usd = 0
    line_usd: list[int] = []
    for product, variant, quantity in resolved_items:
        usd, local = variant_prices(product, variant)
        unit = usd if currency == BASE_CURRENCY else local[currency]
        subtotal += unit * quantity
        subtotal_usd += usd * quantity
        line_usd.append(usd * quantity)
        lines.append(
            CheckoutLineSummary(
                product_id=product.id,
                variant_id=variant.id,
                name=product.name,
                variant_label=variant.label,
                quantity=quantity,
                unit_price_cents=unit,
                line_total_cents=unit * quantity,
                image_url=variant.image_url or product.image_url,
            )
        )
    return _Priced(lines, subtotal, subtotal_usd, currency, len(lands_in_cart), line_usd)


def _absolute(url: str, base: str) -> str:
    return url if url.startswith("http") else f"{base}{url}"


def _create_stripe_session(session_kwargs: dict, settings: Settings, adaptive: bool):
    if adaptive and settings.stripe_adaptive_pricing:
        try:
            # Adaptive Pricing lets shoppers pay in their local currency.
            return stripe.checkout.Session.create(**session_kwargs, adaptive_pricing={"enabled": True})
        except stripe.error.InvalidRequestError as exc:
            if "adaptive_pricing" not in str(exc):
                raise
    return stripe.checkout.Session.create(**session_kwargs)


def _checked_shipping(payload: CheckoutSessionRequest) -> dict:
    """The validated address, or a 400 with a code the bag can translate."""
    if payload.shipping_address is None:
        raise HTTPException(
            status_code=400,
            detail={"code": "incomplete", "message": "Please add your shipping address."},
        )
    try:
        address = shipping.check_address(
            payload.shipping_address, shipping_countries(), get_settings_doc()["remote_postcodes"]
        )
    except shipping.ShippingNotAvailable as exc:
        raise HTTPException(status_code=400, detail={"code": exc.code, "message": str(exc)})
    return address.as_order_shipping()


# ---------- checkout ----------
def create_checkout_session(
    payload: CheckoutSessionRequest,
    settings: Settings,
    request: Request,
    user: User | None = None,
) -> CheckoutSessionResponse:
    priced = _price_cart(payload)
    ship_to = _checked_shipping(payload)
    # Signed-in shoppers: link the order to their account and prefill their email.
    user_id = user.id if user else None
    customer_email = payload.customer_email or (user.email if user else None)
    lines = priced.lines
    promo = promos.normalize(payload.promo_code)
    promo_result = promos.evaluate(
        promo,
        subtotal_usd_cents=priced.subtotal_usd,
        distinct_land_count=priced.land_count,
        email=customer_email,
    )
    if not promo_result.ok:
        raise HTTPException(status_code=400, detail=promo_result.error)
    eligible = eligible_usd = None
    if promo_result.product_ids:
        wanted_ids = set(promo_result.product_ids)
        eligible = sum(l.line_total_cents for l in lines if l.product_id in wanted_ids)
        eligible_usd = sum(u for l, u in zip(lines, priced.line_usd) if l.product_id in wanted_ids)
    amounts = compute_totals(
        subtotal=priced.subtotal,
        subtotal_usd_cents=priced.subtotal_usd,
        currency=priced.currency,
        promo=promo_result,
        eligible_subtotal=eligible,
        eligible_subtotal_usd=eligible_usd,
    )
    discount_cents = amounts["discount_cents"]
    shipping_cents = amounts["shipping_cents"]
    currency = priced.currency.lower()

    base = public_base_url(request, settings)
    totals = dict(**amounts, currency=currency)

    if settings.stripe_enabled:
        stripe.api_key = settings.stripe_secret_key.strip()
        stripe_line_items = [
            {
                "price_data": {
                    "currency": currency,
                    "product_data": {
                        "name": f"{line.name} — {line.variant_label}",
                        "images": [_absolute(line.image_url, base)],
                        "metadata": {"product_id": line.product_id},
                    },
                    "unit_amount": line.unit_price_cents,
                },
                "quantity": line.quantity,
            }
            for line in lines
        ]

        session_kwargs: dict = {
            "mode": "payment",
            "line_items": stripe_line_items,
            "shipping_options": [
                {
                    "shipping_rate_data": {
                        "type": "fixed_amount",
                        "fixed_amount": {"amount": shipping_cents, "currency": currency},
                        # Same wording as the shipping page: packing time, then transit.
                        "display_name": f"{'Free shipping' if shipping_cents == 0 else 'Shipping'}: "
                        f"packed in {handling_text()}, then {transit_text()} in transit",
                    }
                }
            ],
            "success_url": f"{base}/?checkout=success&session_id={{CHECKOUT_SESSION_ID}}",
            "cancel_url": f"{base}/?checkout=cancelled",
            "metadata": {"gift_note": payload.gift_note[:250], "promo_code": promo},
        }
        if discount_cents > 0:
            coupon = stripe.Coupon.create(
                amount_off=discount_cents,
                currency=currency,
                duration="once",
                max_redemptions=1,
                name=f"Promo {promo}",
            )
            session_kwargs["discounts"] = [{"coupon": coupon.id}]
        if customer_email and not settings.stripe_automatic_tax:
            session_kwargs["customer_email"] = customer_email
        if user_id:
            session_kwargs["client_reference_id"] = user_id

        try:
            if settings.stripe_automatic_tax:
                # Stripe Tax rejects payment_intent_data.shipping and reads the customer's address instead.
                customer = stripe.Customer.create(
                    shipping=ship_to, **({"email": customer_email} if customer_email else {})
                )
                session_kwargs["customer"] = customer.id
                session_kwargs["automatic_tax"] = {"enabled": True}
            else:
                # Fixed address: the payment page can't switch it to a place we don't ship to.
                session_kwargs["payment_intent_data"] = {"shipping": ship_to}
            # Exact local prices are charged as-is; USD carts let Stripe convert.
            session = _create_stripe_session(
                session_kwargs, settings, adaptive=currency == BASE_CURRENCY.lower()
            )
        except stripe.error.StripeError as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Payment provider error: {exc.user_message or 'please try again.'}",
            )
        save_order(
            OrderSessionDetails(
                session_id=session.id,
                status="unpaid",
                mode="stripe",
                created_at=int(time.time()),
                promo_code=promo,
                customer_email=customer_email,
                user_id=user_id,
                shipping=ship_to,
                gift_note=payload.gift_note,
                items=lines,
                **totals,
            )
        )
        return CheckoutSessionResponse(
            session_id=session.id, checkout_url=session.url, mode="stripe", **totals
        )

    if not settings.demo_checkout_enabled:
        raise HTTPException(
            status_code=503,
            detail="Payments are not configured yet. Please try again later.",
        )

    session_id = f"demo_cs_{uuid.uuid4().hex[:16]}"
    order = OrderSessionDetails(
        session_id=session_id,
        status="paid",
        mode="demo",
        created_at=int(time.time()),
        promo_code=promo,
        customer_email=customer_email or "bubu.fan@example.com",
        user_id=user_id,
        shipping=ship_to,
        gift_note=payload.gift_note,
        items=lines,
        **totals,
    )
    save_order(order)
    get_store().apply_sale(session_id, lines)
    promos.record_use(promo, session_id, order.customer_email)
    send_order_emails(order)
    return CheckoutSessionResponse(
        session_id=session_id,
        checkout_url=f"{base}/?checkout=success&session_id={session_id}&mode=demo",
        mode="demo",
        **totals,
    )


def get_checkout_session_details(session_id: str, settings: Settings) -> OrderSessionDetails:
    order = load_order(session_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")

    # The shopper can land on the success page before the webhook arrives.
    if order.mode == "stripe" and order.status == "unpaid" and settings.stripe_enabled:
        stripe.api_key = settings.stripe_secret_key.strip()
        try:
            session = stripe.checkout.Session.retrieve(session_id)
            order = mark_order_from_stripe_session(session) or order
        except stripe.error.StripeError:
            pass
    return order
