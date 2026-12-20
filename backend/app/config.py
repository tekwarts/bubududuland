import os
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


DEFAULT_DEV_ADMIN_PASSWORD = "bubududu-admin"


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    app_name: str = "Bubu & Dudu Land API"
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    # Public site URL used for Stripe redirects. Leave empty on Vercel to use the
    # deployment's own host (so preview deployments redirect back to themselves).
    frontend_url: str = ""
    stripe_adaptive_pricing: bool = True
    # Stripe Tax (VAT/GST/sales tax). Turn on after enabling Stripe Tax in the dashboard.
    stripe_automatic_tax: bool = False
    # Fake "paid" checkouts when Stripe isn't configured. Always off in Vercel production.
    allow_demo_checkout: bool = True

    # Admin dashboard (/admin). Set ADMIN_PASSWORD in production!
    admin_password: str = ""
    admin_token_secret: str = ""
    admin_token_ttl_hours: int = 12
    # Failed sign-ins allowed per IP per 15 minutes.
    admin_login_max_failures: int = 10
    # Google accounts (comma-separated emails) that get the admin page after Google sign-in.
    admin_emails: str = ""

    # Shopper accounts: "Sign in with Google" (OAuth client ID of type "Web application").
    google_client_id: str = ""
    # Signs the shopper session cookie. Falls back to a secret derived from the admin secret.
    user_session_secret: str = ""
    user_session_ttl_days: int = 30
    # Local only: a "Dev sign-in" button for testing accounts without Google. Never on a host.
    auth_dev_login: bool = False

    # Emails (Resend). Without RESEND_API_KEY no email is sent.
    resend_api_key: str = ""
    email_from: str = "Bubu & Dudu Land <bubududuland@bubududuland.com>"
    email_reply_to: str = ""
    # Site used for links and images in emails (falls back to FRONTEND_URL, then bubududuland.com).
    email_site_url: str = ""
    # Who gets "new order" alerts (comma-separated). Falls back to ADMIN_EMAILS.
    order_notify_emails: str = ""

    # Where admin-managed products and uploaded images are stored.
    data_dir: str = "data"
    upload_dir: str = "uploads"
    max_upload_mb: int = 4  # Vercel Functions accept request bodies up to 4.5 MB

    # Locale / currency detection
    geoip_lookup_enabled: bool = True
    # Plain-text country code. ipapi.co started serving bot challenges to servers.
    geoip_url_template: str = "https://get.geojs.io/v1/ip/country/{ip}"
    exchange_rates_live: bool = True
    exchange_rates_url: str = "https://open.er-api.com/v6/latest/USD"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def stripe_enabled(self) -> bool:
        key = self.stripe_secret_key.strip()
        # sk_ = full secret key, rk_ = restricted key (recommended: no payout permissions).
        return bool(key) and key.startswith(("sk_", "rk_"))

    # How many proxies append to X-Forwarded-For (1 = Cloud Run, Vercel, local).
    trusted_proxy_hops: int = 1

    # Google Cloud (Cloud Run): Firestore database + public Cloud Storage bucket.
    kv_backend: str = ""  # "firestore" | "redis" | "" (auto)
    firestore_database: str = "(default)"
    gcs_bucket: str = ""
    # Serve the built frontend (frontend/dist) from the API container.
    static_dir: str = ""
    # "staging" adds noindex (X-Robots-Tag + robots meta) and a disallow-all robots.txt.
    site_env: str = "production"

    @property
    def is_staging(self) -> bool:
        return self.site_env.strip().lower() == "staging"

    @property
    def is_vercel_production(self) -> bool:
        return os.environ.get("VERCEL_ENV") == "production"

    @property
    def demo_checkout_enabled(self) -> bool:
        return self.allow_demo_checkout and not self.is_vercel_production

    @property
    def effective_admin_password(self) -> str:
        return self.admin_password.strip() or DEFAULT_DEV_ADMIN_PASSWORD

    @property
    def admin_using_default_password(self) -> bool:
        return not self.admin_password.strip()

    def is_admin_email(self, email: str | None) -> bool:
        allowed = {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}
        return bool(email) and email.strip().lower() in allowed

    @property
    def google_login_enabled(self) -> bool:
        return bool(self.google_client_id.strip())

    @property
    def dev_login_enabled(self) -> bool:
        return self.auth_dev_login and not is_hosted()


def is_hosted() -> bool:
    """Running on a serverless host (Vercel or Cloud Run): no local disk, real secrets required."""
    return bool(os.environ.get("VERCEL") or os.environ.get("K_SERVICE"))


@lru_cache
def get_settings() -> Settings:
    return Settings()
