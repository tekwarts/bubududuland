"""Shipping status of orders, return decisions, and the private return address.

Shipping status lives in its own document (``fulfilment:<session_id>``), never on the order itself:
the Stripe webhook rewrites orders and must not be able to undo what the shop entered.
"""

from __future__ import annotations

import time

from app.kv import get_kv
from app.schemas import OrderSessionDetails

RETURN_ADDRESS_KEY = "return_address"  # emailed after approval only; never part of the public settings

# action -> (statuses it is allowed from, status it leads to)
RETURN_ACTIONS = {
    "approve": ({"new", "declined"}, "approved"),
    "decline": ({"new"}, "declined"),
    "receive": ({"approved"}, "received"),
    # Damaged or wrong items can be refunded without waiting for a parcel.
    "refund": ({"new", "approved", "received"}, "refunded"),
}


def with_fulfilment(orders: list[OrderSessionDetails]) -> list[dict]:
    docs = get_kv().mget([f"fulfilment:{o.session_id}" for o in orders]) if orders else []
    return [{**o.model_dump(mode="json"), "fulfilment": f} for o, f in zip(orders, docs)]


def get_fulfilment(session_id: str) -> dict | None:
    return get_kv().get(f"fulfilment:{session_id}")


def save_fulfilment(session_id: str, carrier: str, tracking_number: str, tracking_url: str) -> dict:
    now = int(time.time())
    before = get_fulfilment(session_id) or {}
    # A new number means the customer hasn't been told yet.
    told = before if before.get("tracking_number") == tracking_number else {}
    doc = {
        "carrier": carrier,
        "tracking_number": tracking_number,
        "tracking_url": tracking_url,
        "shipped_at": before.get("shipped_at") or now,
        "updated_at": now,
        "email_status": told.get("email_status"),
        "emailed_at": told.get("emailed_at"),
    }
    get_kv().set(f"fulfilment:{session_id}", doc)
    return doc


def record_email(key: str, doc: dict, result: str) -> dict:
    """Remember what happened to the latest customer email: sent, failed, off or no_address."""
    doc["email_status"] = result
    if result == "sent":
        doc["emailed_at"] = int(time.time())
    get_kv().set(key, doc)
    return doc


def list_returns(limit: int = 200) -> list[dict]:
    kv = get_kv()
    ids = kv.range("return_requests", limit)
    return [r for r in (kv.mget([f"return_request:{i}" for i in ids]) if ids else []) if r]


def get_return(return_id: str) -> dict | None:
    return get_kv().get(f"return_request:{return_id}")


def return_address() -> str:
    return (get_kv().get(RETURN_ADDRESS_KEY) or {}).get("text", "")


def save_return_address(text: str) -> None:
    get_kv().set(RETURN_ADDRESS_KEY, {"text": text, "updated_at": int(time.time())})
