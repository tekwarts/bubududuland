"""Shopper sign-in (Google) and the user center: profile, purchase history, saved items."""

from __future__ import annotations

import hashlib
import time

from fastapi import APIRouter, BackgroundTasks, Cookie, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from app.config import Settings, get_settings, is_hosted
from app.notifications import send_welcome
from app.schemas import OrderSessionDetails
from app.stripe_service import load_order, save_order
from app.store import get_store
from app.users import (
    SESSION_COOKIE,
    GoogleIdentityError,
    User,
    get_saved,
    get_user,
    issue_session,
    order_history,
    read_session,
    set_saved,
    tier_for,
    upsert_user,
    verify_google_credential,
)

router = APIRouter(prefix="/api", tags=["account"])


# ---------- dependencies ----------
def optional_user(
    session: str | None = Cookie(default=None, alias=SESSION_COOKIE),
    settings: Settings = Depends(get_settings),
) -> User | None:
    uid = read_session(session, settings)
    return get_user(uid) if uid else None


def require_user(user: User | None = Depends(optional_user)) -> User:
    if not user:
        raise HTTPException(status_code=401, detail="Please sign in to see your account.")
    return user


def _set_session_cookie(response: Response, request: Request, user: User, settings: Settings) -> None:
    token, max_age = issue_session(user.id, settings)
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=max_age,
        httponly=True,
        secure=is_hosted() or request.url.scheme == "https",
        samesite="lax",
        path="/",
    )


def is_admin_user(user: User | None, settings: Settings) -> bool:
    # Only a Google-verified email counts, so nobody can claim an admin address.
    return bool(user and user.email_verified and settings.is_admin_email(user.email))


def _public_user(user: User, settings: Settings | None = None) -> dict:
    settings = settings or get_settings()
    return {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "picture": user.picture,
        "is_admin": is_admin_user(user, settings),
    }


# ---------- auth ----------
@router.get("/auth/config")
def auth_config(settings: Settings = Depends(get_settings)) -> dict:
    return {
        "google_client_id": settings.google_client_id.strip() or None,
        "dev_login": settings.dev_login_enabled,
    }


@router.get("/auth/session")
def auth_session(user: User | None = Depends(optional_user)) -> dict:
    return {"user": _public_user(user) if user else None}


class GoogleLoginRequest(BaseModel):
    credential: str = Field(min_length=20, max_length=8192)


@router.post("/auth/google")
async def google_login(
    payload: GoogleLoginRequest,
    request: Request,
    response: Response,
    background: BackgroundTasks,
    settings: Settings = Depends(get_settings),
) -> dict:
    if not settings.google_login_enabled:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured.")
    try:
        # Fetches Google's public keys (cached by google-auth) — keep it off the event loop.
        claims = await run_in_threadpool(
            verify_google_credential, payload.credential, settings.google_client_id.strip()
        )
    except GoogleIdentityError:
        raise HTTPException(status_code=401, detail="Google sign-in failed. Please try again.")
    user = upsert_user(
        sub=str(claims["sub"]),
        email=claims["email"],
        email_verified=bool(claims.get("email_verified")),
        name=claims.get("name") or claims.get("given_name") or "",
        picture=claims.get("picture") or "",
    )
    if user.created_at == user.last_login_at:  # first sign-in
        background.add_task(send_welcome, user.id, user.email, user.name)
    _set_session_cookie(response, request, user, settings)
    return {"user": _public_user(user)}


class DevLoginRequest(BaseModel):
    email: str = Field(default="dev.shopper@example.com", max_length=200)
    name: str = Field(default="Dev Shopper", max_length=100)


@router.post("/auth/dev-login")
def dev_login(
    payload: DevLoginRequest,
    request: Request,
    response: Response,
    settings: Settings = Depends(get_settings),
) -> dict:
    """Local testing without a Google client ID. Disabled unless AUTH_DEV_LOGIN=true, never on a host."""
    if not settings.dev_login_enabled:
        raise HTTPException(status_code=404, detail="Not Found")
    email = payload.email.strip().lower()
    user = upsert_user(
        sub=f"dev-{hashlib.sha256(email.encode()).hexdigest()[:16]}", email=email, email_verified=True, name=payload.name, picture=""
    )
    _set_session_cookie(response, request, user, settings)
    return {"user": _public_user(user)}


@router.post("/auth/logout")
def logout(response: Response) -> dict:
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


# ---------- user center ----------
def _summary(user: User, orders: list[OrderSessionDetails]) -> dict:
    paid = [o for o in orders if o.status == "paid"]
    purchased_ids: list[str] = []
    items_bought = 0
    for order in paid:
        for line in order.items:
            items_bought += line.quantity
            if line.product_id not in purchased_ids:
                purchased_ids.append(line.product_id)

    # Lifetime passport: lands of everything the shopper has bought (deleted products are skipped).
    catalog = {p.id: p for p in get_store().all(include_inactive=True)}
    lands = sorted({catalog[pid].land for pid in purchased_ids if pid in catalog})
    categories = sorted({catalog[pid].category for pid in purchased_ids if pid in catalog})

    return {
        "user": _public_user(user),
        "member_since": user.created_at,
        "tier": tier_for(len(paid)),
        "stats": {
            "paid_orders": len(paid),
            "items_bought": items_bought,
            "lands_collected": lands,
            "categories_bought": categories,
            "purchased_product_ids": purchased_ids,
        },
        "orders": [o.model_dump(mode="json", exclude={"user_id"}) for o in orders],
    }


@router.get("/account/summary")
def account_summary(user: User = Depends(require_user)) -> dict:
    return _summary(user, order_history(user))


class SavedPayload(BaseModel):
    product_ids: list[str] = Field(default_factory=list, max_length=200)
    # "merge" unions with what's stored (first sign-in on a device); "replace" overwrites.
    mode: str = Field(default="replace", pattern="^(merge|replace)$")


@router.get("/account/saved")
def read_saved(user: User = Depends(require_user)) -> dict:
    return {"product_ids": get_saved(user.id)}


@router.put("/account/saved")
def write_saved(payload: SavedPayload, user: User = Depends(require_user)) -> dict:
    ids = payload.product_ids
    if payload.mode == "merge":
        ids = [*get_saved(user.id), *ids]
    return {"product_ids": set_saved(user.id, ids)}


CLAIM_WINDOW_SECONDS = 24 * 3600


class ClaimRequest(BaseModel):
    session_id: str = Field(min_length=8, max_length=200)


@router.post("/account/claim-order")
def claim_order(payload: ClaimRequest, user: User = Depends(require_user)) -> dict:
    """Attach a just-placed guest order to the shopper who signs in on the success page.

    The checkout session id is only known to the buyer (it's in their Stripe redirect URL),
    and the window is short so an old leaked link can't be used to take over an order.
    """
    order = load_order(payload.session_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")
    if order.user_id == user.id:
        return {"claimed": True}
    if order.user_id or time.time() - (order.created_at or 0) > CLAIM_WINDOW_SECONDS:
        raise HTTPException(status_code=409, detail="This order can't be added to your account.")
    order.user_id = user.id
    save_order(order)
    return {"claimed": True}
