import uuid
import stripe
from fastapi import HTTPException

from app.catalog import (
    compute_discount_cents,
    compute_shipping_cents,
    get_product_and_variant,
    validate_promo_eligibility,
)
from app.config import Settings
from app.schemas import (
    CheckoutLineSummary,
    CheckoutSessionRequest,
    CheckoutSessionResponse,
    OrderSessionDetails,
)

# In-memory store for demo mode sessions (when STRIPE_SECRET_KEY is not configured).
_DEMO_SESSIONS: dict[str, OrderSessionDetails] = {}


def _build_line_summaries(payload: CheckoutSessionRequest) -> tuple[list[CheckoutLineSummary], int, int]:
    lines: list[CheckoutLineSummary] = []
    subtotal_cents = 0
    lands_in_cart: set[str] = set()

    for item in payload.items:
        resolved = get_product_and_variant(item.product_id, item.variant_id)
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


def create_checkout_session(
    payload: CheckoutSessionRequest,
    settings: Settings,
) -> CheckoutSessionResponse:
    lines, subtotal_cents, distinct_land_count = _build_line_summaries(payload)
    if payload.promo_code.strip():
        ok, error_msg = validate_promo_eligibility(payload.promo_code, distinct_land_count)
        if not ok:
            raise HTTPException(status_code=400, detail=error_msg)
    discount_cents = compute_discount_cents(subtotal_cents, payload.promo_code, distinct_land_count)
    discounted_subtotal = max(0, subtotal_cents - discount_cents)
    shipping_cents = compute_shipping_cents(discounted_subtotal)
    total_cents = discounted_subtotal + shipping_cents

    frontend = settings.frontend_url.rstrip("/")

    if settings.stripe_enabled:
        stripe.api_key = settings.stripe_secret_key.strip()
        stripe_line_items = [
            {
                "price_data": {
                    "currency": "usd",
                    "product_data": {
                        "name": f"{line.name} — {line.variant_label}",
                        "images": [f"{frontend}{line.image_url}"],
                    },
                    "unit_amount": line.unit_price_cents,
                },
                "quantity": line.quantity,
            }
            for line in lines
        ]

        discounts = []
        if discount_cents > 0:
            coupon = stripe.Coupon.create(
                amount_off=discount_cents,
                currency="usd",
                duration="once",
                name=f"Promo {payload.promo_code.strip().upper()}",
            )
            discounts.append({"coupon": coupon.id})

        shipping_options = [
            {
                "shipping_rate_data": {
                    "type": "fixed_amount",
                    "fixed_amount": {"amount": shipping_cents, "currency": "usd"},
                    "display_name": "Free Bubu & Dudu Express" if shipping_cents == 0 else "Standard Pastel Parcel",
                    "delivery_estimate": {
                        "minimum": {"unit": "business_day", "value": 3},
                        "maximum": {"unit": "business_day", "value": 5},
                    },
                }
            }
        ]

        session_kwargs: dict = {
            "mode": "payment",
            "line_items": stripe_line_items,
            "shipping_options": shipping_options,
            "success_url": f"{frontend}/?checkout=success&session_id={{CHECKOUT_SESSION_ID}}",
            "cancel_url": f"{frontend}/?checkout=cancelled",
            "metadata": {
                "gift_note": payload.gift_note[:250],
                "promo_code": payload.promo_code.strip().upper(),
            },
        }
        if discounts:
            session_kwargs["discounts"] = discounts
        if payload.customer_email:
            session_kwargs["customer_email"] = payload.customer_email

        session = stripe.checkout.Session.create(**session_kwargs)
        return CheckoutSessionResponse(
            session_id=session.id,
            checkout_url=session.url,
            mode="stripe",
            subtotal_cents=subtotal_cents,
            discount_cents=discount_cents,
            shipping_cents=shipping_cents,
            total_cents=total_cents,
        )

    # Demo mode fallback when STRIPE_SECRET_KEY is not configured
    session_id = f"demo_cs_{uuid.uuid4().hex[:16]}"
    _DEMO_SESSIONS[session_id] = OrderSessionDetails(
        session_id=session_id,
        status="paid",
        mode="demo",
        customer_email=payload.customer_email or "bubu.fan@example.com",
        gift_note=payload.gift_note,
        subtotal_cents=subtotal_cents,
        discount_cents=discount_cents,
        shipping_cents=shipping_cents,
        total_cents=total_cents,
        items=lines,
    )
    return CheckoutSessionResponse(
        session_id=session_id,
        checkout_url=f"{frontend}/?checkout=success&session_id={session_id}&mode=demo",
        mode="demo",
        subtotal_cents=subtotal_cents,
        discount_cents=discount_cents,
        shipping_cents=shipping_cents,
        total_cents=total_cents,
    )


def get_checkout_session_details(session_id: str, settings: Settings) -> OrderSessionDetails:
    if session_id.startswith("demo_cs_"):
        order = _DEMO_SESSIONS.get(session_id)
        if not order:
            raise HTTPException(status_code=404, detail="Demo checkout session not found.")
        return order

    if not settings.stripe_enabled:
        raise HTTPException(status_code=400, detail="Stripe is not configured for live session lookup.")

    stripe.api_key = settings.stripe_secret_key.strip()
    try:
        session = stripe.checkout.Session.retrieve(session_id, expand=["line_items"])
    except stripe.error.StripeError as exc:
        raise HTTPException(status_code=404, detail=f"Stripe session lookup failed: {exc.user_message or str(exc)}")

    items: list[CheckoutLineSummary] = []
    for li in session.get("line_items", {}).get("data", []):
        qty = li.get("quantity", 1)
        amount_total = li.get("amount_total", 0)
        items.append(
            CheckoutLineSummary(
                product_id=li.get("price", {}).get("product", "stripe_item"),
                name=li.get("description", "Bubu & Dudu Souvenir"),
                variant_label="Standard",
                quantity=qty,
                unit_price_cents=amount_total // max(1, qty),
                line_total_cents=amount_total,
                image_url="/images/heart-stars.png",
            )
        )

    total_details = session.get("total_details") or {}
    return OrderSessionDetails(
        session_id=session.id,
        status=session.get("payment_status", "unpaid"),
        mode="stripe",
        customer_email=(session.get("customer_details") or {}).get("email"),
        gift_note=(session.get("metadata") or {}).get("gift_note", ""),
        subtotal_cents=session.get("amount_subtotal") or 0,
        discount_cents=total_details.get("amount_discount") or 0,
        shipping_cents=total_details.get("amount_shipping") or 0,
        total_cents=session.get("amount_total") or 0,
        items=items,
    )
