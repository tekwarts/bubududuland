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

    # Where admin-managed products and uploaded images are stored.
    data_dir: str = "data"
    upload_dir: str = "uploads"
    max_upload_mb: int = 4  # Vercel Functions accept request bodies up to 4.5 MB

    # Locale / currency detection
    geoip_lookup_enabled: bool = True
    geoip_url_template: str = "https://ipapi.co/{ip}/country/"
    exchange_rates_live: bool = True
    exchange_rates_url: str = "https://open.er-api.com/v6/latest/USD"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def stripe_enabled(self) -> bool:
        key = self.stripe_secret_key.strip()
        return bool(key) and key.startswith("sk_")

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


@lru_cache
def get_settings() -> Settings:
    return Settings()
