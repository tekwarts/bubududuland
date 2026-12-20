"""Public brand facts and shop settings for the storefront (no promo codes)."""

from fastapi import APIRouter

from app.site import public_settings

router = APIRouter(prefix="/api", tags=["site"])


@router.get("/site")
def site_info() -> dict:
    return public_settings()
