"""Transactional emails sent through Resend (https://resend.com/docs/api-reference/emails/send-email).

- Welcome email the first time a shopper signs in.
- Order confirmation to the customer, and a new-order alert to the shop owners, when an order is paid.

Each email is sent at most once (a KV marker is claimed before sending and released if sending
fails, so a later webhook / success-page check can retry). A failed send is logged and never
breaks sign-in or checkout. Without RESEND_API_KEY nothing is sent (local dev, tests).
"""

from __future__ import annotations

import html
import logging

import httpx

from app.config import get_settings
from app.currencies import ZERO_DECIMAL_CURRENCIES
from app.kv import get_kv
from app.schemas import OrderSessionDetails
from app.site import brand, get_settings_doc

logger = logging.getLogger("bubududuland.email")

RESEND_URL = "https://api.resend.com/emails"
DEMO_PLACEHOLDER_EMAIL = "bubu.fan@example.com"
SYMBOLS = {"USD": "$", "EUR": "€", "GBP": "£", "JPY": "¥", "CAD": "CA$", "AUD": "A$"}

# Palette shared with the shop.
PINK, PINK_DARK, COCOA, COCOA_LIGHT, BLUSH, CREAM, BORDER = (
    "#ff6b8b", "#e6496d", "#4a3022", "#7a5c4b", "#ffe5ec", "#fffdf9", "#f1e3d8",
)
FONT = "'Nunito','Helvetica Neue',Arial,sans-serif"


# ---------- sending ----------
def _send(to: list[str], subject: str, html_body: str, text_body: str) -> bool:
    settings = get_settings()
    key = settings.resend_api_key.strip()
    to = [t for t in to if t]
    if not key or not to:
        logger.info("Email skipped (%s): %s", "no RESEND_API_KEY" if not key else "no recipient", subject)
        return False
    payload = {
        "from": settings.email_from,
        "to": to,
        "subject": subject,
        "html": html_body,
        "text": text_body,
    }
    payload["reply_to"] = settings.email_reply_to.strip() or brand().get("contact_email") or None
    if not payload["reply_to"]:
        payload.pop("reply_to")
    res = httpx.post(RESEND_URL, json=payload, headers={"Authorization": f"Bearer {key}"}, timeout=10.0)
    if res.status_code >= 300:
        raise RuntimeError(f"Resend {res.status_code}: {res.text[:300]}")
    return True


def _once(marker: str, send) -> bool:
    """Run ``send`` at most once per marker; release the marker if it fails so it can retry."""
    if not get_settings().resend_api_key.strip():
        return False
    kv = get_kv()
    if not kv.set(marker, 1, nx=True):
        return False
    try:
        return bool(send())
    except Exception:  # noqa: BLE001 — email must never break checkout or sign-in
        logger.exception("Email failed: %s", marker)
        kv.delete(marker)
        return False


# ---------- formatting ----------
def _site() -> str:
    settings = get_settings()
    return (settings.email_site_url or settings.frontend_url or "https://bubududuland.com").rstrip("/")


def _abs(url: str) -> str:
    return url if url.startswith("http") else f"{_site()}{url}"


def money(amount: int, currency: str) -> str:
    cur = (currency or "usd").upper()
    symbol = SYMBOLS.get(cur, cur + " ")
    if cur in ZERO_DECIMAL_CURRENCIES:
        return f"{symbol}{amount:,}"
    return f"{symbol}{amount / 100:,.2f}"


def _e(value) -> str:
    return html.escape(str(value or ""))


def _address_lines(shipping: dict | None) -> list[str]:
    if not shipping:
        return []
    a = shipping.get("address") or {}
    city_line = " ".join(p for p in [a.get("postal_code"), a.get("city"), a.get("state")] if p)
    return [p for p in [shipping.get("name"), a.get("line1"), a.get("line2"), city_line, a.get("country")] if p]


