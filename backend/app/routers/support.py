"""Return / withdrawal requests and the contact form.

Anti-spam: a hidden field people never see, a minimum fill time, and limits per visitor
and per email address. Requests are stored first, then emailed, so a mail outage never loses one.
"""

from __future__ import annotations

import re
import secrets
import time

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator

from app.kv import get_kv
from app.notifications import send_contact_message, send_return_request
from app.routers.locale import _client_ip

router = APIRouter(prefix="/api/support", tags=["support"])

_EMAIL_RE = re.compile(r"^[^@\s<>,;\"]+@[^@\s<>,;\"]+\.[^@\s<>,;\"]+$")
MIN_FILL_SECONDS = 2
MAX_PER_IP_HOUR = 8
MAX_PER_EMAIL_DAY = 5
MAX_INDEXED = 5000


class _Form(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(max_length=254)
    order_number: str = Field(default="", max_length=80)
    website: str = Field(default="", max_length=200)  # honeypot: hidden on the page
    elapsed_seconds: float = 0  # how long the form was open

    @field_validator("name", "order_number")
    @classmethod
    def _one_line(cls, v: str) -> str:
        return re.sub(r"\s+", " ", v).strip()

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip().lower()
        if not _EMAIL_RE.match(v):
            raise ValueError("Please enter a valid email address.")
        return v


class ReturnRequest(_Form):
    order_number: str = Field(min_length=4, max_length=80)
    items: str = Field(default="", max_length=500)
    reason: str = Field(default="", max_length=1000)


class ContactMessage(_Form):
    message: str = Field(min_length=2, max_length=4000)


def _looks_automated(form: _Form) -> bool:
    return bool(form.website.strip()) or form.elapsed_seconds < MIN_FILL_SECONDS


def _limit(request: Request, form: _Form) -> None:
    kv = get_kv()
    ip = _client_ip(request) or "unknown"
    if (
        kv.incr(f"support_ip:{ip}", 1, ttl_seconds=3600) > MAX_PER_IP_HOUR
        or kv.incr(f"support_email:{form.email}", 1, ttl_seconds=86400) > MAX_PER_EMAIL_DAY
    ):
        raise HTTPException(status_code=429, detail="Too many messages. Please try again later or email us.")


def _matching_order(form: _Form) -> str | None:
    """The order with this number and email, if any. Only ever shown to the shop, never to the visitor."""
    ref = form.order_number.lstrip("#").lower()
    ids = get_kv().range(f"email_orders:{form.email}", 200)
    return next((sid for sid in ids if sid.lower().endswith(ref)), None) if len(ref) >= 8 else None


@router.post("/returns")
def request_return(payload: ReturnRequest, request: Request) -> dict:
    if _looks_automated(payload):
        raise HTTPException(status_code=400, detail="Please try again in a few seconds.")
    _limit(request, payload)
    now = int(time.time())
    order_id = _matching_order(payload)
    record = {
        "id": f"R-{secrets.token_hex(4).upper()}",
        "name": payload.name,
        "email": payload.email,
        "order_number": payload.order_number,
        "items": payload.items.strip(),
        "reason": payload.reason.strip(),
        "order_matched": bool(order_id),
        "order_id": order_id,
        "status": "new",
        "created_at": now,
    }
    kv = get_kv()
    kv.set(f"return_request:{record['id']}", record)
    kv.push_front("return_requests", record["id"], MAX_INDEXED)
    return {"id": record["id"], "created_at": now, "email_sent": send_return_request(record)}


@router.post("/contact")
def contact(payload: ContactMessage, request: Request) -> dict:
    if _looks_automated(payload):
        raise HTTPException(status_code=400, detail="Please try again in a few seconds.")
    _limit(request, payload)
    record = {
        "id": f"C-{secrets.token_hex(4).upper()}",
        "name": payload.name,
        "email": payload.email,
        "order_number": payload.order_number,
        "message": payload.message.strip(),
        "created_at": int(time.time()),
    }
    kv = get_kv()
    kv.set(f"contact_message:{record['id']}", record)
    kv.push_front("contact_messages", record["id"], MAX_INDEXED)
    # No automatic reply: the form must not be usable to send email to strangers.
    send_contact_message(record)
    return {"ok": True}
