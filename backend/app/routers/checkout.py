import stripe
from fastapi import APIRouter, Depends, Header, HTTPException, Request

from app.catalog import (
    PASSPORT_PROMO_CODE,
    PROMO_CODES,
    TOTAL_PARK_LANDS,
    compute_discount_cents,
    validate_promo_eligibility,
)
from app.config import Settings, get_settings
from app.routers.account import optional_user
from app.schemas import CheckoutSessionRequest, CheckoutSessionResponse, OrderSessionDetails
from app.stripe_service import (
    create_checkout_session,
    get_checkout_session_details,
    mark_order_from_stripe_session,
)

router = APIRouter(prefix="/api/checkout", tags=["checkout"])


@router.get("/config")
def checkout_config(settings: Settings = Depends(get_settings)) -> dict:
    return {
        "stripe_enabled": settings.stripe_enabled,
        "mode": "stripe"
        if settings.stripe_enabled
        else ("demo" if settings.demo_checkout_enabled else "unavailable"),
        "free_shipping_threshold_cents": 5000,
        "promo_codes": list(PROMO_CODES.keys()),
        "passport_promo_code": PASSPORT_PROMO_CODE,
        "total_park_lands": TOTAL_PARK_LANDS,
    }


@router.post("/promo")
def validate_promo(payload: dict) -> dict:
    code = str(payload.get("code", "")).strip().upper()
    subtotal_cents = int(payload.get("subtotal_cents", 0))
    distinct_land_count = int(payload.get("distinct_land_count", 0))
    if not code:
        raise HTTPException(status_code=400, detail="Please enter a promo code.")
    ok, error_msg = validate_promo_eligibility(code, distinct_land_count)
    if not ok:
        status = 400 if code == PASSPORT_PROMO_CODE else 404
        raise HTTPException(status_code=status, detail=error_msg)
    pct = PROMO_CODES[code]
    return {
        "code": code,
        "percent_off": pct,
        "discount_cents": compute_discount_cents(subtotal_cents, code, distinct_land_count),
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
    response_model_exclude={"user_id"},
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
