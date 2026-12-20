"""Promo codes: stored server-side, validated server-side, never listed publicly.

Storage (KV layer):
- ``promo:<CODE>``        the promo definition (see ``Promo``)
- ``promo_index``         list of codes, newest first (admin listing)
- ``promo_uses:<CODE>``   atomic counter of paid redemptions
- ``promo_use_log:<CODE>`` list of "<ts>|<order id>|<email>" entries
- ``promo_email_uses:<CODE>:<email>`` per-customer counter

Built-in promos are created on first use:
- GRANDTOUR20: 20% off once a bag holds souvenirs from all 5 Lands (stamp reward).
- COUPLE15: disabled — Pair variants already carry the 20% pair price.
- BUBUDUDU10: disabled — replaced by single-use WELCOME-XXXXXX codes that are
  emailed to new subscribers (10% off their first order).
"""

from __future__ import annotations

import secrets
import time
from dataclasses import dataclass

from pydantic import BaseModel, Field

from app.kv import get_kv

INDEX_KEY = "promo_index"
MAX_PROMOS = 50_000
TOTAL_PARK_LANDS = 5
WELCOME_PERCENT = 10


class Promo(BaseModel):
    code: str
    kind: str = Field(default="percent", pattern="^(percent|fixed)$")
    # percent: 1–100. fixed: USD cents.
    value: int = Field(ge=1)
    active: bool = True
    description: str = ""
    min_subtotal_cents: int = 0  # USD cents, before discount
    starts_at: int | None = None
    ends_at: int | None = None
    max_uses: int | None = None  # total paid redemptions
    per_customer: int | None = None  # paid redemptions per email
    product_ids: list[str] = Field(default_factory=list)  # empty = whole bag
    first_order_only: bool = False
    requires_all_lands: bool = False
    # Single-use codes issued to one subscriber.
    issued_to: str | None = None
    source: str = "admin"  # admin | builtin | welcome
    created_at: int = 0


BUILTIN: list[Promo] = [
    Promo(code="GRANDTOUR20", value=20, requires_all_lands=True, source="builtin",
          description="Passport reward: souvenirs from all 5 Lands"),
    Promo(code="COUPLE15", value=15, active=False, source="builtin",
          description="Retired: Pair variants already carry the 20% pair price"),
    Promo(code="BUBUDUDU10", value=10, active=False, source="builtin",
          description="Retired: new subscribers get a single-use WELCOME code instead"),
]


def _key(code: str) -> str:
    return f"promo:{code}"


def normalize(code: str | None) -> str:
    return (code or "").strip().upper()


def _ensure_builtins() -> None:
    kv = get_kv()
    for promo in BUILTIN:
        if kv.set(_key(promo.code), promo.model_copy(update={"created_at": int(time.time())}).model_dump(), nx=True):
            kv.push_front(INDEX_KEY, promo.code, MAX_PROMOS)


def get_promo(code: str) -> Promo | None:
    code = normalize(code)
    if not code:
        return None
    _ensure_builtins()
    raw = get_kv().get(_key(code))
    return Promo.model_validate(raw) if raw else None


def save_promo(promo: Promo) -> Promo:
    promo.code = normalize(promo.code)
    kv = get_kv()
    if not promo.created_at:
        promo.created_at = int(time.time())
    kv.set(_key(promo.code), promo.model_dump())
    kv.push_front(INDEX_KEY, promo.code, MAX_PROMOS)
    return promo


def list_promos(limit: int = 500) -> list[dict]:
    _ensure_builtins()
    kv = get_kv()
    codes = kv.range(INDEX_KEY, limit)
    docs = kv.mget([_key(c) for c in codes])
    uses = kv.counters([f"promo_uses:{c}" for c in codes])
    return [dict(doc, uses=u or 0) for doc, u in zip(docs, uses) if doc]


def usage_log(code: str, limit: int = 500) -> list[str]:
    return get_kv().range(f"promo_use_log:{normalize(code)}", limit)


def has_paid_order(email: str | None) -> bool:
    """True if this email already has a paid order (for first-order-only codes)."""
    if not email:
        return False
    from app.users import _email_key  # local import: users imports schemas only

    kv = get_kv()
    ids = kv.range(_email_key(email), 200)
    docs = kv.mget([f"order:{sid}" for sid in ids]) if ids else []
    return any(d and d.get("status") == "paid" for d in docs)