def _layout(preheader: str, inner: str) -> str:
    """Pastel card layout: table-based with inline styles so Gmail/Outlook render it."""
    site = _site()
    return f"""<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:{BLUSH};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">{_e(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{BLUSH};padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:{CREAM};border-radius:28px;border:2px solid {BORDER};font-family:{FONT};color:{COCOA};">
<tr><td align="center" style="padding:22px 24px 6px;">
  <a href="{site}" style="text-decoration:none;color:{COCOA};font-size:22px;font-weight:800;">
    <img src="{site}/images/cuddle-pile.png" width="44" height="44" alt="" style="vertical-align:middle;border-radius:50%;border:2px solid {BLUSH};">
    &nbsp;Bubu <span style="color:{PINK};">&amp;</span> Dudu Land
  </a>
</td></tr>
{inner}
<tr><td align="center" style="padding:18px 24px 24px;font-size:12px;color:{COCOA_LIGHT};">
  Packed with extra bear hugs 🐾 · <a href="{site}" style="color:{PINK_DARK};">bubududuland.com</a><br>
  <a href="{site}/privacy" style="color:{COCOA_LIGHT};">Privacy</a> · <a href="{site}/terms" style="color:{COCOA_LIGHT};">Terms</a><br>
  {_e(operator_line())}
</td></tr>
</table></td></tr></table></body></html>"""


def operator_line() -> str:
    b = brand()
    op = b.get("operator") or {}
    return f"{b.get('brand_name', 'Bubu & Dudu Land')} is operated by {op.get('legal_name', '')}, {op.get('address_line', '')}."


def delivery_window() -> str:
    s = get_settings_doc()
    return f"{s['delivery_days_min']}–{s['delivery_days_max']} days"


def _button(href: str, label: str) -> str:
    return (
        f'<a href="{href}" style="display:inline-block;background:{PINK};color:#fff;text-decoration:none;'
        f'font-weight:800;padding:13px 26px;border-radius:999px;font-size:15px;">{_e(label)}</a>'
    )


def _items_table(order: OrderSessionDetails) -> str:
    rows = "".join(
        f"""<tr>
<td width="56" style="padding:8px 0;"><img src="{_e(_abs(line.image_url))}" width="48" height="48" alt=""
  style="border-radius:12px;object-fit:cover;background:#fff;border:1px solid {BORDER};display:block;"></td>
<td style="padding:8px 10px;font-size:14px;"><strong>{_e(line.name)}</strong><br>
  <span style="color:{COCOA_LIGHT};font-size:12px;">{_e(line.variant_label)} · ×{line.quantity}</span></td>
<td align="right" style="padding:8px 0;font-size:14px;font-weight:700;white-space:nowrap;">{money(line.line_total_cents, order.currency)}</td>
</tr>"""
        for line in order.items
    )
    cur = order.currency

    def total_row(label, value, bold=False, color=COCOA):
        weight = "800" if bold else "400"
        size = "16px" if bold else "14px"
        return (
            f'<tr><td colspan="2" style="padding:3px 0;font-size:{size};font-weight:{weight};color:{color};">{label}</td>'
            f'<td align="right" style="padding:3px 0;font-size:{size};font-weight:{weight};color:{color};">{value}</td></tr>'
        )

    totals = total_row("Subtotal", money(order.subtotal_cents, cur))
    if order.discount_cents:
        promo = f" ({_e(order.promo_code)})" if order.promo_code else ""
        totals += total_row(f"Savings{promo}", "−" + money(order.discount_cents, cur), color="#2b9348")
    totals += total_row("Shipping", "Free 🎉" if order.shipping_cents == 0 else money(order.shipping_cents, cur))
    totals += total_row("Total paid", money(order.total_cents, cur), bold=True)
    return (
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{rows}</table>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        f'style="border-top:1px dashed {BORDER};margin-top:6px;padding-top:6px;">{totals}</table>'
    )


def _items_text(order: OrderSessionDetails) -> str:
    lines = [f"- {l.quantity}× {l.name} ({l.variant_label}): {money(l.line_total_cents, order.currency)}" for l in order.items]
    lines.append(f"Total paid: {money(order.total_cents, order.currency)}")
    return "\n".join(lines)


