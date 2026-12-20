"""Admin API: sign in, manage products, upload product images."""

from __future__ import annotations

import base64
import os
import hashlib
import hmac
import secrets
import time
import uuid
from pathlib import Path

import httpx
from starlette.concurrency import run_in_threadpool

from fastapi import APIRouter, Cookie, Depends, File, Header, HTTPException, Request, UploadFile
from pydantic import BaseModel

from app.config import Settings, get_settings, is_hosted
from app.images import build_and_upload
from app.kv import get_kv
from app.routers.locale import _client_ip
from app.schemas import OrderSessionDetails, Product, ProductInput
from app.store import VersionConflict, get_store
from app.users import SESSION_COOKIE, get_user, read_session
from app.stripe_service import list_orders

router = APIRouter(prefix="/api/admin", tags=["admin"])

LOGIN_WINDOW_SECONDS = 15 * 60

ALLOWED_IMAGE_TYPES = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
}
# Magic-byte prefixes so a renamed non-image can't be uploaded.
IMAGE_SIGNATURES = {
    ".png": [b"\x89PNG\r\n\x1a\n"],
    ".jpg": [b"\xff\xd8\xff"],
    ".gif": [b"GIF87a", b"GIF89a"],
    ".webp": [b"RIFF"],
}


# ---------- token helpers ----------
def _secret(settings: Settings) -> bytes:
    raw = settings.admin_token_secret.strip() or f"bubududu::{settings.effective_admin_password}"
    return hashlib.sha256(raw.encode()).digest()


PASSWORD_PRINCIPAL = "password-login"


def _b64(value: str) -> str:
    return base64.urlsafe_b64encode(value.encode()).decode().rstrip("=")


def _unb64(value: str) -> str:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4)).decode()


def issue_token(settings: Settings, email: str) -> tuple[str, int]:
    """Signed admin token naming who signed in (an ADMIN_EMAILS address)."""
    expires_at = int(time.time()) + settings.admin_token_ttl_hours * 3600
    body = f"admin.{expires_at}.{secrets.token_hex(8)}.{_b64(email.strip().lower())}"
    sig = hmac.new(_secret(settings), body.encode(), hashlib.sha256).hexdigest()
    token = base64.urlsafe_b64encode(f"{body}.{sig}".encode()).decode()
    return token, expires_at


def verify_token(token: str, settings: Settings) -> str | None:
    """The token's email if it is correctly signed and unexpired, else None."""
    try:
        decoded = base64.urlsafe_b64decode(token.encode()).decode()
        body, sig = decoded.rsplit(".", 1)
        _, expires_at, _, email_b64 = body.split(".")
        email = _unb64(email_b64)
    except (ValueError, UnicodeDecodeError):
        return None
    expected = hmac.new(_secret(settings), body.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected) or int(expires_at) <= time.time():
        return None
    return email


def principal_is_admin(email: str, settings: Settings) -> bool:
    if email == PASSWORD_PRINCIPAL:
        # Password sign-in exists for local development only.
        return not is_hosted()
    return settings.is_admin_email(email)


def require_admin(
    authorization: str | None = Header(default=None),
    session: str | None = Cookie(default=None, alias=SESSION_COOKIE),
    settings: Settings = Depends(get_settings),
) -> str:
    """401 = not signed in (or expired); 403 = signed in but not an admin email."""
    if not authorization or not authorization.lower().startswith("bearer "):
        uid = read_session(session, settings)
        if uid and get_user(uid):
            raise HTTPException(status_code=403, detail="This account is not an admin.")
        raise HTTPException(status_code=401, detail="Admin sign-in required.")
    email = verify_token(authorization[7:].strip(), settings)
    if not email:
        raise HTTPException(status_code=401, detail="Admin session expired. Please sign in again.")
    if not principal_is_admin(email, settings):
        raise HTTPException(status_code=403, detail="This account is not an admin.")
    return email


# ---------- routes ----------
class LoginRequest(BaseModel):
    password: str


@router.post("/login")
def login(payload: LoginRequest, request: Request, settings: Settings = Depends(get_settings)) -> dict:
    if is_hosted():
        # Hosted sites: Google sign-in with an ADMIN_EMAILS account only.
        raise HTTPException(status_code=403, detail="Password sign-in is turned off. Sign in with Google.")
    kv = get_kv()
    limit_key = f"login_fail:{_client_ip(request) or 'unknown'}"
    if (kv.counters([limit_key])[0] or 0) >= settings.admin_login_max_failures:
        raise HTTPException(status_code=429, detail="Too many attempts. Try again in 15 minutes.")
    if not hmac.compare_digest(payload.password.encode(), settings.effective_admin_password.encode()):
        kv.incr(limit_key, 1, ttl_seconds=LOGIN_WINDOW_SECONDS)
        raise HTTPException(status_code=401, detail="Wrong password.")
    token, expires_at = issue_token(settings, PASSWORD_PRINCIPAL)
    return {
        "token": token,
        "expires_at": expires_at,
        "using_default_password": settings.admin_using_default_password,
    }


