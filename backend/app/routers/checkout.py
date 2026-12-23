import stripe
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field

from app.kv import get_kv

from app.catalog import TOTAL_PARK_LANDS
from app.config import Settings, get_settings
from app import promos
from app.routers.account import optional_user
from app.site import get_settings_doc
from app.schemas import CheckoutSessionRequest, CheckoutSessionResponse, OrderSessionDetails
from app.stripe_service import (
    create_checkout_session,
    get_checkout_session_details,
    mark_order_from_stripe_session,
)

router = APIRouter(prefix="/api/checkout", tags=["checkout"])


@router.get("/config")
def checkout_config(settings: Settings = Depends(get_settings)) -> dict:
    # Never list promo codes here: they are validated server-side only.
    return {
        "stripe_enabled": settings.stripe_enabled,
        "mode": "stripe"
        if settings.stripe_enabled
        else ("demo" if settings.demo_checkout_enabled else "unavailable"),
        "free_shipping_threshold_cents": get_settings_doc()["free_shipping_threshold_cents"],
        "total_park_lands": TOTAL_PARK_LANDS,
    }


class PromoRequest(BaseModel):
    code: str = Field(default="", max_length=32)
    subtotal_cents: int = Field(default=0, ge=0)
    distinct_land_count: int = Field(default=0, ge=0, le=TOTAL_PARK_LANDS)
    email: str | None = Field(default=None, max_length=254)


@router.post("/promo")
def validate_promo(payload: PromoRequest, request: Request, user=Depends(optional_user)) -> dict:
    code = promos.normalize(payload.code)
    if not code:
        raise HTTPException(status_code=400, detail="Please enter a promo code.")
    kv = get_kv()
    ip = request.client.host if request.client else "unknown"
    # Slow down code guessing.
    if kv.incr(f"promo_try:{ip}", 1, ttl_seconds=3600) > 60:
        raise HTTPException(status_code=429, detail="Too many attempts. Try again later.")
    result = promos.evaluate(
        code,
        subtotal_usd_cents=payload.subtotal_cents,
        distinct_land_count=payload.distinct_land_count,
        email=payload.email or (user.email if user else None),
    )
    if not result.ok:
        raise HTTPException(status_code=result.status, detail=result.error)
    return {
        "code": code,
        "percent_off": result.percent,
        "amount_off_usd_cents": result.amount_off_usd_cents,
        "product_ids": list(result.product_ids),
        "discount_cents": result.discount(payload.subtotal_cents, payload.subtotal_cents),
    }


@router.post("/session", response_model=CheckoutSessionResponse)
def start_checkout(
    payload: CheckoutSessionRequest,
    request: Request,
    settings: Settings = Depends(get_settings),
    user=Depends(optional_user),
) -> CheckoutSessionResponse:
    return create_checkout_session(payload, settings, request, user)


@router.get(
    "/session/{session_id}",
    response_model=OrderSessionDetails,
    response_model_exclude={"user_id", "shipping"},
)
def read_checkout_session(
    session_id: str,
    settings: Settings = Depends(get_settings),
) -> OrderSessionDetails:
    return get_checkout_session_details(session_id, settings)


PAYMENT_EVENTS = {
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "checkout.session.expired",
}


@router.post("/webhook")
async def stripe_webhook(
    request: Request,
    stripe_signature: str | None = Header(default=None, alias="Stripe-Signature"),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Stripe -> us. Configure in Stripe Dashboard: <site>/api/checkout/webhook."""
    secret = settings.stripe_webhook_secret.strip()
    if not secret:
        raise HTTPException(status_code=503, detail="STRIPE_WEBHOOK_SECRET is not configured.")
    if not stripe_signature:
        raise HTTPException(status_code=400, detail="Missing Stripe-Signature header")
    payload = await request.body()
    try:
        event = stripe.Webhook.construct_event(payload=payload, sig_header=stripe_signature, secret=secret)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid webhook payload")
    except stripe.error.SignatureVerificationError:
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    if event["type"] in PAYMENT_EVENTS:
        failed = event["type"] == "checkout.session.async_payment_failed"
        mark_order_from_stripe_session(event["data"]["object"], "failed" if failed else None)
    return {"received": True, "event_type": event["type"]}