# ---------- welcome ----------
def welcome_email(name: str) -> tuple[str, str, str]:
    site = _site()
    first = (name or "friend").split(" ")[0]
    stamps = "".join(
        f'<td align="center" width="20%"><img src="{site}/images/{img}" width="64" height="64" alt="" '
        f'style="border-radius:50%;border:2px solid {BLUSH};background:#fff;display:block;margin:0 auto;"></td>'
        for img in ["cuddle-pile.png", "piggyback.png", "paper-plane.png", "heart-stars.png", "scooter-boardwalk.png"]
    )
    inner = f"""
<tr><td align="center" style="padding:10px 24px 0;">
  <img src="{site}/images/email/welcome-hug.gif" width="240" height="240" alt="Bubu and Dudu hugging" style="display:block;border:0;">
</td></tr>
<tr><td align="center" style="padding:4px 28px 0;">
  <h1 style="margin:0;font-size:26px;">Welcome to the village, {_e(first)}! 💕</h1>
  <p style="margin:10px 0 0;font-size:15px;line-height:1.6;color:{COCOA_LIGHT};">
    Bubu &amp; Dudu are so happy you're here. Your <strong style="color:{COCOA};">Visitor Passport</strong> is ready —
    every souvenir you take home stamps its Land.</p>
</td></tr>
<tr><td style="padding:18px 20px 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>{stamps}</tr></table></td></tr>
<tr><td align="center" style="padding:4px 24px 0;font-size:12px;color:{COCOA_LIGHT};">Cuddle Meadow · Piggyback Plaza · Paper Plane Skyport · Starlight Heart Pier · Scooter Boardwalk</td></tr>
<tr><td style="padding:18px 28px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:20px;border:1px solid {BORDER};">
  <tr><td style="padding:16px 18px;font-size:14px;line-height:1.9;">
    🛍️ &nbsp;<strong>Buy again</strong> in one tap from your purchase history<br>
    💗 &nbsp;Your <strong>saved keepsakes</strong> follow you to every device<br>
    🌟 &nbsp;Grow from Visitor to <strong>Grand Tourer</strong> as you collect<br>
    🎁 &nbsp;Free Pastel Parcel shipping on orders over $50
  </td></tr></table>
</td></tr>
<tr><td align="center" style="padding:18px 24px 0;">
  <img src="{site}/images/email/lands-tour.gif" width="280" height="240" alt="A tour of the five Lands" style="display:block;border:0;">
</td></tr>
<tr><td align="center" style="padding:16px 24px 4px;">
  <p style="margin:0 0 14px;font-size:15px;">Stamp all 5 Lands in one order and use <strong style="color:{PINK_DARK};">GRANDTOUR20</strong> for 20% off.</p>
  {_button(site + "/#catalog", "Start exploring")}
</td></tr>"""
    text = (
        f"Welcome to Bubu & Dudu Land, {first}!\n\nYour Visitor Passport is ready: every souvenir you take home "
        f"stamps its Land. Stamp all 5 Lands in one order and use GRANDTOUR20 for 20% off.\n\n"
        f"Start exploring: {site}\nYour passport: {site}/account\n"
    )
    return "Welcome to Bubu & Dudu Land! 🐻💕", _layout("Your Visitor Passport is ready", inner), text


def send_welcome(user_id: str, email: str, name: str) -> bool:
    subject, html_body, text = welcome_email(name)
    return _once(f"email_sent:welcome:{user_id}", lambda: _send([email], subject, html_body, text))


# ---------- subscriber welcome code ----------
def welcome_code_email(code: str) -> tuple[str, str, str]:
    site = _site()
    inner = f"""
<tr><td align="center" style="padding:10px 28px 0;">
  <h1 style="margin:0;font-size:24px;">Here's 10% off your first order 💌</h1>
  <p style="margin:10px 0 0;font-size:15px;line-height:1.6;color:{COCOA_LIGHT};">
    Thanks for subscribing! Use this code at checkout. It works once, on your first order.</p>
  <p style="margin:18px 0 0;font-size:26px;font-weight:800;letter-spacing:2px;color:{PINK_DARK};">{_e(code)}</p>
</td></tr>
<tr><td align="center" style="padding:20px 24px 4px;">{_button(site + "/#catalog", "Start shopping")}</td></tr>"""
    text = (
        f"Thanks for subscribing to Bubu & Dudu Land!\n\nYour code for 10% off your first order: {code}\n"
        f"It works once.\n\nShop: {site}\n"
    )
    return "Your 10% first-order code 💌", _layout("Your first-order code is inside", inner), text


def send_welcome_code(email: str, code: str) -> bool:
    subject, html_body, text = welcome_code_email(code)
    return _once(f"email_sent:welcome_code:{email}", lambda: _send([email], subject, html_body, text))


