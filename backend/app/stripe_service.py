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

from app.catalog import (
    compute_discount_cents,
    compute_shipping_cents,
    validate_promo_eligibility,
)
from app.config import Settings
from app.kv import get_kv
from app.schemas import (
    CheckoutLineSummary,
    CheckoutSessionRequest,
    CheckoutSessionResponse,
    OrderSessionDetails,
)
from app.store import get_store

ORDERS_INDEX = "orders"
MAX_ORDERS_INDEXED = 1000


# ---------- order persistence ----------
def save_order(order: OrderSessionDetails) -> None:
    kv = get_kv()
    kv.set(f"order:{order.session_id}", order.model_dump(mode="json"))
    kv.push_front(ORDERS_INDEX, order.session_id, MAX_ORDERS_INDEXED)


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
    save_order(order)
    return order


# ---------- helpers ----------
def public_base_url(request: Request, settings: Settings) -> str:
    if settings.frontend_url.strip():
        return settings.frontend_url.strip().rstrip("/")
    if os.environ.get("VERCEL"):
        host = request.headers.get("x-forwarded-host") or request.headers.get("host")
        if host:
            return f"https://{host}"
    return "http://localhost:5173"


def _build_line_summaries(payload: CheckoutSessionRequest) -> tuple[list[CheckoutLineSummary], int, int]:
    lines: list[CheckoutLineSummary] = []
    subtotal_cents = 0
    lands_in_cart: set[str] = set()
    store = get_store()

    for item in payload.items:
        resolved = store.get_product_and_variant(item.product_id, item.variant_id)
        if not resolved:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid product or variant: {item.product_id} / {item.variant_id}",
            )
        product, variant = resolved
        if not variant.in_stock:
            raise HTTPException(
                status_code=400,
                detail=f"{product.name} ({variant.label}) is currently out of stock.",
            )
        lands_in_cart.add(product.land)
        line_total = product.price_cents * item.quantity
        subtotal_cents += line_total
        lines.append(
            CheckoutLineSummary(
                product_id=product.id,
                name=product.name,
                variant_label=variant.label,
                quantity=item.quantity,
                unit_price_cents=product.price_cents,
                line_total_cents=line_total,
                image_url=product.image_url,
            )
        )
    return lines, subtotal_cents, len(lands_in_cart)


def _absolute(url: str, base: str) -> str:
    return url if url.startswith("http") else f"{base}{url}"


def _create_stripe_session(session_kwargs: dict, settings: Settings):
    if settings.stripe_adaptive_pricing:
        try:
            # Adaptive Pricing lets shoppers pay in their local currency.
            return stripe.checkout.Session.create(**session_kwargs, adaptive_pricing={"enabled": True})
        except stripe.error.InvalidRequestError as exc:
            if "adaptive_pricing" not in str(exc):
                raise
    return stripe.checkout.Session.create(**session_kwargs)


# ---------- checkout ----------
def create_checkout_session(
    payload: CheckoutSessionRequest,
    settings: Settings,
    request: Request,
) -> CheckoutSessionResponse:
    lines, subtotal_cents, distinct_land_count = _build_line_summaries(payload)
    promo = payload.promo_code.strip().upper()
    if promo:
        ok, error_msg = validate_promo_eligibility(promo, distinct_land_count)
        if not ok:
            raise HTTPException(status_code=400, detail=error_msg)
    discount_cents = compute_discount_cents(subtotal_cents, promo, distinct_land_count)
    discounted_subtotal = max(0, subtotal_cents - discount_cents)
    shipping_cents = compute_shipping_cents(discounted_subtotal)
    total_cents = discounted_subtotal + shipping_cents

    base = public_base_url(request, settings)
    totals = dict(
        subtotal_cents=subtotal_cents,
        discount_cents=discount_cents,
        shipping_cents=shipping_cents,
        total_cents=total_cents,
    )

    if settings.stripe_enabled:
        stripe.api_key = settings.stripe_secret_key.strip()
        stripe_line_items = [
            {
                "price_data": {
                    "currency": "usd",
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
            "shipping_address_collection": {
                "allowed_countries": [
                    "US", "CA", "GB", "DE", "FR", "ES", "IT", "NL", "BE", "AT", "CH",
                    "IE", "PT", "SE", "DK", "FI", "NO", "PL", "AU", "NZ", "JP", "SG",
                    "HK", "MX",
                ]
            },
            "shipping_options": [
                {
                    "shipping_rate_data": {
                        "type": "fixed_amount",
                        "fixed_amount": {"amount": shipping_cents, "currency": "usd"},
                        "display_name": "Free Bubu & Dudu Express"
                        if shipping_cents == 0
                        else "Standard Pastel Parcel",
                        "delivery_estimate": {
                            "minimum": {"unit": "business_day", "value": 3},
                            "maximum": {"unit": "business_day", "value": 5},
                        },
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
                currency="usd",
                duration="once",
                max_redemptions=1,
                name=f"Promo {promo}",
            )
            session_kwargs["discounts"] = [{"coupon": coupon.id}]
        if payload.customer_email:
            session_kwargs["customer_email"] = payload.customer_email

        try:
            session = _create_stripe_session(session_kwargs, settings)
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
                customer_email=payload.customer_email,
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
    save_order(
        OrderSessionDetails(
            session_id=session_id,
            status="paid",
            mode="demo",
            created_at=int(time.time()),
            promo_code=promo,
            customer_email=payload.customer_email or "bubu.fan@example.com",
            gift_note=payload.gift_note,
            items=lines,
            **totals,
        )
    )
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