@dataclass
class PromoResult:
    ok: bool
    code: str = ""
    error: str | None = None
    status: int = 400
    percent: int = 0
    amount_off_usd_cents: int = 0
    product_ids: tuple[str, ...] = ()

    def discount(self, eligible_subtotal: int, eligible_subtotal_usd: int) -> int:
        """Discount in the charge currency for the eligible part of the bag."""
        if not self.ok or eligible_subtotal <= 0:
            return 0
        if self.percent:
            return (eligible_subtotal * self.percent) // 100
        if not eligible_subtotal_usd:
            return 0
        off = min(self.amount_off_usd_cents, eligible_subtotal_usd)
        # Same share of the bag in whatever currency is charged.
        return min(eligible_subtotal, round(off * eligible_subtotal / eligible_subtotal_usd))


def evaluate(
    code: str,
    *,
    subtotal_usd_cents: int,
    distinct_land_count: int,
    email: str | None = None,
) -> PromoResult:
    code = normalize(code)
    if not code:
        return PromoResult(ok=True)
    promo = get_promo(code)
    if not promo or not promo.active:
        return PromoResult(ok=False, code=code, status=404, error="This promo code isn't valid.")
    now = int(time.time())
    if promo.starts_at and now < promo.starts_at:
        return PromoResult(ok=False, code=code, error="This promo code isn't active yet.")
    if promo.ends_at and now > promo.ends_at:
        return PromoResult(ok=False, code=code, error="This promo code has expired.")
    if promo.min_subtotal_cents and subtotal_usd_cents < promo.min_subtotal_cents:
        return PromoResult(ok=False, code=code, error="Your bag doesn't reach this code's minimum yet.")
    if promo.requires_all_lands and distinct_land_count < TOTAL_PARK_LANDS:
        return PromoResult(
            ok=False,
            code=code,
            error=f"{code} unlocks with souvenirs from all {TOTAL_PARK_LANDS} Lands "
            f"({distinct_land_count}/{TOTAL_PARK_LANDS} stamped).",
        )
    kv = get_kv()
    if promo.max_uses is not None and (kv.counters([f"promo_uses:{code}"])[0] or 0) >= promo.max_uses:
        return PromoResult(ok=False, code=code, error="This promo code has already been used.")
    check_email = (email or promo.issued_to or "").strip().lower() or None
    if promo.per_customer is not None and check_email:
        used = kv.counters([f"promo_email_uses:{code}:{check_email}"])[0] or 0
        if used >= promo.per_customer:
            return PromoResult(ok=False, code=code, error="You've already used this promo code.")
    if promo.first_order_only and check_email and has_paid_order(check_email):
        return PromoResult(ok=False, code=code, error="This code is for your first order only.")
    return PromoResult(
        ok=True,
        code=code,
        percent=promo.value if promo.kind == "percent" else 0,
        amount_off_usd_cents=promo.value if promo.kind == "fixed" else 0,
        product_ids=tuple(promo.product_ids),
    )


def record_use(code: str, order_id: str, email: str | None) -> None:
    """Count a redemption once per paid order."""
    code = normalize(code)
    if not code:
        return
    kv = get_kv()
    if not kv.set(f"promo_used_by:{order_id}", code, nx=True):
        return
    kv.incr(f"promo_uses:{code}", 1)
    if email:
        kv.incr(f"promo_email_uses:{code}:{email.strip().lower()}", 1)
    kv.push_front(f"promo_use_log:{code}", f"{int(time.time())}|{order_id}|{email or ''}", 5000)


def welcome_code_for(email: str) -> str:
    """The subscriber's single-use first-order code (created once per email)."""
    email = email.strip().lower()
    kv = get_kv()
    existing = kv.get(f"welcome_code:{email}")
    if existing:
        return existing
    code = f"WELCOME-{secrets.token_hex(3).upper()}"
    if not kv.set(f"welcome_code:{email}", code, nx=True):
        return kv.get(f"welcome_code:{email}")
    save_promo(
        Promo(
            code=code,
            value=WELCOME_PERCENT,
            max_uses=1,
            per_customer=1,
            first_order_only=True,
            issued_to=email,
            source="welcome",
            description="First-order code for a new subscriber",
        )
    )
    return code
