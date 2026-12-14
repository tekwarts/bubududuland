import logging
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings, is_hosted
from app.kv import StorageNotConfigured
from app.routers import account, admin, checkout, locale, products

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
    app.include_router(account.router)

    # Local dev only: hosted images live in Cloud Storage / Vercel Blob.
    if not is_hosted():
        upload_dir = Path(settings.upload_dir)
        upload_dir.mkdir(parents=True, exist_ok=True)
        app.mount("/uploads", StaticFiles(directory=upload_dir), name="uploads")

    if settings.static_dir and Path(settings.static_dir).is_dir():
        _mount_frontend(app, Path(settings.static_dir).resolve())
    return app


def _mount_frontend(app: FastAPI, root: Path) -> None:
    """Serve the built React app (Cloud Run: one container for site + API)."""
    index = root / "index.html"
    app.mount("/assets", StaticFiles(directory=root / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "Not Found"})
        candidate = (root / path).resolve()
        # Real files in dist/ (images, favicon) — but never escape the dist folder.
        if path and candidate.is_file() and candidate.is_relative_to(root):
            return FileResponse(candidate, headers={"Cache-Control": "public, max-age=3600"})
        # Client-side routes (/, /admin, ...) get index.html, never cached so deploys show up.
        return FileResponse(index, headers={"Cache-Control": "no-cache"})


app = create_app()
