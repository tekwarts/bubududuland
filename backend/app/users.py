"""Shopper accounts: Google identity, session tokens, order history and saved items.

Storage layout (same KV layer as products and orders):

- ``user:<uid>``             profile {id, email, name, picture, created_at, last_login_at}
- ``user_orders:<uid>``      order session ids placed while signed in, newest first
- ``email_orders:<email>``   order session ids by (lower-cased) customer email, so
                             orders placed as a guest show up once the shopper signs
                             in with a Google account that has that verified email
- ``user_saved:<uid>``       saved keepsake product ids (synced across devices)

``uid`` is ``g_<Google subject id>``: stable even if the shopper changes their email.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import time

from pydantic import BaseModel

from app.config import Settings
from app.kv import get_kv
from app.schemas import OrderSessionDetails

SESSION_COOKIE = "bd_session"
MAX_USER_ORDERS = 500
MAX_SAVED = 200
GOOGLE_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}

# Loyalty tiers by number of paid orders (currency-agnostic, easy to explain).
TIERS = [
    {"id": "visitor", "min_orders": 0},
    {"id": "explorer", "min_orders": 1},
    {"id": "sweetheart", "min_orders": 3},
    {"id": "grand_tourer", "min_orders": 6},
]


class User(BaseModel):
    id: str
    email: str
    email_verified: bool = False
    name: str = ""
    picture: str = ""
    created_at: int
    last_login_at: int


class GoogleIdentityError(ValueError):
    pass


# ---------- Google ID token ----------
def verify_google_credential(credential: str, client_id: str) -> dict:
    """Verify a Google Identity Services ID token (signature, audience, issuer, expiry)."""
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token

    try:
        claims = id_token.verify_oauth2_token(credential, google_requests.Request(), client_id)
    except ValueError as exc:  # bad signature, wrong audience, expired, malformed
        raise GoogleIdentityError(str(exc)) from exc
    if claims.get("iss") not in GOOGLE_ISSUERS:
        raise GoogleIdentityError("Wrong token issuer.")
    if not claims.get("sub") or not claims.get("email"):
        raise GoogleIdentityError("Google account has no email.")
    return claims


# ---------- session tokens ----------
def _session_key(settings: Settings) -> bytes:
    raw = (
        settings.user_session_secret.strip()
        or f"bubududu-user::{settings.admin_token_secret.strip() or settings.effective_admin_password}"
    )
    return hashlib.sha256(raw.encode()).digest()


def issue_session(uid: str, settings: Settings) -> tuple[str, int]:
    max_age = settings.user_session_ttl_days * 86400
    body = f"{uid}.{int(time.time()) + max_age}.{secrets.token_hex(8)}"
    sig = hmac.new(_session_key(settings), body.encode(), hashlib.sha256).hexdigest()
    return base64.urlsafe_b64encode(f"{body}.{sig}".encode()).decode(), max_age


def read_session(token: str | None, settings: Settings) -> str | None:
    """Return the user id in a valid, unexpired session token."""
    if not token:
        return None
    try:
        decoded = base64.urlsafe_b64decode(token.encode()).decode()
        body, sig = decoded.rsplit(".", 1)
        uid, expires_at, _ = body.rsplit(".", 2)
        expired = int(expires_at) <= time.time()
    except (ValueError, UnicodeDecodeError):
        return None
    expected = hmac.new(_session_key(settings), body.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected) or expired:
        return None
    return uid


# ---------- profiles ----------
def _email_key(email: str) -> str:
    return f"email_orders:{email.strip().lower()}"


def upsert_user(*, sub: str, email: str, email_verified: bool, name: str, picture: str) -> User:
    kv = get_kv()
    uid = f"g_{sub}"
    now = int(time.time())
    existing = kv.get(f"user:{uid}")
    user = User(
        id=uid,
        email=email.strip().lower(),
        email_verified=email_verified,
        name=name,
        picture=picture,
        created_at=(existing or {}).get("created_at", now),
        last_login_at=now,
    )
    kv.set(f"user:{uid}", user.model_dump())
    return user


def get_user(uid: str) -> User | None:
    raw = get_kv().get(f"user:{uid}")
    return User.model_validate(raw) if raw else None


# ---------- order links ----------
def index_order(order: OrderSessionDetails) -> None:
    """Called whenever an order is saved: link it to its shopper and email."""
    kv = get_kv()
    if order.user_id:
        kv.push_front(f"user_orders:{order.user_id}", order.session_id, MAX_USER_ORDERS)
    # Guest demo orders carry a placeholder email, so only real (Stripe) or signed-in emails count.
    if order.customer_email and (order.mode == "stripe" or order.user_id):
        kv.push_front(_email_key(order.customer_email), order.session_id, MAX_USER_ORDERS)


STALE_UNPAID_SECONDS = 24 * 3600


def order_history(user: User) -> list[OrderSessionDetails]:
    """Orders placed while signed in, plus guest orders with the same verified email."""
    kv = get_kv()
    ids = list(kv.range(f"user_orders:{user.id}", MAX_USER_ORDERS))
    if user.email_verified:
        ids += kv.range(_email_key(user.email), MAX_USER_ORDERS)
    unique = list(dict.fromkeys(ids))
    docs = kv.mget([f"order:{sid}" for sid in unique])
    now = time.time()
    orders = []
    for doc in docs:
        if not doc:
            continue
        order = OrderSessionDetails.model_validate(doc)
        # Another shopper's order that happens to share the email? Only if it's theirs.
        if order.user_id and order.user_id != user.id:
            continue
        # Abandoned / expired Stripe sessions are noise in a purchase history.
        if order.status == "expired":
            continue
        if order.status == "unpaid" and now - (order.created_at or 0) > STALE_UNPAID_SECONDS:
            continue
        orders.append(order)
    orders.sort(key=lambda o: o.created_at or 0, reverse=True)
    return orders


def tier_for(paid_orders: int) -> dict:
    current = TIERS[0]
    for tier in TIERS:
        if paid_orders >= tier["min_orders"]:
            current = tier
    idx = TIERS.index(current)
    nxt = TIERS[idx + 1] if idx + 1 < len(TIERS) else None
    return {
        "id": current["id"],
        "level": idx,
        "next_id": nxt["id"] if nxt else None,
        "orders_to_next": (nxt["min_orders"] - paid_orders) if nxt else 0,
        "next_min_orders": nxt["min_orders"] if nxt else None,
        "min_orders": current["min_orders"],
    }


# ---------- saved keepsakes ----------
def get_saved(uid: str) -> list[str]:
    return list(get_kv().get(f"user_saved:{uid}") or [])


def set_saved(uid: str, product_ids: list[str]) -> list[str]:
    clean = list(dict.fromkeys(str(p)[:80] for p in product_ids if p))[:MAX_SAVED]
    get_kv().set(f"user_saved:{uid}", clean)
    return clean
