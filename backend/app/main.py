import logging
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles

from app import pages, seo
from app.config import get_settings, is_hosted
from app.kv import StorageNotConfigured
from app.routers import account, admin, admin_orders, checkout, locale, products, site_info, support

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
    app.include_router(admin_orders.router)
    app.include_router(account.router)
    app.include_router(site_info.router)
    app.include_router(support.router)

    # Local dev only: hosted images live in Cloud Storage / Vercel Blob.
    if not is_hosted():
        upload_dir = Path(settings.upload_dir)
        upload_dir.mkdir(parents=True, exist_ok=True)
        app.mount("/uploads", StaticFiles(directory=upload_dir), name="uploads")

    if settings.static_dir and Path(settings.static_dir).is_dir():
        _mount_frontend(app, Path(settings.static_dir).resolve(), settings.is_staging)
    return app


def _mount_frontend(app: FastAPI, root: Path, staging: bool = False) -> None:
    """Serve the built React app with server-rendered SEO content (Cloud Run: one container)."""
    index_html = (root / "index.html").read_text(encoding="utf-8")
    app.mount("/assets", StaticFiles(directory=root / "assets"), name="assets")

    @app.api_route("/robots.txt", methods=["GET", "HEAD"], include_in_schema=False)
    def robots():
        if staging:
            return PlainTextResponse("User-agent: *\nDisallow: /\n")
        return PlainTextResponse(seo.robots_txt(), headers={"Cache-Control": "public, max-age=3600"})

    @app.api_route("/sitemap.xml", methods=["GET", "HEAD"], include_in_schema=False)
    def sitemap():
        return Response(
            seo.sitemap_xml(pages.sitemap_entries()),
            media_type="application/xml",
            headers={"Cache-Control": "public, max-age=600"},
        )

    @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "Not Found"})
        candidate = (root / path).resolve()
        # Real files in dist/ (images, favicon) — but never escape the dist folder.
        if path and candidate.is_file() and candidate.is_relative_to(root):
            return FileResponse(candidate, headers={"Cache-Control": "public, max-age=3600"})
        page = seo.render(path)
        if page.redirect:
            return RedirectResponse(page.redirect, status_code=page.status)
        # Never cached by browsers/CDNs so deploys and catalog edits show up at once.
        return HTMLResponse(
            seo.assemble(index_html, page, staging),
            status_code=page.status,
            headers={"Cache-Control": "no-cache"},
        )


app = create_app()
