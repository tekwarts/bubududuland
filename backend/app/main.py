import logging
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings, is_hosted
from app.kv import StorageNotConfigured
from app.routers import account, admin, checkout, locale, products, site_info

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

    if settings.is_staging:

        @app.middleware("http")
        async def noindex_header(request, call_next):
            response = await call_next(request)
            response.headers["X-Robots-Tag"] = "noindex, nofollow"
            return response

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
    app.include_router(site_info.router)

    # Local dev only: hosted images live in Cloud Storage / Vercel Blob.
    if not is_hosted():
        upload_dir = Path(settings.upload_dir)
        upload_dir.mkdir(parents=True, exist_ok=True)
        app.mount("/uploads", StaticFiles(directory=upload_dir), name="uploads")

    if settings.static_dir and Path(settings.static_dir).is_dir():
        _mount_frontend(app, Path(settings.static_dir).resolve(), settings.is_staging)
    return app


ROBOTS_META = '<meta name="robots" content="noindex, nofollow" />'


def _mount_frontend(app: FastAPI, root: Path, staging: bool = False) -> None:
    """Serve the built React app (Cloud Run: one container for site + API)."""
    index_html = (root / "index.html").read_text(encoding="utf-8")
    if staging:
        index_html = index_html.replace("<head>", f"<head>\n    {ROBOTS_META}", 1)
    app.mount("/assets", StaticFiles(directory=root / "assets"), name="assets")

    if staging:

        @app.get("/robots.txt", include_in_schema=False)
        def staging_robots():
            return PlainTextResponse("User-agent: *\nDisallow: /\n")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "Not Found"})
        candidate = (root / path).resolve()
        # Real files in dist/ (images, favicon) — but never escape the dist folder.
        if path and candidate.is_file() and candidate.is_relative_to(root):
            return FileResponse(candidate, headers={"Cache-Control": "public, max-age=3600"})
        # Client-side routes (/, /admin, ...) get index.html, never cached so deploys show up.
        return HTMLResponse(index_html, headers={"Cache-Control": "no-cache"})


app = create_app()
