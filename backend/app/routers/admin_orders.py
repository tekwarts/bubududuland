"""Admin API: ship orders, decide on returns. Every route needs an admin token."""

from __future__ import annotations

import re
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from app import fulfilment
from app.kv import get_kv
from app.notifications import send_return_update, send_shipped
from app.routers.admin import require_admin
from app.stripe_service import list_orders, load_order

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("/orders")
def admin_list_orders(limit: int = 100) -> list[dict]:
    return fulfilment.with_fulfilment(list_orders(min(max(limit, 1), 500)))


class ShipInput(BaseModel):
    carrier: str = Field(default="", max_length=60)
    tracking_number: str = Field(default="", max_length=60)
    tracking_url: str = Field(default="", max_length=500)
    notify: bool = True

    @field_validator("carrier", "tracking_number", "tracking_url")
    @classmethod
    def _trim(cls, v: str) -> str:
        return re.sub(r"\s+", " ", v).strip()


@router.post("/orders/{session_id}/ship")
def ship_order(session_id: str, payload: ShipInput) -> dict:
    order = load_order(session_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")
    if order.status != "paid":
        raise HTTPException(status_code=409, detail="Only paid orders can be shipped.")
    if payload.notify and not payload.tracking_number:
        raise HTTPException(status_code=400, detail="Add the tracking number before emailing the customer.")
    if payload.tracking_number and not re.fullmatch(r"[A-Za-z0-9 -]{4,60}", payload.tracking_number):
        raise HTTPException(status_code=400, detail="That tracking number has characters we don't expect.")
    if payload.tracking_url and not re.fullmatch(r"https://[^\s<>\"']+", payload.tracking_url):
        raise HTTPException(status_code=400, detail="The tracking link must start with https://")
    doc = fulfilment.save_fulfilment(
        session_id, payload.carrier, payload.tracking_number, payload.tracking_url
    )
    if payload.notify:
        doc = fulfilment.record_email(f"fulfilment:{session_id}", doc, send_shipped(order, doc))
    return doc


@router.get("/returns")
def admin_list_returns(limit: int = 200) -> list[dict]:
    return fulfilment.list_returns(min(max(limit, 1), 500))


class ReturnAction(BaseModel):
    action: Literal["approve", "decline", "receive", "refund"]
    note: str = Field(default="", max_length=1000)  # shown to the customer
    our_fault: bool = False  # damaged, faulty or wrong item: we pay the return postage
    amount: str = Field(default="", max_length=40)


def _return_or_404(return_id: str) -> dict:
    record = fulfilment.get_return(return_id)
    if not record:
        raise HTTPException(status_code=404, detail="Return request not found.")
    return record


@router.post("/returns/{return_id}/action")
def act_on_return(return_id: str, payload: ReturnAction) -> dict:
    record = _return_or_404(return_id)
    allowed, status = fulfilment.RETURN_ACTIONS[payload.action]
    if record["status"] not in allowed:
        raise HTTPException(
            status_code=409, detail=f"This return is already “{record['status']}”. Refresh to see the latest."
        )
    note = payload.note.strip()
    if payload.action == "decline" and not note:
        raise HTTPException(status_code=400, detail="Tell the customer why the return is declined.")
    if payload.action == "approve":
        if not fulfilment.return_address():
            raise HTTPException(status_code=409, detail="Add the return address first.")
        if payload.our_fault and not note:
            raise HTTPException(
                status_code=400, detail="Tell the customer in the note how you'll cover the return postage."
            )
        record["our_fault"] = payload.our_fault
    if payload.action == "refund":
        record["refund_amount"] = payload.amount.strip()
    now = int(time.time())
    record["status"] = status
    record["note"] = note
    record["updated_at"] = now
    record.setdefault("history", []).append({"status": status, "at": now})
    key = f"return_request:{return_id}"
    get_kv().set(key, record)
    if payload.action != "receive":  # receiving the parcel is an internal step
        record = fulfilment.record_email(key, record, send_return_update(record, fulfilment.return_address()))
    return record


@router.post("/returns/{return_id}/email")
def resend_return_email(return_id: str) -> dict:
    """Send the latest decision again, e.g. after an email failure."""
    record = _return_or_404(return_id)
    if record["status"] not in ("approved", "declined", "refunded"):
        raise HTTPException(status_code=409, detail="There is no email for this step.")
    return fulfilment.record_email(
        f"return_request:{return_id}", record, send_return_update(record, fulfilment.return_address())
    )


class ReturnAddress(BaseModel):
    text: str = Field(min_length=10, max_length=400)

    @field_validator("text")
    @classmethod
    def _trim(cls, v: str) -> str:
        v = "\n".join(line.strip() for line in v.strip().splitlines() if line.strip())
        if len(v) < 10:
            raise ValueError("Please enter the full address.")
        return v


@router.get("/return-address")
def read_return_address() -> dict:
    return {"text": fulfilment.return_address()}


@router.put("/return-address")
def write_return_address(payload: ReturnAddress) -> dict:
    fulfilment.save_return_address(payload.text)
    return {"text": payload.text}