@router.post("/google-session")
def google_admin_session(
    session: str | None = Cookie(default=None, alias=SESSION_COOKIE),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Swap a shopper session (Google sign-in) for an admin token if the email is in ADMIN_EMAILS."""
    from app.routers.account import is_admin_user

    uid = read_session(session, settings)
    user = get_user(uid) if uid else None
    if not user:
        raise HTTPException(status_code=401, detail="Sign in with Google first.")
    if not is_admin_user(user, settings):
        raise HTTPException(status_code=403, detail="This Google account is not an admin.")
    token, expires_at = issue_token(settings, user.email)
    return {"token": token, "expires_at": expires_at, "using_default_password": False, "email": user.email}


@router.get("/config")
def admin_config() -> dict:
    """Public: which sign-in methods the admin page should offer."""
    return {"password_login": not is_hosted()}


@router.get("/me")
def me(email: str = Depends(require_admin), settings: Settings = Depends(get_settings)) -> dict:
    return {"ok": True, "email": email, "using_default_password": settings.admin_using_default_password}


@router.get("/orders", response_model=list[OrderSessionDetails], dependencies=[Depends(require_admin)])
def admin_list_orders(limit: int = 100) -> list[OrderSessionDetails]:
    return list_orders(min(max(limit, 1), 500))


@router.get("/subscribers", dependencies=[Depends(require_admin)])
def admin_list_subscribers(limit: int = 5000) -> list[dict]:
    """Drop-alert email list, newest first."""
    kv = get_kv()
    emails = kv.range("subscribers", max(1, min(limit, 200_000)))
    records = kv.mget([f"subscriber:{e}" for e in emails]) if emails else []
    return [r or {"email": e} for e, r in zip(emails, records)]


@router.get("/products", response_model=list[Product], dependencies=[Depends(require_admin)])
def admin_list_products() -> list[Product]:
    return get_store().all(include_inactive=True)


@router.post("/products", response_model=Product, status_code=201, dependencies=[Depends(require_admin)])
def admin_create_product(payload: ProductInput) -> Product:
    return get_store().create(payload)


@router.get("/products/{product_id}", response_model=Product, dependencies=[Depends(require_admin)])
def admin_get_product(product_id: str) -> Product:
    product = get_store().get(product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    return product


@router.put("/products/{product_id}", response_model=Product, dependencies=[Depends(require_admin)])
def admin_update_product(product_id: str, payload: ProductInput) -> Product:
    try:
        product = get_store().update(product_id, payload)
    except VersionConflict:
        raise HTTPException(
            status_code=409,
            detail="Someone else saved this souvenir while you were editing. Reload it and try again.",
        )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    return product


@router.delete("/products/{product_id}", status_code=204, dependencies=[Depends(require_admin)])
def admin_delete_product(product_id: str) -> None:
    if not get_store().delete(product_id):
        raise HTTPException(status_code=404, detail="Product not found.")


@router.post("/upload", dependencies=[Depends(require_admin)])
async def admin_upload_image(
    file: UploadFile = File(...),
    settings: Settings = Depends(get_settings),
) -> dict:
    ext = ALLOWED_IMAGE_TYPES.get((file.content_type or "").lower())
    if not ext:
        raise HTTPException(status_code=415, detail="Please upload a PNG, JPG, WEBP or GIF image.")
    max_bytes = settings.max_upload_mb * 1024 * 1024
    data = await file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(status_code=413, detail=f"Image must be under {settings.max_upload_mb} MB.")
    if not any(data.startswith(sig) for sig in IMAGE_SIGNATURES[ext]):
        raise HTTPException(status_code=415, detail="That file doesn't look like a valid image.")

    stem = uuid.uuid4().hex
    filename = f"{stem}{ext}"
    if settings.gcs_bucket.strip():
        bucket = settings.gcs_bucket.strip()
        url = await run_in_threadpool(_upload_to_gcs, bucket, f"products/{filename}", data, file.content_type)
        if ext != ".gif":
            await run_in_threadpool(
                build_and_upload,
                url,
                data,
                lambda suffix, blob: _upload_to_gcs(bucket, f"products/{stem}{suffix}", blob, "image/webp"),
            )
        return {"url": url}
    blob_token = os.environ.get("BLOB_READ_WRITE_TOKEN", "").strip()
    if blob_token:
        return {"url": await _upload_to_vercel_blob(blob_token, f"products/{filename}", data, file.content_type)}
    if is_hosted():
        raise HTTPException(
            status_code=503,
            detail="Image storage isn't configured. Set GCS_BUCKET (Cloud Run) or connect Vercel Blob.",
        )

    upload_dir = Path(settings.upload_dir)
    upload_dir.mkdir(parents=True, exist_ok=True)
    (upload_dir / filename).write_bytes(data)
    url = f"/uploads/{filename}"
    if ext != ".gif":

        def _local(suffix: str, blob: bytes) -> str:
            (upload_dir / f"{stem}{suffix}").write_bytes(blob)
            return f"/uploads/{stem}{suffix}"

        build_and_upload(url, data, _local)
    return {"url": url}


def _upload_to_gcs(bucket_name: str, pathname: str, data: bytes, content_type: str) -> str:
    """Upload to a public-read Cloud Storage bucket using the service account's credentials."""
    from google.cloud import storage

    blob = storage.Client().bucket(bucket_name).blob(pathname)
    blob.cache_control = "public, max-age=31536000, immutable"
    blob.upload_from_string(data, content_type=content_type)
    return f"https://storage.googleapis.com/{bucket_name}/{pathname}"


async def _upload_to_vercel_blob(token: str, pathname: str, data: bytes, content_type: str) -> str:
    """Upload a public file with the Vercel Blob REST API (same calls @vercel/blob makes)."""
    api = os.environ.get("VERCEL_BLOB_API_URL", "https://blob.vercel-storage.com").rstrip("/")
    async with httpx.AsyncClient(timeout=30.0) as client:
        res = await client.put(
            f"{api}/{pathname}",
            content=data,
            headers={
                "authorization": f"Bearer {token}",
                "x-api-version": "7",
                "x-content-type": content_type,
                "x-vercel-blob-access": "public",
                "x-cache-control-max-age": "31536000",
            },
        )
    if res.status_code >= 300:
        raise HTTPException(status_code=502, detail=f"Image upload failed ({res.status_code}).")
    return res.json()["url"]