# ---------- orders ----------
def customer_order_email(order: OrderSessionDetails) -> tuple[str, str, str]:
    site = _site()
    ship = "<br>".join(_e(l) for l in _address_lines(order.shipping))
    note = (
        f'<tr><td style="padding:14px 28px 0;"><table role="presentation" width="100%" style="background:#fff7cc;border-radius:16px;">'
        f'<tr><td style="padding:12px 16px;font-size:14px;"><strong>💌 Your postcard note</strong><br>'
        f'<em>“{_e(order.gift_note)}”</em></td></tr></table></td></tr>'
        if order.gift_note else ""
    )
    ship_block = (
        f'<tr><td style="padding:14px 28px 0;font-size:14px;line-height:1.5;"><strong>📦 Shipping to</strong><br>'
        f'<span style="color:{COCOA_LIGHT};">{ship}</span><br>'
        f'<span style="color:{COCOA_LIGHT};font-size:12px;">Usually arrives in {delivery_window()} after it ships from Toronto.</span></td></tr>'
        if ship else ""
    )
    inner = f"""
<tr><td align="center" style="padding:10px 24px 0;">
  <img src="{site}/images/heart-stars.png" width="150" height="150" alt="" style="display:block;border-radius:24px;">
</td></tr>
<tr><td align="center" style="padding:8px 28px 0;">
  <h1 style="margin:0;font-size:24px;">Yay! Your order is confirmed 🎉</h1>
  <p style="margin:8px 0 0;font-size:15px;color:{COCOA_LIGHT};">Bubu &amp; Dudu are packing your souvenirs with extra bear hugs.</p>
</td></tr>
<tr><td style="padding:18px 28px 0;">{_items_table(order)}</td></tr>
{note}
{ship_block}
<tr><td align="center" style="padding:20px 24px 4px;">
  {_button(site + "/account", "View my order")}
  <p style="margin:12px 0 0;font-size:12px;color:{COCOA_LIGHT};">Order {_e(order.session_id[-12:])} · reply to this email if anything looks wrong.</p>
</td></tr>"""
    text = (
        "Yay! Your Bubu & Dudu Land order is confirmed.\n\n" + _items_text(order)
        + ("\n\nShipping to:\n" + "\n".join(_address_lines(order.shipping)) if order.shipping else "")
        + f"\n\nView your order: {site}/account\n"
    )
    return f"Your Bubu & Dudu order is confirmed 🧸 ({money(order.total_cents, order.currency)})", _layout(
        "Bubu & Dudu are packing your souvenirs", inner
    ), text


def admin_order_email(order: OrderSessionDetails) -> tuple[str, str, str]:
    site = _site()
    ship = "<br>".join(_e(l) for l in _address_lines(order.shipping)) or "—"
    who = _e(order.customer_email or "guest")
    signed_in = "signed-in member" if order.user_id else "guest checkout"
    inner = f"""
<tr><td style="padding:12px 28px 0;">
  <h1 style="margin:0;font-size:22px;">🛎️ New order · {money(order.total_cents, order.currency)}</h1>
  <p style="margin:6px 0 0;font-size:14px;color:{COCOA_LIGHT};">{who} · {signed_in} · {_e(order.mode)}</p>
</td></tr>
<tr><td style="padding:14px 28px 0;">{_items_table(order)}</td></tr>
<tr><td style="padding:14px 28px 0;font-size:14px;line-height:1.5;"><strong>Ship to</strong><br>{ship}</td></tr>
{f'<tr><td style="padding:10px 28px 0;font-size:14px;"><strong>Gift note</strong><br><em>“{_e(order.gift_note)}”</em></td></tr>' if order.gift_note else ''}
<tr><td align="center" style="padding:20px 24px 4px;">{_button(site + "/admin", "Open Shopkeeper Desk")}
  <p style="margin:12px 0 0;font-size:12px;color:{COCOA_LIGHT};">Session {_e(order.session_id)}</p></td></tr>"""
    text = (
        f"New order {money(order.total_cents, order.currency)} from {order.customer_email or 'guest'}\n\n"
        + _items_text(order)
        + "\n\nShip to:\n" + ("\n".join(_address_lines(order.shipping)) or "—")
        + (f"\n\nGift note: {order.gift_note}" if order.gift_note else "")
        + f"\n\nAdmin: {site}/admin\n"
    )
    return f"🛎️ New order: {money(order.total_cents, order.currency)} — {order.customer_email or 'guest'}", _layout(
        "A new order just came in", inner
    ), text


def send_order_emails(order: OrderSessionDetails) -> None:
    """Customer confirmation + owner alert for a paid order (each at most once)."""
    if order.status != "paid":
        return
    settings = get_settings()
    customer = order.customer_email if order.customer_email != DEMO_PLACEHOLDER_EMAIL else None
    if customer:
        subject, html_body, text = customer_order_email(order)
        _once(f"email_sent:order:{order.session_id}", lambda: _send([customer], subject, html_body, text))
    owners = [e.strip() for e in (settings.order_notify_emails or settings.admin_emails).split(",") if e.strip()]
    if owners:
        subject, html_body, text = admin_order_email(order)
        _once(f"email_sent:order_admin:{order.session_id}", lambda: _send(owners, subject, html_body, text))
