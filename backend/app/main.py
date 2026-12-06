import logging
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.kv import StorageNotConfigured
from app.routers import admin, checkout, locale, products

logger = logging.getLogger("bubududuland")


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="1.1.0",
        description="Bubu & Dudu Land Souvenir Storefront API with Stripe Checkout and an admin catalog",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            origin
            for origin in (settings.frontend_url, "http://localhost:5173", "http://127.0.0.1:5173")
            if origin
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    if settings.admin_using_default_password:
        logger.warning(
            "ADMIN_PASSWORD is not set — the admin page uses the default dev password. "
            "Set ADMIN_PASSWORD in backend/.env before deploying."
        )

    @app.exception_handler(StorageNotConfigured)
    async def storage_not_configured(_request, exc: StorageNotConfigured):
        return JSONResponse(status_code=503, content={"detail": str(exc)})

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok", "stripe_enabled": settings.stripe_enabled}

    app.include_router(products.router)
    app.include_router(checkout.router)
    app.include_router(locale.router)
    app.include_router(admin.router)

    # Local dev only: on Vercel images live in Vercel Blob and the filesystem is read-only.
    if not os.environ.get("VERCEL"):
        upload_dir = Path(settings.upload_dir)
        upload_dir.mkdir(parents=True, exist_ok=True)
        app.mount("/uploads", StaticFiles(directory=upload_dir), name="uploads")
    return app


app = create_app()
